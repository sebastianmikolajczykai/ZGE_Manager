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
}

/** Notatki do zlecenia: dopisywanie (z datą i osobą) i lista, najnowsza pierwsza. */
export class OrderNotes {
  /** @param today zwraca dzisiejszą datę (wstrzykiwane, żeby dało się testować). */
  constructor(
    private readonly db: AppDatabase,
    private readonly today: () => LocalDate,
  ) {}

  add(orderId: number, text: string, person: string): void {
    const who = requirePerson(person);
    const note = optional(text);
    if (note === null) throw new Error('Wpisz treść notatki');
    if (note.length > MAX_NOTE_LENGTH)
      throw new Error(`Notatka może mieć najwyżej ${MAX_NOTE_LENGTH} znaków`);
    if (!this.orderExists(orderId)) throw new Error(`Nie ma zlecenia o numerze ${orderId}`);
    this.db.connection
      .prepare('INSERT INTO order_notes (order_id, written_on, person, text) VALUES (?, ?, ?, ?)')
      .run(orderId, this.today(), who, note);
  }

  list(orderId: number): OrderNote[] {
    const rows = this.db.connection
      .prepare('SELECT id, written_on, person, text FROM order_notes WHERE order_id = ? ORDER BY id DESC')
      .all(orderId) as { id: number; written_on: string; person: string; text: string }[];
    return rows.map((r) => ({ id: r.id, writtenOn: r.written_on, person: r.person, text: r.text }));
  }

  private orderExists(orderId: number): boolean {
    return this.db.connection.prepare('SELECT 1 FROM orders WHERE id = ?').get(orderId) !== undefined;
  }
}
