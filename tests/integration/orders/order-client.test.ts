import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppDatabase } from '../../../src/db.js';
import { WorkTypeRepository } from '../../../src/modules/work-types/work-type-repository.js';
import { OrderService } from '../../../src/modules/orders/order-service.js';
import { NO_CLIENT_NAME } from '../../../src/modules/orders/order-input.js';

const PERSON = 'Osoba A';
const FILLED = { clientName: 'Jan Przykładowy', phone: '600 100 200', town: 'Brzesko', plot: '12/3' };

/** Dane klienta dopisywane później z karty zlecenia (uwagi z 11.12), z historią i cofaniem. */
describe('OrderService: dane klienta uzupełniane później', () => {
  let dir: string;
  let db: AppDatabase;
  let service: OrderService;
  let workTypeId: number;

  const emptyOrder = () =>
    service.create(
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
      PERSON,
    );

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'zge-'));
    db = AppDatabase.open(path.join(dir, 'zge.db'));
    db.migrate();
    workTypeId = new WorkTypeRepository(db).create({
      name: 'Prosty',
      steps: [{ name: 'Krok', kind: 'own', limitDays: 2, provisional: false }],
    });
    service = new OrderService(db, () => '2026-12-11');
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('fills in client, phone, town and plot and writes who did it to history', () => {
    const id = emptyOrder();
    service.setClientData(id, FILLED, 'Osoba B');
    expect(service.get(id)).toMatchObject({
      clientName: 'Jan Przykładowy',
      phone: '600 100 200',
      town: 'Brzesko',
      plot: '12/3',
    });
    expect(service.history(id).at(-1)).toMatchObject({
      person: 'Osoba B',
      action: 'client_set',
      note: 'klient: brak → Jan Przykładowy; telefon: brak → 600 100 200; miejscowość: brak → Brzesko; działka: brak → 12/3',
    });
  });

  it('describes only the fields that changed', () => {
    const id = emptyOrder();
    service.setClientData(id, { ...FILLED, clientName: '', town: '', plot: '' }, PERSON);
    expect(service.history(id).at(-1)?.note).toBe('telefon: brak → 600 100 200');
  });

  it('empty client field keeps the default name', () => {
    const id = emptyOrder();
    service.setClientData(id, { ...FILLED, clientName: '  ' }, PERSON);
    expect(service.get(id)?.clientName).toBe(NO_CLIENT_NAME);
  });

  it('refuses a save that changes nothing', () => {
    const id = emptyOrder();
    expect(() =>
      service.setClientData(id, { clientName: '', phone: '', town: '', plot: '' }, PERSON),
    ).toThrow(/nic się nie zmienia/);
  });

  it('rejects a wrong phone, a missing person and an unknown order', () => {
    const id = emptyOrder();
    expect(() => service.setClientData(id, { ...FILLED, phone: '12' }, PERSON)).toThrow(/telefonu/);
    expect(() => service.setClientData(id, FILLED, ' ')).toThrow(/kto/);
    expect(() => service.setClientData(999, FILLED, PERSON)).toThrow(/999/);
  });

  it('undoes the change: previous data comes back', () => {
    const id = emptyOrder();
    service.setClientData(id, FILLED, PERSON);
    service.undoEntry(id, service.undoableEntryId(id) as number, 'Osoba B');
    expect(service.get(id)).toMatchObject({ clientName: NO_CLIENT_NAME, phone: '', town: '', plot: null });
    expect(service.history(id).at(-1)?.note).toMatch(/^dane klienta: klient: brak → Jan Przykładowy/);
  });
});
