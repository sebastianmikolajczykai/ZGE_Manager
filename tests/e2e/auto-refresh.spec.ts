import { test, expect } from '@playwright/test';

/** Ekran odświeża się sam co kilkadziesiąt sekund; nie może przy tym kasować wpisanego, niezapisanego tekstu. */
const AFTER_REFRESH_MS = 61_000;

test('automatyczne odświeżenie nie kasuje wpisanej notatki z rozmowy, gdy kursor wyszedł z pola', async ({
  page,
}) => {
  const client = `Odświeżanie E2E ${Date.now()}`;
  await page.clock.install();
  await page.goto('/oferty/nowa');
  await page.getByLabel('Klient').fill(client);
  await page.getByLabel('Telefon').fill('600 300 401');
  await page.getByLabel('Rodzaj pracy').selectOption({ label: 'Podział nieruchomości' });
  await page.getByLabel('Miejscowość').fill('Przykładowo');
  await page.getByLabel('Kto wysłał').selectOption('Marcelina');
  await page.getByRole('button', { name: 'Zapisz ofertę' }).click();

  const panel = page.getByRole('region', { name: 'Szczegóły oferty' });
  await panel.getByLabel('Notatka z rozmowy').fill('oddzwoni w poniedziałek po 15');
  await page.locator('body').click({ position: { x: 5, y: 5 } }); // kursor wychodzi z pola
  await page.clock.runFor(AFTER_REFRESH_MS);

  await expect(panel.getByLabel('Notatka z rozmowy')).toHaveValue('oddzwoni w poniedziałek po 15');
});

test('automatyczne odświeżenie działa, gdy nic nie jest wpisane', async ({ page }) => {
  await page.clock.install();
  await page.goto('/oferty');
  const reloaded = page.waitForEvent('load');
  await page.clock.runFor(AFTER_REFRESH_MS);
  await reloaded;
});
