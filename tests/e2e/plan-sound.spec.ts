import { test, expect, type Page } from '@playwright/test';

/**
 * Dźwięk przypomnienia „Plan na dziś” (prośba z 11.12). Prawdziwego dźwięku test nie słyszy,
 * więc podmieniamy AudioContext przeglądarki na licznik piknięć.
 */
async function countBeeps(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { beeps: number; AudioContext: unknown };
    w.beeps = 0;
    const node = () => ({
      connect: () => undefined,
      frequency: { value: 0 },
      gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
      start: () => {
        w.beeps += 1;
      },
      stop: () => undefined,
    });
    w.AudioContext = class {
      state = 'running';
      currentTime = 0;
      destination = {};
      resume(): Promise<void> {
        return Promise.resolve();
      }
      createOscillator() {
        return node();
      }
      createGain() {
        return node();
      }
    };
  });
}

const beeps = (page: Page) => page.evaluate(() => (window as unknown as { beeps: number }).beeps);

test('Dźwięk przypomnień: „Testuj dźwięk” pika, przypomnienie pika, a po wyłączeniu jest cisza', async ({
  page,
}) => {
  await countBeeps(page);
  await page.clock.install();
  const item = `E2E dźwięk ${Date.now()}`;
  await page.goto('/plan');
  await page.getByLabel('Co trzeba dziś zrobić?').fill(item);
  await page.getByRole('button', { name: '+ Dodaj' }).click();

  await page.goto('/ustawienia');
  const toggle = page.getByRole('button', { name: /^Dźwięk: / });
  await expect(toggle).toHaveText('Dźwięk: włączony');
  await page.getByRole('button', { name: '🔊 Testuj dźwięk' }).click();
  await expect.poll(() => beeps(page)).toBeGreaterThan(0);

  // Przypomnienie po 15 minutach pika.
  await page.goto('/statystyki');
  await page.locator('h2').first().click(); // pierwsze kliknięcie odblokowuje dźwięk
  await page.evaluate(() => localStorage.setItem('zge:plan-ostatnio', String(Date.now() - 16 * 60 * 1000)));
  await page.clock.runFor('00:31');
  await expect(page.locator('#plan-przypomnienie')).toBeVisible();
  await expect.poll(() => beeps(page)).toBeGreaterThan(0);

  // Wyłączony dźwięk: pasek jest, piknięcia nie ma.
  await page.goto('/ustawienia');
  await page.getByRole('button', { name: /^Dźwięk: / }).click();
  await expect(page.getByRole('button', { name: /^Dźwięk: / })).toHaveText('Dźwięk: wyłączony');
  await page.goto('/statystyki');
  await page.locator('h2').first().click();
  await page.evaluate(() => localStorage.setItem('zge:plan-ostatnio', String(Date.now() - 16 * 60 * 1000)));
  await page.clock.runFor('00:31');
  await expect(page.locator('#plan-przypomnienie')).toBeVisible();
  expect(await beeps(page)).toBe(0);

  await page.goto('/plan');
  await page.locator('.plan-item', { hasText: item }).getByRole('button', { name: /Usuń/ }).click();
});
