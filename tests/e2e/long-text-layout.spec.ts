import { test, expect, type Page } from '@playwright/test';

/** Ile pikseli strona wystaje w bok poza okno (0 = brak poziomego przewijania). */
async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test('długi link lub e-mail w notatce nie rozpycha karty zlecenia w bok', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const longWord = `bardzo.dlugi.adres.${'x'.repeat(120)}@przyklad.pl`;
  await page.goto('/zlecenia/nowe');
  await page.getByLabel('Klient').fill(`Klient z linkiem ${Date.now()}`);
  await page.getByLabel('Notatka').fill(longWord);
  await page.getByRole('button', { name: 'Zapisz zlecenie' }).click();

  const card = page.getByRole('region', { name: 'Szczegóły zlecenia' });
  await expect(card.getByText(longWord)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
});

test('edytor rodzaju pracy mieści się w wąskim oknie laptopa (1024 px)', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/ustawienia/prace/nowy');
  const stepName = page.getByLabel('Nazwa kroku 1');
  await expect(stepName).toBeVisible();
  expect((await stepName.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(120);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
});
