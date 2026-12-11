import type { AppDatabase } from '../../db.js';
import type { LocalDate } from '../urgency/day-counter.js';
import type { StepKind } from '../work-types/work-type-definition.js';
import { WorkTypeRepository } from '../work-types/work-type-repository.js';
import { parseMeasurementDate, parseOrderInput, parseOrderNumber, type OrderInput } from './order-input.js';
import { clientChanges, parseClientData, type ClientData } from './client-data.js';
import { optional, requirePerson } from '../common/form-fields.js';
import { firstGroup, groupOf, nextGroup } from './step-groups.js';

export type StepStatus = 'pending' | 'active' | 'done';
export type HistoryAction =
  | 'created'
  | 'step_done'
  | 'checked'
  | 'undone'
  | 'payment_call'
  | 'limit_changed'
  | 'lead_changed'
  | 'step_assigned'
  | 'measurement_set'
  | 'number_set'
  | 'client_set';

export interface OrderStep {
  position: number;
  name: string;
  kind: StepKind;
  limitDays: number | null;
  provisional: boolean;
  /** Krok „Zapłata”: zlecenie widać wtedy w zakładce Niezapłacone. */
  payment: boolean;
  status: StepStatus;
  startedOn: LocalDate | null;
  doneOn: LocalDate | null;
  doneBy: string | null;
  lastCheckedOn: LocalDate | null;
  lastCheckedBy: string | null;
  /** Osoba przypisana do kroku; null = krok należy do osoby prowadzącej zlecenie. */
  assignee: string | null;
  /** Krok idzie w tym samym czasie co poprzedni (krok równoległy). */
  parallel: boolean;
}

export interface Order extends Omit<OrderInput, 'workTypeId'> {
  id: number;
  workTypeId: number;
  receivedOn: LocalDate;
  status: 'active' | 'completed';
  completedOn: LocalDate | null;
  leadPerson: string | null;
  orderNumber: string | null;
  steps: OrderStep[];
}

/** Przypisanie osób: prowadzący zlecenie i osoby kroków (numer kroku → imię; pusty tekst = nikt). */
export interface PeopleAssignment {
  leadPerson: string;
  steps: Record<number, string>;
}

const NOBODY = 'brak';

/**
 * Do kogo należą bieżące kroki (przy krokach równoległych może być kilka osób):
 * osoba przypisana do kroku, a gdy jej nie ma, prowadzący zlecenie. Bez powtórzeń, w kolejności kroków.
 */
export function currentOwners(order: Order): string[] {
  const owners = order.steps
    .filter((st) => st.status === 'active')
    .map((st) => st.assignee ?? order.leadPerson)
    .filter((name): name is string => name !== null);
  return [...new Set(owners)];
}

export interface HistoryEntry {
  /** Numer wpisu (do cofania). */
  id: number;
  happenedOn: LocalDate;
  person: string;
  action: HistoryAction;
  stepPosition: number | null;
  stepName: string | null;
  /** Notatka, np. z rozmowy o zapłacie. */
  note: string | null;
  /** Wpis cofnięty później (pokazywany jako przekreślony). */
  reverted: boolean;
}

/** Jak opisać w historii, co zostało cofnięte. */
const UNDO_LABEL: Record<UndoableAction, string> = {
  step_done: 'zrobione',
  checked: 'sprawdzone dziś',
  payment_call: 'przypomnienie o zapłacie',
  limit_changed: 'zmiana limitu',
  lead_changed: 'osoba prowadząca',
  step_assigned: 'osoba do kroku',
  measurement_set: 'data pomiaru',
  number_set: 'numer zlecenia',
  client_set: 'dane klienta',
};

/** Poprzednia osoba (prowadząca albo kroku), żeby dało się ją przywrócić. */
interface PersonUndoData {
  person: string | null;
}
type UndoableAction = Exclude<HistoryAction, 'created' | 'undone'>;

