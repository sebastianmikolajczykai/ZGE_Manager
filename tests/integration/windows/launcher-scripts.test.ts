import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Pliki do klikania dla klienta (Windows). Na Linuksie test jest pomijany;
 * w CI uruchamia się na windows-latest.
 */
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const TEST_PORT = '3987';
const STARTUP_TIMEOUT_MS = 180_000;
let runCount = 0;
const ICONS = [
  'Program Manager - uruchom ponownie.lnk',
  'Program Manager - zamknij.lnk',
  'Program Manager.lnk',
];
const STARTUP_PARTS = ['Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup'];

/** Uruchamia plik .bat; zwraca kod wyjścia i to, co plik wypisał (do diagnozy w CI). */
function runScript(name: string, env: NodeJS.ProcessEnv): { status: number | null; output: string } {
  // Osobny plik na każde uruchomienie: serwer startowany w tle dziedziczy uchwyt pliku z pierwszego uruchomienia.
  runCount += 1;
  const logFile = path.join(env.ZGE_TEST_DIR as string, `${runCount}-${name}.log`);
  // Wyjście do pliku, a nie do potoku: uruchomiony w tle serwer nie trzyma potoków, więc test nie czeka na jego koniec.
  const result = spawnSync('cmd.exe', ['/d', '/s', '/c', `""${name}" > "${logFile}" 2>&1"`], {
    cwd: REPO,
    env,
    stdio: 'ignore',
    windowsVerbatimArguments: true,
  });
  const output = existsSync(logFile) ? readFileSync(logFile, 'utf8') : '(brak wyjścia)';
  return { status: result.status, output };
}

function expectSuccess(name: string, env: NodeJS.ProcessEnv): void {
  const { status, output } = runScript(name, env);
  expect(status, `${name} wypisał:\n${output}`).toBe(0);
}

async function isRunning(): Promise<boolean> {
  try {
    return (await fetch(`http://127.0.0.1:${TEST_PORT}/health`)).ok;
  } catch {
    return false;
  }
}

describe.runIf(process.platform === 'win32')('pliki Windows: uruchomienie, kopia, autostart', () => {
  let dir: string;
  let env: NodeJS.ProcessEnv;

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'zge-win-'));
    env = {
      ...process.env,
      PORT: TEST_PORT,
      DB_PATH: path.join(dir, 'dane', 'zge.db'),
      BACKUP_DIR: path.join(dir, 'OneDrive', 'ZGE kopie'),
      APPDATA: path.join(dir, 'AppData'),
      ZGE_BEZ_PRZEGLADARKI: '1',
      ZGE_BEZ_PAUZY: '1',
      ZGE_TEST_DIR: dir,
      ZGE_PULPIT: path.join(dir, 'Pulpit'),
    };
    mkdirSync(env.ZGE_PULPIT as string);
  });

  afterAll(() => {
    runScript('Zatrzymaj program.bat', env);
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  });

  it(
    '"Uruchom program" starts the app, which makes today\'s backup; "Zatrzymaj program" stops it',
    async () => {
      const startup = path.join(env.APPDATA as string, ...STARTUP_PARTS);
      mkdirSync(startup, { recursive: true });
      writeFileSync(path.join(startup, 'ZGE Menedzer.lnk'), ''); // autostart ze starej wersji

      expectSuccess('Uruchom program.bat', env);
      expect(await isRunning()).toBe(true);
      // Aktualizacja: stary skrót w autostarcie zamieniony na nowy.
      expect(readdirSync(startup)).toEqual(['Program Manager.lnk']);
      // Pierwsze uruchomienie tworzy ikonki na pulpicie i zapisuje start w dzienniku.
      expect(readdirSync(env.ZGE_PULPIT as string).sort()).toEqual(ICONS);
      expect(readFileSync(path.join(REPO, 'dane', 'uruchomienia.log'), 'utf8')).toContain('start');
      expect(readdirSync(env.BACKUP_DIR as string)).toEqual([
        expect.stringMatching(/^zge-\d{4}-\d{2}-\d{2}\.db$/),
      ]);

      expectSuccess('Uruchom program.bat', env); // druga próba: aplikacja już działa
      expectSuccess('Zatrzymaj program.bat', env);
      expect(await isRunning()).toBe(false);
    },
    STARTUP_TIMEOUT_MS,
  );

  it(
    '"Uruchom ponownie program" restarts a running app and also starts one that was not running (uwaga z 11.12)',
    async () => {
      expectSuccess('Uruchom ponownie program.bat', env); // nie działała: po prostu startuje
      expect(await isRunning()).toBe(true);
      expectSuccess('Uruchom ponownie program.bat', env); // działała: zamyka i startuje od nowa
      expect(await isRunning()).toBe(true);
      expectSuccess('Zatrzymaj program.bat', env);
      expect(await isRunning()).toBe(false);
    },
    STARTUP_TIMEOUT_MS * 2,
  );

  it('"Ikonki na pulpicie" puts start, close and restart icons (with their own pictures) and removes the old ZGE icons on the desktop', () => {
    const desktop = path.join(dir, 'Pulpit-reczny');
    mkdirSync(desktop);
    writeFileSync(path.join(desktop, 'ZGE Menedzer.lnk'), ''); // stara ikonka sprzed zmiany nazwy
    expectSuccess('Ikonki na pulpicie.bat', { ...env, ZGE_PULPIT: desktop });
    expect(readdirSync(desktop).sort()).toEqual(ICONS);
    const icon = spawnSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `(New-Object -ComObject WScript.Shell).CreateShortcut('${path.join(desktop, 'Program Manager - zamknij.lnk')}').IconLocation`,
      ],
      { encoding: 'utf8' },
    ).stdout;
    expect(icon).toMatch(/ikony\\zamknij\.ico,0/);
  }, 60_000);

  it('"Włącz autostart" adds a shortcut to Windows startup and "Wyłącz autostart" removes it', () => {
    const startup = path.join(env.APPDATA as string, ...STARTUP_PARTS);
    const shortcut = path.join(startup, 'Program Manager.lnk');
    const oldShortcut = path.join(startup, 'ZGE Menedzer.lnk');
    mkdirSync(startup, { recursive: true });
    writeFileSync(oldShortcut, ''); // stary skrót sprzed zmiany nazwy: nie może zostać (podwójny start)

    expectSuccess('Włącz autostart.bat', env);
    expect(existsSync(shortcut)).toBe(true);
    expect(existsSync(oldShortcut)).toBe(false);
    // Z autostartu program czeka dłużej na start (Windows dopiero się uruchamia).
    const args = spawnSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `(New-Object -ComObject WScript.Shell).CreateShortcut('${shortcut}').Arguments`,
      ],
      { encoding: 'utf8' },
    ).stdout;
    expect(args.trim()).toBe('/autostart');

    expectSuccess('Wyłącz autostart.bat', env);
    expect(existsSync(shortcut)).toBe(false);
  }, 60_000);
});
