import { NO_CLIENT_NAME, optional, optionalClient, optionalPhone } from '../common/form-fields.js';

/** Dane klienta w zleceniu, które można dopisać lub poprawić z karty (pusty telefon / miejscowość = ''). */
export interface ClientData {
  clientName: string;
  phone: string;
  town: string;
  plot: string | null;
}

/** Sprawdza i porządkuje dane klienta z formularza (wszystkie pola opcjonalne, telefon musi być poprawny). */
export function parseClientData(raw: ClientData): ClientData {
  return {
    clientName: optionalClient(raw.clientName),
    phone: optionalPhone(raw.phone),
    town: optional(raw.town) ?? '',
    plot: optional(raw.plot),
  };
}

const FIELD_LABELS: Record<keyof ClientData, string> = {
  clientName: 'klient',
  phone: 'telefon',
  town: 'miejscowość',
  plot: 'działka',
};

const EMPTY = 'brak';

/** Opis zmian do historii, np. „telefon: brak → 600 100 200”; pusty tekst = nic się nie zmieniło. */
export function clientChanges(before: ClientData, after: ClientData): string {
  const shown = (field: keyof ClientData, value: string | null) =>
    value === null || value === '' || (field === 'clientName' && value === NO_CLIENT_NAME) ? EMPTY : value;
  return (Object.keys(FIELD_LABELS) as (keyof ClientData)[])
    .filter((field) => before[field] !== after[field])
    .map((field) => `${FIELD_LABELS[field]}: ${shown(field, before[field])} → ${shown(field, after[field])}`)
    .join('; ');
}
