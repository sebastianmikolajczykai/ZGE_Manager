import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppDatabase } from '../../../src/db.js';
import { WorkTypeRepository } from '../../../src/modules/work-types/work-type-repository.js';
import { OrderService } from '../../../src/modules/orders/order-service.js';
import { OrderNotes, MAX_NOTE_LENGTH } from '../../../src/modules/orders/order-notes.js';

/** Notatki do zlecenia (uwaga z 11.12): dopisywane w dowolnej chwili, z datą i osobą. */
describe('OrderNotes: notatki do zlecenia', () => {
  let dir: string;
  let db: AppDatabase;
  let notes: OrderNotes;
  let orderId: number;
  let orders: OrderService;
  let today = '2026-12-10';

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'zge-'));
    db = AppDatabase.open(path.join(dir, 'zge.db'));
    db.migrate();
    const workTypeId = new WorkTypeRepository(db).create({
      name: 'Prosty',
      steps: [{ name: 'Krok', kind: 'own', limitDays: 2, provisional: false }],
    });
    today = '2026-12-10';
    orders = new OrderService(db, () => today);
    orderId = orders.create(
      {
        clientName: '',
        phone: '',
        town: '',
        workTypeId,
        plot: null,
        office: null,
        pricePln: null,
        note: null,
        measurementOn: null,
      },
      'Osoba A',
    );
    notes = new OrderNotes(db, () => today);
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('starts with no notes', () => {
    expect(notes.list(orderId)).toEqual([]);
  });

  it('saves a note with today, the person and trimmed text', () => {
    notes.add(orderId, '  Klient prosi o telefon po 16  ', 'Osoba A');
    expect(notes.list(orderId)).toEqual([
      {
        id: expect.any(Number),
        writtenOn: '2026-12-10',
        person: 'Osoba A',
        text: 'Klient prosi o telefon po 16',
      },
    ]);
  });

  it('lists the newest note first', () => {
    notes.add(orderId, 'pierwsza', 'Osoba A');
    today = '2026-12-11';
    notes.add(orderId, 'druga', 'Osoba B');
    expect(notes.list(orderId).map((n) => n.text)).toEqual(['druga', 'pierwsza']);
  });

  it('rejects an empty note', () => {
    expect(() => notes.add(orderId, '   ', 'Osoba A')).toThrow('Wpisz treść notatki');
  });

  it('rejects a note without a person', () => {
    expect(() => notes.add(orderId, 'tekst', ' ')).toThrow(/kto/);
  });

  it(`accepts ${MAX_NOTE_LENGTH} characters and rejects a longer note`, () => {
    expect(() => notes.add(orderId, 'a'.repeat(MAX_NOTE_LENGTH), 'Osoba A')).not.toThrow();
    expect(() => notes.add(orderId, 'a'.repeat(MAX_NOTE_LENGTH + 1), 'Osoba A')).toThrow(/najwyżej/);
  });

  it('rejects a note for an order that does not exist', () => {
    expect(() => notes.add(orderId + 100, 'tekst', 'Osoba A')).toThrow(/Nie ma zlecenia/);
  });

  it('an order with a note is no longer "untouched", so undoing the accepted offer will not delete it', () => {
    expect(orders.isUntouched(orderId)).toBe(true);
    notes.add(orderId, 'ważne', 'Osoba A');
    expect(orders.isUntouched(orderId)).toBe(false);
  });

  it('keeps notes of each order separate', () => {
    notes.add(orderId, 'tylko tu', 'Osoba A');
    expect(notes.list(orderId + 1)).toEqual([]);
  });
});