/** Poprzedni stan kroku zapisany przy wpisie, żeby dało się go przywrócić. */
interface CheckUndoData {
  on: LocalDate | null;
  by: string | null;
}
interface LimitUndoData {
  limitDays: number | null;
  provisional: boolean;
}
interface MeasurementUndoData {
  measurementOn: LocalDate | null;
}
interface NumberUndoData {
  orderNumber: string | null;
}
type UndoData =
  CheckUndoData | LimitUndoData | MeasurementUndoData | PersonUndoData | NumberUndoData | ClientData;

/** Wpisy zmieniające jedną kolumnę zlecenia: która kolumna i skąd wziąć poprzednią wartość przy cofaniu. */
const ORDER_FIELD_RESTORE: Partial<
  Record<
    HistoryAction,
    { column: string; value: (data: NumberUndoData & MeasurementUndoData & PersonUndoData) => string | null }
  >
> = {
  number_set: { column: 'order_number', value: (d) => d.orderNumber },
  measurement_set: { column: 'measurement_on', value: (d) => d.measurementOn },
  lead_changed: { column: 'lead_person', value: (d) => d.person },
};

const GROSZE_PER_PLN = 100;

/** Osoba wpisywana przy próbnym cofaniu (nic z tego nie zostaje w bazie). */
const DRY_RUN_PERSON = 'próba';

/** Sygnał końca próbnego cofania: wycofuje transakcję. */
class DryRunFinished extends Error {}

/** Zlecenia: tworzenie z szablonu, odhaczanie, „Sprawdzone dziś”, cofanie i historia. */
export class OrderService {
  private readonly workTypes: WorkTypeRepository;

  /** @param today zwraca dzisiejszą datę (wstrzykiwane, żeby dało się testować). */
  constructor(
    private readonly db: AppDatabase,
    private readonly today: () => LocalDate,
  ) {
    this.workTypes = new WorkTypeRepository(db);
  }

