import type { AppDatabase } from '../../db.js';
import type { LocalDate } from '../urgency/day-counter.js';
import { optional, requirePerson } from '../common/form-fields.js';

/** Najdłuższa notatka (żeby karta zlecenia została czytelna). */
export const MAX_NOTE_LENGTH = 2000;

/** Notatka dopisana do zlecenia z jego karty. */
export interface OrderNote {
  id: number;
  writtenOn: LocalDate;
  person: string;
  text: string;
  /** Kiedy i kto ostatnio poprawił treść (null = bez poprawek). */
  editedOn: LocalDate | null;
  editedBy: string | null;
}

interface NoteRow {
  id: number;
  written_on: string;
  person: string;
  text: string;
  edited_on: string | null;
  edited_by: string | null;
}

/**
 * Notatki do zlecenia: dopisywanie, poprawianie i usuwanie (z datą i osobą), lista najnowsza pierwsza.
 * Usunięta notatka znika z karty, ale zostaje w bazie z informacją, kto i kiedy ją usunął.
 */
export class OrderNotes {
  /** @param today zwraca dzisiejszą datę (wstrzykiwane, żeby dało się testować). */
  constructor(
    private readonly db: AppDatabase,
    private readonly today: () => LocalDate,
  ) {}

  add(orderId: number, text: string, person: string): void {
    const who = requirePerson(person);
    const note = parseNoteText(text);
    if (!this.orderExists(orderId)) throw new Error(`Nie ma zlecenia o numerze ${orderId}`);
    this.db.connection
      .prepare('INSERT INTO order_notes (order_id, written_on, person, text) VALUES (?, ?, ?, ?)')
      .run(orderId, this.today(), who, note);
  }

  edit(orderId: number, noteId: number, text: string, person: string): void {
    const who = requirePerson(person);
    const note = parseNoteText(text);
    if (this.require(orderId, noteId).text === note)
      throw new Error('Treść notatki jest taka sama, nic się nie zmienia');
    this.db.connection
      .prepare('UPDATE order_notes SET text = ?, edited_on = ?, edited_by = ? WHERE id = ?')
      .run(note, this.today(), who, noteId);
  }

  remove(orderId: number, noteId: number, person: string): void {
    const who = requirePerson(person);
    this.require(orderId, noteId);
    this.db.connection
      .prepare('UPDATE order_notes SET deleted_on = ?, deleted_by = ? WHERE id = ?')
      .run(this.today(), who, noteId);
  }

  list(orderId: number): OrderNote[] {
    const rows = this.db.connection
      .prepare(
        `SELECT id, written_on, person, text, edited_on, edited_by FROM order_notes
         WHERE order_id = ? AND deleted_on IS NULL ORDER BY id DESC`,
      )
      .all(orderId) as NoteRow[];
    return rows.map((r) => ({
      id: r.id,
      writtenOn: r.written_on,
      person: r.person,
      text: r.text,
      editedOn: r.edited_on,
      editedBy: r.edited_by,
    }));
  }

  /** Widoczna (nieusunięta) notatka tego zlecenia albo czytelny błąd. */
  private require(orderId: number, noteId: number): OrderNote {
    const note = this.list(orderId).find((n) => n.id === noteId);
    if (!note) throw new Error('Nie ma takiej notatki (mogła zostać usunięta). Odśwież stronę.');
    return note;
  }

  private orderExists(orderId: number): boolean {
    return this.db.connection.prepare('SELECT 1 FROM orders WHERE id = ?').get(orderId) !== undefined;
  }
}

function parseNoteText(text: string): string {
  const note = optional(text);
  if (note === null) throw new Error('Wpisz treść notatki');
  if (note.length > MAX_NOTE_LENGTH) throw new Error(`Notatka może mieć najwyżej ${MAX_NOTE_LENGTH} znaków`);
  return note;
}
