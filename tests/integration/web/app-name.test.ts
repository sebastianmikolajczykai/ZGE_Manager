import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { AppDatabase } from '../../../src/db.js';
import { buildApp } from '../../../src/app.js';
import { seedDemo } from '../../../src/demo/demo-seed.js';
import { APP_NAME } from '../../../src/app-name.js';
import { CALENDAR_NAME } from '../../../src/modules/calendar-sync/calendar-sync-service.js';

/** Decyzja z 11.12: program nazywa się „Program Manager”; nigdzie na ekranie nie ma „ZGE”. */
describe('nazwa programu: Program Manager, bez „ZGE”', () => {
  let dir: string;
  let db: AppDatabase;
  let app: FastifyInstance;

  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'zge-'));
    db = AppDatabase.open(path.join(dir, 'zge.db'));
    db.migrate();
    app = buildApp({ db, today: () => '2026-12-11' });
    await app.ready();
    seedDemo(db, '2026-12-11');
  });

  afterEach(async () => {
    await app.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('is called "Program Manager"', () => {
    expect(APP_NAME).toBe('Program Manager');
    expect(CALENDAR_NAME).toBe('Program Manager: przypomnienia');
  });

  it.each([
    '/',
    '/?zlecenie=1',
    '/plan',
    '/oferty',
    '/oferty?oferta=1',
    '/niezaplacone',
    '/statystyki',
    '/ustawienia',
    '/zlecenia/nowe',
    '/oferty/nowa',
    '/monitor',
  ])('%s shows the new name and no "ZGE"', async (url) => {
    const body = (await app.inject({ method: 'GET', url })).body;
    expect(body).toContain(APP_NAME);
    expect(body).not.toContain('ZGE');
  });
});
