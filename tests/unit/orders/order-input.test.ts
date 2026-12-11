import { describe, it, expect } from 'vitest';
import { NO_CLIENT_NAME, parseOrderInput, type OrderInput } from '../../../src/modules/orders/order-input.js';

const valid: OrderInput = {
  clientName: 'Jan Przykładowy',
  phone: '600 100 200',
  town: 'Przykładowo',
  workTypeId: 1,
  plot: null,
  office: null,
  pricePln: null,
  note: null,
  measurementOn: null,
};

describe('parseOrderInput', () => {
  it('accepts required fields only and trims text', () => {
    const parsed = parseOrderInput({ ...valid, clientName: '  Jan Przykładowy ' });
    expect(parsed.clientName).toBe('Jan Przykładowy');
  });

  it('turns empty optional text into null', () => {
    expect(parseOrderInput({ ...valid, plot: '  ', note: '' })).toMatchObject({ plot: null, note: null });
  });

  it('lets every typed field stay empty (uwagi z 11.12): client gets the default name, phone and town stay empty', () => {
    const parsed = parseOrderInput({ ...valid, clientName: '  ', phone: '', town: '   ' });
    expect(parsed).toMatchObject({ clientName: NO_CLIENT_NAME, phone: '', town: '' });
  });

  it('still rejects a phone that is typed but wrong', () => {
    expect(() => parseOrderInput({ ...valid, phone: '12345' })).toThrow(/telefon/i);
  });

  it.each(['12345', 'abc defg hij'])('rejects phone "%s"', (phone) => {
    expect(() => parseOrderInput({ ...valid, phone })).toThrow(/telefon/i);
  });

  it.each(['+48 600 100 200', '600-100-200', '14 684 00 00'])('accepts phone "%s"', (phone) => {
    expect(() => parseOrderInput({ ...valid, phone })).not.toThrow();
  });

  it.each([-1, 12.345, Number.NaN])('rejects price %s', (pricePln) => {
    expect(() => parseOrderInput({ ...valid, pricePln })).toThrow(/cen/i);
  });

  it('does not show „NaN” to the user when the price is not a number (e.g. typed „abc”)', () => {
    expect(() => parseOrderInput({ ...valid, pricePln: Number.NaN })).toThrow(
      'Nieprawidłowa cena: wpisz samą kwotę w zł, np. 1500 lub 1500,50',
    );
  });

  it('accepts a price with grosze', () => {
    expect(parseOrderInput({ ...valid, pricePln: 2500.5 }).pricePln).toBe(2500.5);
  });

  it('accepts a measurement date and rejects a malformed one', () => {
    expect(parseOrderInput({ ...valid, measurementOn: '2026-11-20' }).measurementOn).toBe('2026-11-20');
    expect(() => parseOrderInput({ ...valid, measurementOn: '20.11.2026' })).toThrow(/pomiaru/);
  });

  it('rejects a missing work type', () => {
    expect(() => parseOrderInput({ ...valid, workTypeId: 0 })).toThrow(/rodzaj pracy/i);
  });
});

describe('parseOrderInput: numer zlecenia (opcjonalny, litery i cyfry)', () => {
  it('keeps the office number with letters, trimmed', () => {
    expect(parseOrderInput({ ...valid, orderNumber: '  125 podział ' }).orderNumber).toBe('125 podział');
  });

  it.each([undefined, null, '', '   '])('treats %j as no number', (orderNumber) => {
    expect(parseOrderInput({ ...valid, orderNumber }).orderNumber).toBeNull();
  });

  it('rejects a number longer than 40 characters', () => {
    expect(() => parseOrderInput({ ...valid, orderNumber: 'x'.repeat(41) })).toThrow(/Numer zlecenia/);
  });

  it('accepts exactly 40 characters', () => {
    expect(parseOrderInput({ ...valid, orderNumber: 'x'.repeat(40) }).orderNumber).toHaveLength(40);
  });
});
