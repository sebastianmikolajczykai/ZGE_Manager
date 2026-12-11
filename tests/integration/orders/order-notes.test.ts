import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppDatabase } from '../../../src/db.js';
import { WorkTypeRepository } from '../../../src/modules/work-types/work-type-repository.js';
import { OrderService } from '../../../src/modules/orders/order-service.js';
import { OrderNotes, MAX_NOTE_LENGTH, type OrderNote } from '../../../src/modules/orders/order-notes.js';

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
        editedOn: null,
        editedBy: null,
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

describe('OrderNotes: poprawianie i usuwanie notatek', () => {
  let dir: string;
  let db: AppDatabase;
  let notes: OrderNotes;
  let orderId: number;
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
    orderId = new OrderService(db, () => today).create(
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
    notes.add(orderId, 'pierwotna', 'Osoba A');
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const only = () => notes.list(orderId)[0] as OrderNote;

  it('corrects the text and remembers who corrected it and when', () => {
    today = '2026-12-11';
    notes.edit(orderId, only().id, ' poprawiona treść ', 'Osoba B');
    expect(only()).toMatchObject({
      text: 'poprawiona treść',
      person: 'Osoba A',
      writtenOn: '2026-12-10',
      editedOn: '2026-12-11',
      editedBy: 'Osoba B',
    });
  });

  it('refuses an empty correction, a missing person and a correction that changes nothing', () => {
    const id = only().id;
    expect(() => notes.edit(orderId, id, ' ', 'Osoba A')).toThrow('Wpisz treść notatki');
    expect(() => notes.edit(orderId, id, 'x', ' ')).toThrow(/kto/);
    expect(() => notes.edit(orderId, id, ' pierwotna ', 'Osoba A')).toThrow(/nic się nie zmienia/);
  });

  it('removes a note from the card (the record stays in the database with who removed it)', () => {
    const id = only().id;
    notes.remove(orderId, id, 'Osoba B');
    expect(notes.list(orderId)).toEqual([]);
    const row = db.connection.prepare('SELECT deleted_on, deleted_by FROM order_notes WHERE id = ?').get(id);
    expect(row).toEqual({ deleted_on: '2026-12-10', deleted_by: 'Osoba B' });
  });

  it('a removed note can not be corrected or removed again; a note of another order is not found', () => {
    const id = only().id;
    notes.remove(orderId, id, 'Osoba B');
    expect(() => notes.edit(orderId, id, 'nowa', 'Osoba A')).toThrow(/Nie ma takiej notatki/);
    expect(() => notes.remove(orderId, id, 'Osoba A')).toThrow(/Nie ma takiej notatki/);
    notes.add(orderId, 'druga', 'Osoba A');
    expect(() => notes.remove(orderId + 1, only().id, 'Osoba A')).toThrow(/Nie ma takiej notatki/);
  });

  it('a removed note no longer keeps the order "untouched" on its own', () => {
    notes.remove(orderId, only().id, 'Osoba A');
    expect(new OrderService(db, () => today).isUntouched(orderId)).toBe(true);
  });
});
