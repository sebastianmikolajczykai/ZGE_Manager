import { test, expect } from '@playwright/test';

test('Plan na dziś: dopisanie, odhaczenie, a po 15 minutach żółty pasek przypomnienia na Tablicy', async ({
  page,
}) => {
  await page.clock.install();
  const item = `E2E plan ${Date.now()}`;

  await page.goto('/');
  await page.getByRole('link', { name: /Plan na dziś/ }).click();
  await expect(page.getByRole('heading', { name: /Plan na dziś/ })).toBeVisible();
  await page.getByLabel('Co trzeba dziś zrobić?').fill(item);
  await page.getByLabel('Dla kogo').selectOption('Bartek');
  await page.getByRole('button', { name: '+ Dodaj' }).click();
  const row = page.locator('.plan-item', { hasText: item });
  await expect(row).toBeVisible();
  await expect(page.getByRole('button', { name: 'Przypomnienia: włączone' })).toBeVisible();

  await page.goto('/');
  const bar = page.locator('#plan-przypomnienie');
  await expect(bar).toBeHidden();
  // Ostatnie przypomnienie było 16 minut temu (zapisane w przeglądarce); skrypt sprawdza co 30 sekund.
  await page.evaluate(() => localStorage.setItem('zge:plan-ostatnio', String(Date.now() - 16 * 60 * 1000)));
  await page.clock.runFor('00:31');
  await expect(bar).toBeVisible();
  await expect(bar).toContainText(item);

  // Odświeżenie strony nie chowa paska, „Zamknij” tak.
  await page.reload();
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'Zamknij' }).click();
  await expect(bar).toBeHidden();

  await page.goto('/plan');
  await row.getByRole('button', { name: '✓ Zrobione' }).click();
  await expect(page.locator('.plan-item.done', { hasText: item })).toBeVisible();
  await page.locator('.plan-item', { hasText: item }).getByRole('button', { name: /Usuń/ }).click();
  await expect(page.locator('.plan-item', { hasText: item })).toHaveCount(0);
});
