import type { AppDatabase } from '../../db.js';
import type { LocalDate } from '../urgency/day-counter.js';
import { optional } from '../common/form-fields.js';

/** Najdłuższa pozycja planu (jedna linijka do zrobienia). */
export const MAX_PLAN_TEXT_LENGTH = 300;

/** Pozycja „Planu na dziś”. */
export interface PlanItem {
  id: number;
  text: string;
  /** Dla kogo (null = dla wszystkich). */
  forPerson: string | null;
  addedOn: LocalDate;
  /** Kiedy odhaczono (null = jeszcze do zrobienia). */
  doneOn: LocalDate | null;
}

interface PlanRow {
  id: number;
  text: string;
  for_person: string | null;
  added_on: string;
  done_on: string | null;
}

/**
 * „Plan na dziś”: rzeczy do zrobienia dziś. Niezrobione z poprzednich dni zostają na liście,
 * odhaczone znikają następnego dnia.
 */
export class PlanService {
  /** @param todayDate zwraca dzisiejszą datę (wstrzykiwane, żeby dało się testować). */
  constructor(
    private readonly db: AppDatabase,
    private readonly todayDate: () => LocalDate,
  ) {}

  add(text: string, forPerson: string): void {
    const item = optional(text);
    if (item === null) throw new Error('Wpisz, co jest do zrobienia');
    if (item.length > MAX_PLAN_TEXT_LENGTH) {
      throw new Error(`Pozycja planu może mieć najwyżej ${MAX_PLAN_TEXT_LENGTH} znaków`);
    }
    this.db.connection
      .prepare('INSERT INTO plan_items (text, for_person, added_on) VALUES (?, ?, ?)')
      .run(item, optional(forPerson), this.todayDate());
  }

  /** Lista na dziś: najpierw do zrobienia (od najstarszych), potem odhaczone dziś. */
  today(): PlanItem[] {
    const rows = this.db.connection
      .prepare(
        `SELECT id, text, for_person, added_on, done_on FROM plan_items
         WHERE done_on IS NULL OR done_on = ?
         ORDER BY done_on IS NOT NULL, id`,
      )
      .all(this.todayDate()) as PlanRow[];
    return rows.map((r) => ({
      id: r.id,
      text: r.text,
      forPerson: r.for_person,
      addedOn: r.added_on,
      doneOn: r.done_on,
    }));
  }

  openCount(): number {
    return (
      this.db.connection.prepare('SELECT count(*) AS n FROM plan_items WHERE done_on IS NULL').get() as {
        n: number;
      }
    ).n;
  }

  markDone(id: number): void {
    this.update(id, 'UPDATE plan_items SET done_on = ? WHERE id = ?', this.todayDate());
  }

  markOpen(id: number): void {
    this.update(id, 'UPDATE plan_items SET done_on = ? WHERE id = ?', null);
  }

  remove(id: number): void {
    this.require(id);
    this.db.connection.prepare('DELETE FROM plan_items WHERE id = ?').run(id);
  }

  private update(id: number, sql: string, doneOn: LocalDate | null): void {
    this.require(id);
    this.db.connection.prepare(sql).run(doneOn, id);
  }

  private require(id: number): void {
    if (this.db.connection.prepare('SELECT 1 FROM plan_items WHERE id = ?').get(id) === undefined) {
      throw new Error('Nie ma takiej pozycji w planie (mogła zostać usunięta). Odśwież stronę.');
    }
  }
}