  create(raw: OrderInput, person: string): number {
    const who = requirePerson(person);
    const input = parseOrderInput(raw);
    const workType = this.workTypes.findById(input.workTypeId);
    if (!workType) throw new Error(`Nieznany rodzaj pracy (numer ${input.workTypeId})`);
    const today = this.today();
    if (input.measurementOn !== null) validateNotPast(input.measurementOn, today);

    return this.inTransaction(() => {
      const id = Number(
        this.db.connection
          .prepare(
            `INSERT INTO orders (client_name, phone, town, work_type_id, plot, office, price_grosze, note, measurement_on, received_on, lead_person, order_number)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            input.clientName,
            input.phone,
            input.town,
            input.workTypeId,
            input.plot,
            input.office,
            input.pricePln === null ? null : Math.round(input.pricePln * GROSZE_PER_PLN),
            input.note,
            input.measurementOn,
            today,
            input.leadPerson ?? null,
            input.orderNumber ?? null,
          ).lastInsertRowid,
      );
      const insertStep = this.db.connection.prepare(
        `INSERT INTO order_steps (order_id, position, name, kind, limit_days, provisional, payment, parallel, status, started_on)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const startNow = firstGroup(workType.steps);
      for (const s of workType.steps) {
        const first = startNow.includes(s.position);
        insertStep.run(
          id,
          s.position,
          s.name,
          s.kind,
          s.limitDays,
          s.provisional ? 1 : 0,
          s.payment ? 1 : 0,
          s.parallel ? 1 : 0,
          first ? 'active' : 'pending',
          first ? today : null,
        );
      }
      this.log(id, who, 'created', null);
      return id;
    });
  }

  /**
   * Odhacza krok. Następny krok (albo grupa kroków równoległych) startuje dopiero, gdy wszystkie
   * kroki z grupy tego kroku są zrobione; po ostatniej grupie zlecenie jest zakończone.
   */
  completeStep(orderId: number, position: number, person: string): void {
    const who = requirePerson(person);
    const order = this.require(orderId);
    const step = this.requireActiveStep(orderId, position);
    const today = this.today();
    const othersOpen = groupOf(order.steps, position).some(
      (p) => p !== position && order.steps.find((s) => s.position === p)?.status !== 'done',
    );
    this.inTransaction(() => {
      this.db.connection
        .prepare(
          "UPDATE order_steps SET status = 'done', done_on = ?, done_by = ? WHERE order_id = ? AND position = ?",
        )
        .run(today, who, orderId, position);
      if (!othersOpen) this.startNextGroup(order, position, today);
      this.log(orderId, who, 'step_done', step);
    });
  }

  /** Uruchamia grupę po grupie wskazanego kroku; gdy jej nie ma, kończy zlecenie. */
  private startNextGroup(order: Order, position: number, today: LocalDate): void {
    const next = nextGroup(order.steps, position);
    if (next.length === 0) {
      this.db.connection
        .prepare("UPDATE orders SET status = 'completed', completed_on = ? WHERE id = ?")
        .run(today, order.id);
      return;
    }
    const start = this.db.connection.prepare(
      "UPDATE order_steps SET status = 'active', started_on = ? WHERE order_id = ? AND position = ?",
    );
    for (const p of next) start.run(today, order.id, p);
  }

  /** „Sprawdzone dziś” w kroku codziennym: zapis kontroli, krok zostaje otwarty. */
  /** Rozmowa z klientem o zapłacie: zapisuje datę kontaktu (licznik od nowa) i notatkę w historii. */
  recordPaymentCall(orderId: number, person: string, note: string | null): void {
    const who = requirePerson(person);
    const step = this.require(orderId).steps.find((s) => s.status === 'active');
    if (!step?.payment) throw new Error(`Zlecenie nr ${orderId} nie czeka na zapłatę`);
    this.inTransaction(() => {
      this.db.connection
        .prepare(
          'UPDATE order_steps SET last_checked_on = ?, last_checked_by = ? WHERE order_id = ? AND position = ?',
        )
        .run(this.today(), who, orderId, step.position);
      this.log(orderId, who, 'payment_call', step, optional(note), checkUndoData(step));
    });
  }

  /** Zmienia limit aktywnego kroku tylko w tym zleceniu (np. urząd zapowiedział dłuższy termin). */
  changeStepLimit(orderId: number, position: number, limitText: string, person: string): void {
    const who = requirePerson(person);
    const step = this.requireActiveStep(orderId, position);
    if (step.limitDays === null) throw new Error(`Krok „${step.name}” nie ma limitu dni`);
    const limit = parseStepLimit(limitText);
    this.inTransaction(() => {
      this.db.connection
        .prepare('UPDATE order_steps SET limit_days = ?, provisional = 0 WHERE order_id = ? AND position = ?')
        .run(limit, orderId, position);
      const before: LimitUndoData = { limitDays: step.limitDays, provisional: step.provisional };
      this.log(orderId, who, 'limit_changed', step, `${step.limitDays} → ${limit} dni`, before);
    });
  }

  /** Wpisuje albo zmienia datę pomiaru (np. gdy urząd potwierdził termin); zmiana trafia do historii i da się ją cofnąć. */
  setMeasurementDate(orderId: number, dateText: string, person: string): void {
    const who = requirePerson(person);
    const order = this.require(orderId);
    if (order.status !== 'active') throw new Error(`Zlecenie nr ${orderId} jest zakończone`);
    if (dateText.trim() === '') throw new Error('Podaj datę pomiaru');
    const date = parseMeasurementDate(dateText.trim()) as LocalDate;
    validateNotPast(date, this.today());
    if (date === order.measurementOn) throw new Error('To ta sama data pomiaru, nic się nie zmienia');
    this.inTransaction(() => {
      this.db.connection.prepare('UPDATE orders SET measurement_on = ? WHERE id = ?').run(date, orderId);
      const before: MeasurementUndoData = { measurementOn: order.measurementOn };
      const note = `${dateOrNone(order.measurementOn)} → ${dateOrNone(date)}`;
      this.log(orderId, who, 'measurement_set', null, note, before);
    });
  }

  /** Wpisuje, zmienia albo czyści (pusty tekst) numer zlecenia; zmiana trafia do historii i da się ją cofnąć. */
  setOrderNumber(orderId: number, numberText: string, person: string): void {
    const who = requirePerson(person);
    const order = this.require(orderId);
    const number = parseOrderNumber(numberText);
    if (number === order.orderNumber) throw new Error('To ten sam numer zlecenia, nic się nie zmienia');
    this.inTransaction(() => {
      this.db.connection.prepare('UPDATE orders SET order_number = ? WHERE id = ?').run(number, orderId);
      const before: NumberUndoData = { orderNumber: order.orderNumber };
      this.log(orderId, who, 'number_set', null, change(order.orderNumber, number), before);
    });
  }

  /**
   * Dopisuje albo poprawia dane klienta (klient, telefon, miejscowość, działka), np. pominięte przy dodawaniu.
   * Zmiana trafia do historii (tylko zmienione pola) i da się ją cofnąć.
   */
  setClientData(orderId: number, raw: ClientData, person: string): void {
    const who = requirePerson(person);
    const order = this.require(orderId);
    const next = parseClientData(raw);
    const before: ClientData = {
      clientName: order.clientName,
      phone: order.phone,
      town: order.town,
      plot: order.plot,
    };
    const note = clientChanges(before, next);
    if (note === '') throw new Error('Dane klienta są takie same, nic się nie zmienia');
    this.inTransaction(() => {
      this.db.connection
        .prepare('UPDATE orders SET client_name = ?, phone = ?, town = ?, plot = ? WHERE id = ?')
        .run(next.clientName, next.phone, next.town, next.plot, orderId);
      this.log(orderId, who, 'client_set', null, note, before);
    });
  }

  /**
   * Ustawia prowadzącego i osoby kroków (także z góry, dla przyszłych kroków).
   * Zrobionych kroków nie zmienia; do historii trafia tylko to, co się zmieniło.
   */
  assignPeople(orderId: number, assignment: PeopleAssignment, person: string): void {
    const who = requirePerson(person);
    const order = this.require(orderId);
    const lead = optional(assignment.leadPerson);
    this.inTransaction(() => {
      if (lead !== order.leadPerson) {
        this.db.connection.prepare('UPDATE orders SET lead_person = ? WHERE id = ?').run(lead, orderId);
        this.log(orderId, who, 'lead_changed', null, change(order.leadPerson, lead), {
          person: order.leadPerson,
        });
      }
      for (const step of order.steps) {
        const wanted = assignment.steps[step.position];
        if (step.status === 'done' || wanted === undefined) continue;
        const assignee = optional(wanted);
        if (assignee === step.assignee) continue;
        this.db.connection
          .prepare('UPDATE order_steps SET assignee = ? WHERE order_id = ? AND position = ?')
          .run(assignee, orderId, step.position);
        this.log(orderId, who, 'step_assigned', step, change(step.assignee, assignee), {
          person: step.assignee,
        });
      }
    });
  }

  checkToday(orderId: number, position: number, person: string): void {
    const who = requirePerson(person);
    const step = this.requireActiveStep(orderId, position);
    if (step.kind !== 'daily') throw new Error(`Krok „${step.name}” nie jest krokiem codziennym`);
    this.inTransaction(() => {
      this.db.connection
        .prepare(
          'UPDATE order_steps SET last_checked_on = ?, last_checked_by = ? WHERE order_id = ? AND position = ?',
        )
        .run(this.today(), who, orderId, position);
      this.log(orderId, who, 'checked', step, null, checkUndoData(step));
    });
  }

  /** Cofa ostatnio odhaczony krok (pomyłka); ślad zostaje w historii. */
  undoLastStep(orderId: number, person: string): void {
    const who = requirePerson(person);
    const order = this.require(orderId);
    const lastDone = [...order.steps]
      .filter((s) => s.status === 'done')
      .sort((a, b) => (b.doneOn ?? '').localeCompare(a.doneOn ?? '') || b.position - a.position)
      .find((s) => canRevertStep(order, s));
    if (!lastDone) throw new Error('Nie ma czego cofnąć: żaden krok nie jest odhaczony');
    this.inTransaction(() => this.revertStepDone(orderId, lastDone, who));
  }

  /**
   * Wpis historii, który można teraz cofnąć: najnowszy, który wciąż działa
   * (cofamy po kolei od góry, żeby stan zlecenia zawsze się zgadzał). Null = nic do cofnięcia.
   */
  undoableEntryId(orderId: number): number | null {
    const order = this.require(orderId);
    const candidate = this.historyRows(orderId)
      .reverse()
      .find((r) => r.reverted === 0 && isUndoable(r.action) && canRevert(order, r));
    return candidate?.id ?? null;
  }

  /**
   * Wszystkie wpisy, do których da się cofnąć zlecenie (najnowszy pierwszy): próbne cofanie po kolei,
   * a potem wycofanie zmian z bazy, więc niczego nie zapisuje.
   */
  undoableEntryIds(orderId: number): number[] {
    const ids: number[] = [];
    try {
      this.inTransaction(() => {
        for (let next = this.undoableEntryId(orderId); next !== null; next = this.undoableEntryId(orderId)) {
          ids.push(next);
          this.undoOne(orderId, next, DRY_RUN_PERSON);
        }
        throw new DryRunFinished();
      });
    } catch (err) {
      if (!(err instanceof DryRunFinished)) throw err;
    }
    return ids;
  }

  /** Cofa wpis z historii (przywraca stan sprzed kliknięcia); cofnięcie też trafia do historii. */
  undoEntry(orderId: number, entryId: number, person: string): void {
    const who = requirePerson(person);
    const entry = this.historyRows(orderId).find((r) => r.id === entryId);
    if (!entry || entry.reverted === 1 || !isUndoable(entry.action)) {
      throw new Error('Tego wpisu nie można cofnąć');
    }
    if (this.undoableEntryId(orderId) !== entryId) {
      throw new Error('Najpierw cofnij nowsze wpisy w historii (cofamy po kolei, od najnowszego)');
    }
    this.inTransaction(() => this.undoOne(orderId, entryId, who));
  }

  /**
   * Cofa zlecenie „do tego momentu”: wskazany wpis i wszystkie nowsze, po kolei od najnowszego,
   * w jednej transakcji (wszystko albo nic). Inne zlecenia zostają bez zmian. Zwraca liczbę cofniętych wpisów.
   */
  undoBackTo(orderId: number, entryId: number, person: string): number {
    const who = requirePerson(person);
    const chain = this.undoableEntryIds(orderId);
    const count = chain.indexOf(entryId) + 1;
    if (count === 0) throw new Error('Do tego wpisu nie można cofnąć zlecenia');
    this.inTransaction(() => {
      for (const id of chain.slice(0, count)) this.undoOne(orderId, id, who);
    });
    return count;
  }

  /** Cofa jeden wpis (sprawdzony wcześniej jako najnowszy działający). */
  private undoOne(orderId: number, entryId: number, who: string): void {
    const order = this.require(orderId);
    const entry = this.historyRows(orderId).find((r) => r.id === entryId) as HistoryRow;
    const step = order.steps.find((s) => s.position === entry.step_position) ?? null;
    if (entry.action === 'step_done') return this.revertStepDone(orderId, step as OrderStep, who);
    this.restore(orderId, entry);
    this.db.connection.prepare('UPDATE order_history SET reverted = 1 WHERE id = ?').run(entryId);
    this.log(orderId, who, 'undone', step, undoNote(entry));
  }

  /** Przywraca stan zapisany przy wpisie (kontrola / rozmowa o zapłacie / limit / osoba / data pomiaru / numer). */
  private restore(orderId: number, entry: HistoryRow): void {
    const data = JSON.parse(entry.undo_data ?? '{}') as CheckUndoData &
      LimitUndoData &
      PersonUndoData &
      MeasurementUndoData &
      NumberUndoData;
    const position = entry.step_position;
    if (entry.action === 'client_set') return this.restoreClientData(orderId, data as unknown as ClientData);
    const orderField = ORDER_FIELD_RESTORE[entry.action];
    if (orderField) {
      this.db.connection
        .prepare(`UPDATE orders SET ${orderField.column} = ? WHERE id = ?`)
        .run(orderField.value(data) ?? null, orderId);
      return;
    }
    if (entry.action === 'step_assigned') {
      this.db.connection
        .prepare('UPDATE order_steps SET assignee = ? WHERE order_id = ? AND position = ?')
        .run(data.person, orderId, position);
      return;
    }
    if (entry.action === 'limit_changed') {
      this.db.connection
        .prepare('UPDATE order_steps SET limit_days = ?, provisional = ? WHERE order_id = ? AND position = ?')
        .run(data.limitDays, data.provisional ? 1 : 0, orderId, position);
      return;
    }
    this.db.connection
      .prepare(
        'UPDATE order_steps SET last_checked_on = ?, last_checked_by = ? WHERE order_id = ? AND position = ?',
      )
      .run(data.on, data.by, orderId, position);
  }

  private restoreClientData(orderId: number, old: ClientData): void {
    this.db.connection
      .prepare('UPDATE orders SET client_name = ?, phone = ?, town = ?, plot = ? WHERE id = ?')
      .run(old.clientName, old.phone, old.town, old.plot, orderId);
  }

  /**
   * Odhaczony krok wraca do „aktywny”. Jeśli po nim wystartowała już następna grupa kroków, wraca ona
   * do „czeka”; kontrole i rozmowy na niej przestają obowiązywać, więc zaznaczamy je jako cofnięte
   * (tak samo wpis „zrobione”). Inne odhaczone kroki równoległe zostają zrobione.
   */
  private revertStepDone(orderId: number, step: OrderStep, who: string): void {
    const conn = this.db.connection;
    const order = this.require(orderId);
    const next = nextGroup(order.steps, step.position);
    const nextStarted = next.some((p) => order.steps.find((s) => s.position === p)?.status === 'active');
    if (nextStarted) this.stopGroup(orderId, next);
    conn
      .prepare(
        "UPDATE order_steps SET status = 'active', done_on = NULL, done_by = NULL WHERE order_id = ? AND position = ?",
      )
      .run(orderId, step.position);
    conn.prepare("UPDATE orders SET status = 'active', completed_on = NULL WHERE id = ?").run(orderId);
    conn
      .prepare(
        "UPDATE order_history SET reverted = 1 WHERE order_id = ? AND reverted = 0 AND action = 'step_done' AND step_position = ?",
      )
      .run(orderId, step.position);
    this.log(orderId, who, 'undone', step, UNDO_LABEL.step_done);
  }

  /** Kroki grupy wracają do „czeka”; ich kontrole i rozmowy o zapłacie przestają obowiązywać. */
  private stopGroup(orderId: number, positions: number[]): void {
    const conn = this.db.connection;
    const stop = conn.prepare(
      "UPDATE order_steps SET status = 'pending', started_on = NULL, last_checked_on = NULL, last_checked_by = NULL WHERE order_id = ? AND position = ?",
    );
    const revertChecks = conn.prepare(
      "UPDATE order_history SET reverted = 1 WHERE order_id = ? AND reverted = 0 AND action IN ('checked', 'payment_call') AND step_position = ?",
    );
    for (const p of positions) {
      stop.run(orderId, p);
      revertChecks.run(orderId, p);
    }
  }

  /**
   * Czy w zleceniu nie odhaczono jeszcze żadnego kroku ani nie dopisano notatki
   * (wtedy wolno je usunąć przy cofnięciu przyjęcia oferty).
   */
  isUntouched(orderId: number): boolean {
    const order = this.get(orderId);
    const hasNotes =
      this.db.connection
        .prepare('SELECT 1 FROM order_notes WHERE order_id = ? AND deleted_on IS NULL LIMIT 1')
        .get(orderId) !== undefined;
    return order !== null && !hasNotes && order.steps.every((s) => s.status !== 'done');
  }

  /** Usuwa zlecenie razem z krokami i historią; tylko gdy nic w nim jeszcze nie zrobiono. */
  deleteUntouched(orderId: number): void {
    this.require(orderId);
    if (!this.isUntouched(orderId)) {
      throw new Error(
        `W zleceniu nr ${orderId} odhaczono już krok albo dopisano notatkę, więc nie można go usunąć`,
      );
    }
    this.inTransaction(() => {
      this.db.connection.prepare('UPDATE offers SET order_id = NULL WHERE order_id = ?').run(orderId);
      this.db.connection.prepare('DELETE FROM orders WHERE id = ?').run(orderId);
    });
  }

  get(orderId: number): Order | null {
    const row = this.db.connection.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      OrderRow | undefined;
    return row ? toOrder(row, this.stepsOf(orderId)) : null;
  }

  listActive(): Order[] {
    const rows = this.db.connection
      .prepare("SELECT * FROM orders WHERE status = 'active' ORDER BY received_on, id")
      .all() as OrderRow[];
    return rows.map((r) => toOrder(r, this.stepsOf(r.id)));
  }

  history(orderId: number): HistoryEntry[] {
    return this.historyRows(orderId).map((r) => ({
      id: r.id,
      happenedOn: r.happened_on,
      person: r.person,
      action: r.action,
      stepPosition: r.step_position,
      stepName: r.step_name,
      note: r.note,
      reverted: r.reverted === 1,
    }));
  }

  private historyRows(orderId: number): HistoryRow[] {
    return this.db.connection
      .prepare('SELECT * FROM order_history WHERE order_id = ? ORDER BY id')
      .all(orderId) as HistoryRow[];
  }

  private require(orderId: number): Order {
    const order = this.get(orderId);
    if (!order) throw new Error(`Nie ma zlecenia o numerze ${orderId}`);
    return order;
  }

  private requireActiveStep(orderId: number, position: number): OrderStep {
    const step = this.require(orderId).steps.find((s) => s.position === position);
    if (!step || step.status !== 'active') throw new Error(`Krok ${position} nie jest aktywny`);
    return step;
  }

  private log(
    orderId: number,
    person: string,
    action: HistoryAction,
    step: OrderStep | null,
    note: string | null = null,
    undoData: UndoData | null = null,
  ): void {
    this.db.connection
      .prepare(
        'INSERT INTO order_history (order_id, happened_on, person, action, step_position, step_name, note, undo_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        orderId,
        this.today(),
        person,
        action,
        step?.position ?? null,
        step?.name ?? null,
        note,
        undoData === null ? null : JSON.stringify(undoData),
      );
  }

  private inTransaction<T>(work: () => T): T {
    return this.db.connection.transaction(work)();
  }

  private stepsOf(orderId: number): OrderStep[] {
    const rows = this.db.connection
      .prepare('SELECT * FROM order_steps WHERE order_id = ? ORDER BY position')
      .all(orderId) as StepRow[];
    return rows.map((r) => ({
      position: r.position,
      name: r.name,
      kind: r.kind,
      limitDays: r.limit_days,
      provisional: r.provisional === 1,
      payment: r.payment === 1,
      status: r.status,
      startedOn: r.started_on,
      doneOn: r.done_on,
      doneBy: r.done_by,
      lastCheckedOn: r.last_checked_on,
      lastCheckedBy: r.last_checked_by,
      assignee: r.assignee,
      parallel: r.parallel === 1,
    }));
  }
}

interface OrderRow {
  id: number;
  client_name: string;
  phone: string;
  town: string;
  work_type_id: number;
  plot: string | null;
  office: string | null;
  price_grosze: number | null;
  note: string | null;
  measurement_on: string | null;
  received_on: string;
  status: 'active' | 'completed';
  completed_on: string | null;
  lead_person: string | null;
  order_number: string | null;
}

interface StepRow {
  position: number;
  name: string;
  kind: StepKind;
  limit_days: number | null;
  provisional: number;
  payment: number;
  status: StepStatus;
  started_on: string | null;
  done_on: string | null;
  done_by: string | null;
  last_checked_on: string | null;
  last_checked_by: string | null;
  assignee: string | null;
  parallel: number;
}

interface HistoryRow {
  id: number;
  happened_on: string;
  person: string;
  action: HistoryAction;
  step_position: number | null;
  step_name: string | null;
  note: string | null;
  undo_data: string | null;
  reverted: number;
}

function isUndoable(action: HistoryAction): action is UndoableAction {
  return action !== 'created' && action !== 'undone';
}

/** Wpisy zmieniające pole całego zlecenia (nie kroku): da się je cofnąć, gdy zapisano poprzednią wartość. */
const ORDER_FIELD_ACTIONS: readonly HistoryAction[] = ['lead_changed', 'number_set', 'client_set'];

/** Czy wpis wciąż działa i da się go bezpiecznie cofnąć (stare wpisy bez zapisanego stanu: tylko „zrobione”). */
function canRevert(order: Order, entry: HistoryRow): boolean {
  if (entry.action === 'measurement_set') return order.status === 'active' && entry.undo_data !== null;
  if (ORDER_FIELD_ACTIONS.includes(entry.action)) return entry.undo_data !== null;
  const step = order.steps.find((s) => s.position === entry.step_position);
  if (!step) return false;
  if (entry.action === 'step_done') return canRevertStep(order, step);
  if (entry.action === 'step_assigned') return step.status !== 'done' && entry.undo_data !== null;
  return step.status === 'active' && entry.undo_data !== null;
}

/**
 * Zrobiony krok można cofnąć, gdy żaden krok z dalszych grup nie jest zrobiony
 * (kroki równoległe z tej samej grupy mogą być zrobione: cofamy je niezależnie).
 */
function canRevertStep(order: Order, step: OrderStep): boolean {
  if (step.status !== 'done') return false;
  const groupEnd = Math.max(...groupOf(order.steps, step.position));
  return !order.steps.some((s) => s.position > groupEnd && s.status === 'done');
}

/** Opis cofnięcia w historii; przy limicie i osobach z tym, co było zmienione (np. „Anna → Piotr”). */
function undoNote(entry: HistoryRow): string {
  const label = UNDO_LABEL[entry.action as UndoableAction];
  if (entry.action === 'limit_changed' || entry.action === 'measurement_set') return `${label} ${entry.note}`;
  const describedActions: HistoryAction[] = ['lead_changed', 'step_assigned', 'number_set', 'client_set'];
  if (describedActions.includes(entry.action)) {
    return `${label}: ${entry.note}`;
  }
  return label;
}

function checkUndoData(step: OrderStep): CheckUndoData {
  return { on: step.lastCheckedOn, by: step.lastCheckedBy };
}

function toOrder(r: OrderRow, steps: OrderStep[]): Order {
  return {
    id: r.id,
    clientName: r.client_name,
    phone: r.phone,
    town: r.town,
    workTypeId: r.work_type_id,
    plot: r.plot,
    office: r.office,
    pricePln: r.price_grosze === null ? null : r.price_grosze / GROSZE_PER_PLN,
    note: r.note,
    measurementOn: r.measurement_on,
    receivedOn: r.received_on,
    status: r.status,
    completedOn: r.completed_on,
    leadPerson: r.lead_person,
    orderNumber: r.order_number,
    steps,
  };
}

/** Data pomiaru nie może być w przeszłości (dziś wolno). */
function validateNotPast(date: LocalDate, today: LocalDate): void {
  // Daty RRRR-MM-DD (sprawdzone wcześniej) porównują się poprawnie jako tekst.
  if (date < today) throw new Error(`Data pomiaru ${date} jest w przeszłości`);
}

/** Data do historii: DD.MM.RRRR albo „brak”. */
function dateOrNone(date: LocalDate | null): string {
  if (date === null) return 'brak';
  const [y, m, d] = date.split('-');
  return `${d}.${m}.${y}`;
}

const MAX_STEP_LIMIT_DAYS = 365;

/** Opis zmiany osoby do historii, np. „brak → Bartek”. */
function change(from: string | null, to: string | null): string {
  return `${from ?? NOBODY} → ${to ?? NOBODY}`;
}

function parseStepLimit(text: string): number {
  const value = Number(text.trim());
  if (text.trim() === '' || !Number.isInteger(value) || value < 1 || value > MAX_STEP_LIMIT_DAYS) {
    throw new Error(`Limit musi być liczbą dni roboczych od 1 do ${MAX_STEP_LIMIT_DAYS}`);
  }
  return value;
}
