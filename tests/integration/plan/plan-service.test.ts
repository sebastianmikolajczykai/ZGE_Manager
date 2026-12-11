import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppDatabase } from '../../../src/db.js';
import { PlanService, MAX_PLAN_TEXT_LENGTH } from '../../../src/modules/plan/plan-service.js';

/** „Plan na dziś” (uwaga z 11.12): lista rzeczy do zrobienia; niezrobione przechodzą na kolejny dzień. */
describe('PlanService: plan na dziś', () => {
  let dir: string;
  let db: AppDatabase;
  let today: string;
  let plan: PlanService;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'zge-'));
    db = AppDatabase.open(path.join(dir, 'zge.db'));
    db.migrate();
    today = '2026-12-11';
    plan = new PlanService(db, () => today);
  });

  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('starts empty', () => {
    expect(plan.today()).toEqual([]);
    expect(plan.openCount()).toBe(0);
  });

  it('adds an item for today, optionally for one person, trimmed', () => {
    plan.add('  Zadzwonić do urzędu  ', 'Bartek');
    plan.add('Wysłać mapę', '');
    expect(plan.today()).toEqual([
      {
        id: expect.any(Number),
        text: 'Zadzwonić do urzędu',
        forPerson: 'Bartek',
        addedOn: '2026-12-11',
        doneOn: null,
      },
      { id: expect.any(Number), text: 'Wysłać mapę', forPerson: null, addedOn: '2026-12-11', doneOn: null },
    ]);
    expect(plan.openCount()).toBe(2);
  });

  it('rejects an empty and a too long item', () => {
    expect(() => plan.add('  ', '')).toThrow('Wpisz, co jest do zrobienia');
    expect(() => plan.add('a'.repeat(MAX_PLAN_TEXT_LENGTH + 1), '')).toThrow(/najwyżej/);
    expect(() => plan.add('a'.repeat(MAX_PLAN_TEXT_LENGTH), '')).not.toThrow();
  });

  it('marks an item done (it stays on today’s list, crossed out) and can bring it back', () => {
    plan.add('Wysłać mapę', '');
    const id = (plan.today()[0] as { id: number }).id;
    plan.markDone(id);
    expect(plan.today()[0]).toMatchObject({ doneOn: '2026-12-11' });
    expect(plan.openCount()).toBe(0);
    plan.markOpen(id);
    expect(plan.openCount()).toBe(1);
  });

  it('lists open items first, then done ones', () => {
    plan.add('pierwsze', '');
    plan.add('drugie', '');
    plan.markDone((plan.today()[0] as { id: number }).id);
    expect(plan.today().map((i) => i.text)).toEqual(['drugie', 'pierwsze']);
  });

  it('carries open items over to the next day; items done earlier disappear', () => {
    plan.add('niezrobione', '');
    plan.add('zrobione', '');
    plan.markDone((plan.today()[1] as { id: number }).id);
    today = '2026-12-14';
    expect(plan.today()).toEqual([expect.objectContaining({ text: 'niezrobione', addedOn: '2026-12-11' })]);
  });

  it('removes an item; unknown items give a readable error', () => {
    plan.add('do usunięcia', '');
    const id = (plan.today()[0] as { id: number }).id;
    plan.remove(id);
    expect(plan.today()).toEqual([]);
    expect(() => plan.remove(id)).toThrow(/Nie ma takiej pozycji/);
    expect(() => plan.markDone(999)).toThrow(/Nie ma takiej pozycji/);
  });
});
