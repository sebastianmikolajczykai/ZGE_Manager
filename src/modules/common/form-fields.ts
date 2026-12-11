/** Wspólne sprawdzanie pól formularzy (zlecenia, oferty). Rzuca czytelny błąd po polsku. */

const MIN_PHONE_DIGITS = 9;
const MAX_PHONE_DIGITS = 12;
const PHONE_ALLOWED = /^\+?[\d\s-]+$/;
const GROSZE_PER_PLN = 100;

export function required(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`Pole „${label}” jest wymagane`);
  return trimmed;
}

export function optional(value: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/**
 * Imię i nazwisko zapisywane, gdy pole „Klient” zostało puste (od 11.12.2026 nic w formularzach nie jest obowiązkowe).
 * Baza wymaga niepustej nazwy klienta, a ten napis od razu mówi, czego brakuje.
 */
export const NO_CLIENT_NAME = 'Klient nie podany';

/** Klient z formularza: pusty = NO_CLIENT_NAME. */
export function optionalClient(value: string): string {
  return optional(value) ?? NO_CLIENT_NAME;
}

/** Telefon z formularza: pusty = '' (brak), wpisany musi być poprawny. */
export function optionalPhone(value: string): string {
  return optional(value) === null ? '' : parsePhone(value);
}

export function parsePhone(value: string): string {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, '').length;
  if (!PHONE_ALLOWED.test(trimmed) || digits < MIN_PHONE_DIGITS || digits > MAX_PHONE_DIGITS) {
    throw new Error(`Nieprawidłowy numer telefonu: „${value}”`);
  }
  return trimmed;
}

export function parsePrice(value: number | null): number | null {
  if (value === null) return null;
  // Tekst, który nie jest liczbą (np. „abc”), dochodzi tu jako NaN; tego słowa użytkownik nie powinien zobaczyć.
  if (Number.isNaN(value)) throw new Error('Nieprawidłowa cena: wpisz samą kwotę w zł, np. 1500 lub 1500,50');
  const hasAtMostTwoDecimals = Number.isInteger(Math.round(value * GROSZE_PER_PLN * 1e6) / 1e6);
  if (!Number.isFinite(value) || value < 0 || !hasAtMostTwoDecimals) {
    throw new Error(`Nieprawidłowa cena: ${value} (podaj kwotę w zł, najwyżej 2 miejsca po przecinku)`);
  }
  return value;
}

/** Imię osoby wykonującej czynność (przyciski Łukasz / Bartek / Marcelina). */
export function requirePerson(person: string): string {
  const who = person.trim();
  if (!who) throw new Error('Wybierz, kto wykonał czynność');
  return who;
}
