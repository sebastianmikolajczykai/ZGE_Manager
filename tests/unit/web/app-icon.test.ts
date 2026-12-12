import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { layout } from '../../../src/web/views.js';
import { html } from '../../../src/web/html.js';

const REPO = path.resolve(__dirname, '../../..');
const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256];

/** Rozmiary obrazków zapisanych w pliku .ico (nagłówek ICONDIR + wpisy po 16 bajtów; 0 znaczy 256). */
function icoSizes(file: string): number[] {
  const data = readFileSync(path.join(REPO, 'ikony', file));
  const count = data.readUInt16LE(4);
  return Array.from({ length: count }, (_, i) => data[6 + i * 16] || 256);
}

describe('ikonka programu „Lista zleceń” (wybór Sebastiana 11.12)', () => {
  const page = layout('Tablica', html`<p>treść</p>`).toString();

  it('shows the program mark next to the name in the side menu', () => {
    const brand = page.slice(
      page.indexOf('<div class="brand">'),
      page.indexOf('</div>', page.indexOf('<div class="brand">')),
    );
    expect(brand).toMatch(/<svg[^>]*class="app-icon"[^>]*aria-hidden="true"/);
    expect(brand.indexOf('app-icon')).toBeLessThan(brand.indexOf('app-name'));
  });

  it('uses the same mark as the browser tab icon', () => {
    expect(page).toContain('<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,');
  });

  it.each(['uruchom.ico', 'zamknij.ico', 'uruchom-ponownie.ico'])(
    '%s has every size Windows needs (16–256 px)',
    (file) => {
      expect(icoSizes(file)).toEqual(ICON_SIZES);
    },
  );
});
