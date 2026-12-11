import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { AppDatabase } from '../../../src/db.js';
import { buildApp } from '../../../src/app.js';

const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

/** Ekran „Plan na dziś” i dane do przypomnień co 15 minut. */
describe('Plan na dziś: ekrany', () => {
  let dir: string;
  let db: AppDatabase;
  let app: FastifyInstance;

  const post = (url: string, fields: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url, headers: FORM, payload: new URLSearchParams(fields).toString() });
  const page = async () => (await app.inject({ method: 'GET', url: '/plan' })).body;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'zge-'));
    db = AppDatabase.open(path.join(dir, 'zge.db'));
    db.migrate();
    app = buildApp({ db, today: () => '2026-12-11', defaultPeople: ['Anna', 'Piotr'] });
  });

  afterEach(async () => {
    await app.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('the menu has "Plan na dziś" right under "+ Dodaj zlecenie", with the number of open items', async () => {
    await post('/plan', { text: 'Zadzwonić do urzędu' });
    const board = (await app.inject({ method: 'GET', url: '/' })).body;
    const nav = board.slice(board.indexOf('<nav>'), board.indexOf('</nav>'));
    expect(nav.indexOf('href="/plan"')).toBeGreaterThan(nav.indexOf('Dodaj zlecenie'));
    expect(nav.indexOf('href="/plan"')).toBeLessThan(nav.indexOf('href="/"'));
    expect(nav).toMatch(/Plan na dziś<span class="badge"[^>]*>1</);
  });

  it('an empty plan invites to add the first item and offers the 15-minute reminders switch', async () => {
    const body = await page();
    expect(body).toContain('Plan na dziś');
    expect(body).toContain('Na dziś nic nie zaplanowano');
    expect(body).toContain('Przypomnienia co 15 minut');
  });

  it('adds an item (optionally for a person), marks it done, brings it back and removes it', async () => {
    expect((await post('/plan', { text: 'Wysłać mapę', forPerson: 'Piotr' })).headers.location).toBe('/plan');
    let body = await page();
    expect(body).toContain('Wysłać mapę');
    expect(body).toContain('Piotr');
    const id = /\/plan\/(\d+)\/zrobione/.exec(body)?.[1];
    await post(`/plan/${id}/zrobione`);
    body = await page();
    expect(body).toMatch(/class="plan-item done"/);
    await post(`/plan/${id}/przywroc`);
    expect(await page()).not.toMatch(/class="plan-item done"/);
    await post(`/plan/${id}/usun`);
    expect(await page()).not.toContain('Wysłać mapę');
  });

  it('an empty item shows a readable error', async () => {
    const res = await post('/plan', { text: ' ' });
    expect(res.statusCode).toBe(400);
    expect(res.body).toContain('Wpisz, co jest do zrobienia');
  });

  it('gives the reminder script the open items as JSON', async () => {
    await post('/plan', { text: 'Pierwsze' });
    await post('/plan', { text: 'Drugie' });
    const res = await app.inject({ method: 'GET', url: '/plan/dzis.json' });
    expect(res.json()).toEqual({ open: 2, items: ['Pierwsze', 'Drugie'] });
  });
});
