import { DayCounter, type LocalDate } from '../urgency/day-counter.js';
import { optional, parsePhone, parsePrice } from '../common/form-fields.js';

/** Dane zlecenia wpisywane przy dodawaniu. Klient, telefon i miejscowość mogą zostać puste. */
export interface OrderInput {
  clientName: string;
  phone: string;
  town: string;
  workTypeId: number;
  plot: string | null;
  office: string | null;
  pricePln: number | null;
  note: string | null;
  /** Data pomiaru w terenie; opcjonalna (termin bywa uzgadniany z urzędem, dopisuje się go później z karty zlecenia). */
  measurementOn: LocalDate | null;
  /** Osoba prowadząca zlecenie (opcjonalnie); do niej należą kroki bez przypisanej osoby. */
  leadPerson?: string | null;
  /** Numer zlecenia nadawany w biurze, np. „125 podział” (opcjonalny, wolny tekst). */
  orderNumber?: string | null;
}

/**
 * Imię i nazwisko zapisywane, gdy pole „Klient” zostało puste (od 11.12.2026 nic w formularzu nie jest obowiązkowe).
 * Baza wymaga niepustej nazwy klienta, a ten napis od razu mówi, czego brakuje.
 */
export const NO_CLIENT_NAME = 'Klient nie podany';

/** Najdłuższy numer zlecenia (żeby zmieścił się na karcie i monitorze). */
export const MAX_ORDER_NUMBER_LENGTH = 40;

const dateChecker = new DayCounter('calendar');

/** Sprawdza i porządkuje dane zlecenia; rzuca czytelny błąd przy złych danych. */
export function parseOrderInput(raw: OrderInput): OrderInput {
  return {
    clientName: optional(raw.clientName) ?? NO_CLIENT_NAME,
    phone: optional(raw.phone) === null ? '' : parsePhone(raw.phone),
    town: optional(raw.town) ?? '',
    workTypeId: parseWorkTypeId(raw.workTypeId),
    plot: optional(raw.plot),
    office: optional(raw.office),
    pricePln: parsePrice(raw.pricePln),
    note: optional(raw.note),
    measurementOn: parseMeasurementDate(raw.measurementOn),
    leadPerson: optional(raw.leadPerson ?? null),
    orderNumber: parseOrderNumber(raw.orderNumber ?? null),
  };
}

function parseWorkTypeId(value: number): number {
  if (!Number.isInteger(value) || value < 1) throw new Error('Wybierz rodzaj pracy');
  return value;
}

/** Sprawdza datę pomiaru w formacie RRRR-MM-DD (null = brak daty). */
export function parseMeasurementDate(value: LocalDate | null): LocalDate | null {
  if (value === null) return null;
  try {
    dateChecker.daysBetween(value, value);
  } catch {
    throw new Error(`Nieprawidłowa data pomiaru: „${value}”`);
  }
  return value;
}

/** Numer zlecenia: litery, cyfry i inne znaki dowolnie; pusty = brak numeru. */
export function parseOrderNumber(value: string | null): string | null {
  const number = optional(value);
  if (number !== null && number.length > MAX_ORDER_NUMBER_LENGTH) {
    throw new Error(`Numer zlecenia może mieć najwyżej ${MAX_ORDER_NUMBER_LENGTH} znaków`);
  }
  return number;
}
