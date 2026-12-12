import { SafeHtml } from './html.js';

/**
 * Znak programu „Lista zleceń” (wybór Sebastiana z 11.12.2026): podkładka z odhaczonymi zleceniami
 * na ciemnym tle, zielone akcenty w kolorach programu. Ten sam rysunek jest w ikonkach na pulpicie
 * (ikony/*.ico) i na karcie przeglądarki. Rysunek ma stałą treść (bez danych użytkownika).
 */
const APP_ICON_DRAWING =
  '<defs><linearGradient id="pm-tlo" x1="0" y1="0" x2="0" y2="1">' +
  '<stop offset="0" stop-color="#1f2937"/><stop offset="1" stop-color="#0b0f17"/></linearGradient></defs>' +
  '<rect x="8" y="8" width="240" height="240" rx="52" fill="url(#pm-tlo)"/>' +
  '<rect x="46" y="46" width="164" height="182" rx="22" fill="#fff"/>' +
  '<rect x="92" y="30" width="72" height="34" rx="12" fill="#24B109"/>' +
  '<g fill="none" stroke="#189400" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M70 88 l12 12 l22 -24"/><path d="M70 136 l12 12 l22 -24"/></g>' +
  '<rect x="120" y="81" width="70" height="14" rx="7" fill="#374151"/>' +
  '<rect x="120" y="129" width="56" height="14" rx="7" fill="#374151"/>' +
  '<circle cx="86" cy="184" r="11" fill="none" stroke="#9ca3af" stroke-width="8"/>' +
  '<rect x="120" y="177" width="70" height="14" rx="7" fill="#d1d5db"/>';

const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"';

/** Znak obok nazwy programu w menu bocznym (ozdoba, czytnik ekranu go pomija). */
export const APP_ICON = new SafeHtml(
  `${SVG_OPEN} class="app-icon" width="34" height="34" aria-hidden="true">${APP_ICON_DRAWING}</svg>`,
);

/** Ikonka na karcie przeglądarki (favicon) jako wbudowany obrazek, bez osobnego pliku. */
export const APP_FAVICON = new SafeHtml(
  `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${Buffer.from(
    `${SVG_OPEN}>${APP_ICON_DRAWING}</svg>`,
  ).toString('base64')}" />`,
);
