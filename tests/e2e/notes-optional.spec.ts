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

  // Dane klienta dopisane później z karty.
  await card.getByText('Uzupełnij dane klienta').click();
  await card.getByLabel('Klient', { exact: true }).fill('Ewa Późniejsza (przykład)');
  await card.getByLabel('Telefon', { exact: true }).fill('601 000 000');
  await clickAndConfirm(page, card.getByRole('button', { name: 'Zapisz dane: Łukasz' }));
  await expect(card.getByRole('link', { name: '601 000 000' })).toBeVisible();
  await expect(card.getByText('Ewa Późniejsza (przykład)', { exact: true })).toBeVisible();

  // Poprawka i usunięcie notatki.
  await card.locator('.notes').getByText('Popraw / usuń').click();
  await card.getByLabel('Treść notatki').fill('Klient oddzwoni we wtorek');
  await clickAndConfirm(page, card.getByRole('button', { name: 'Zapisz poprawkę: Bartek' }));
  await expect(card.locator('.notes')).toContainText('Klient oddzwoni we wtorek');
  await expect(card.locator('.notes')).toContainText('poprawiona');
  await card.locator('.notes').getByText('Popraw / usuń').click();
  await clickAndConfirm(page, card.getByRole('button', { name: 'Usuń notatkę: Bartek' }));
  await expect(card.getByText('Brak notatek.')).toBeVisible();
});

test('uwagi z 11.12: oferta bez klienta i telefonu zapisuje się', async ({ page }) => {
  await page.goto('/oferty/nowa');
  await page.getByLabel('Nr działki').fill(`E2E-${Date.now()}`);
  await page.getByRole('button', { name: 'Zapisz ofertę' }).click();
  const card = page.locator('.detail');
  await expect(card.getByRole('heading', { name: 'Klient nie podany' })).toBeVisible();
});
