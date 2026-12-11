import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Decyzja z 11.12: użytkownik nigdzie nie widzi „ZGE” (nazwa programu: Program Manager).
 * Sprawdza to, co widać na Windowsie: nazwy plików do klikania, ikonek i skrótów, tytuły okien i komunikaty.
 * Nazwy wewnętrzne (zmienne ZGE_..., plik zge.db) zostają, bo użytkownik ich nie widzi.
 */
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const batFiles = readdirSync(REPO).filter((name) => name.endsWith('.bat'));

/** Teksty widoczne dla użytkownika: komunikaty echo, tytuł okna (start "..."), nazwy skrótów .lnk i ikonek. */
function visibleTexts(content: string): string[] {
  const lines = content.split(/\r?\n/).filter((line) => !/^\s*rem\b/i.test(line));
  const echoes = lines.filter((line) => /\becho\b/i.test(line) && !/>\s*"?dane\\/i.test(line));
  const titles = lines.flatMap((line) => [...line.matchAll(/start "([^"]+)"/g)].map((m) => m[1] ?? ''));
  const shortcuts = [...content.matchAll(/[\w\- ]+\.(?:lnk|ico)/g)].map((m) => m[0]);
  return [...echoes, ...titles, ...shortcuts];
}

describe('pliki Windows: nazwa „Program Manager”, bez „ZGE”', () => {
  it('has the expected launcher files', () => {
    expect(batFiles.sort()).toEqual([
      'Ikonki na pulpicie.bat',
      'Uruchom ponownie program.bat',
      'Uruchom program.bat',
      'Wyłącz autostart.bat',
      'Włącz autostart.bat',
      'Zatrzymaj program.bat',
    ]);
  });

  it('icon pictures have no "zge" in their names', () => {
    expect(readdirSync(path.join(REPO, 'ikony')).sort()).toEqual([
      'uruchom-ponownie.ico',
      'uruchom.ico',
      'zamknij.ico',
    ]);
  });

  it.each(batFiles)('%s shows no "ZGE" in messages, window titles or shortcut names', (name) => {
    const content = readFileSync(path.join(REPO, name), 'utf8');
    const shown = visibleTexts(content).filter((text) => !OLD_SHORTCUTS.includes(text.trim()));
    expect(shown.join('\n')).not.toMatch(/zge/i);
  });

  it('the server window is titled "Program Manager - nie zamykaj tego okna"', () => {
    const content = readFileSync(path.join(REPO, 'Uruchom program.bat'), 'utf8');
    expect(content).toContain('start "Program Manager - nie zamykaj tego okna"');
  });
});

/** Stare nazwy skrótów: pliki .bat je usuwają przy aktualizacji, więc mogą być wymienione z nazwy. */
const OLD_SHORTCUTS = ['ZGE Menedzer.lnk', 'ZGE zamknij.lnk', 'ZGE uruchom ponownie.lnk'];
