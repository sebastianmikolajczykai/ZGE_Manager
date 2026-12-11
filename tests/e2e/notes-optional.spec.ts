import { test, expect } from '@playwright/test';
import { clickAndConfirm } from './confirm.js';

test('uwagi z 11.12: zlecenie bez klienta, telefonu i miejscowości, potem notatka na karcie; bez logo ZGE', async ({
  page,
}) => {
  const number = `E2E bez danych ${Date.now()}`;

  await page.goto('/zlecenia/nowe');
  await expect(page.locator('.logo')).toHaveCount(0);
  await page.getByLabel('Nr zlecenia').fill(number);
  await page.getByRole('button', { name: 'Zapisz zlecenie' }).click();

  const card = page.getByRole('region', { name: 'Szczegóły zlecenia' });
  await expect(card.getByRole('heading', { name: number })).toBeVisible();
  await expect(card.getByText('Klient nie podany')).toBeVisible();
  await expect(card.getByText('Brak notatek.')).toBeVisible();

  await card.getByLabel('Nowa notatka').fill('Klient oddzwoni w poniedziałek');
  await clickAndConfirm(page, card.getByRole('button', { name: 'Dodaj notatkę: Bartek' }));
  await expect(card.locator('.notes')).toContainText('Klient oddzwoni w poniedziałek');
  await expect(card.locator('.notes')).toContainText('Bartek');
});
