import { html, type SafeHtml } from './html.js';
import { formatDate, personTag } from './view-helpers.js';
import type { PlanItem } from '../modules/plan/plan-service.js';
import { MAX_PLAN_TEXT_LENGTH } from '../modules/plan/plan-service.js';
import type { Person } from '../modules/people/people-repository.js';
import type { LocalDate } from '../modules/urgency/day-counter.js';
import { APP_NAME } from '../app-name.js';

/** Co ile minut przypominać o niezrobionych pozycjach planu (prośba klienta z 11.12.2026). */
export const PLAN_REMINDER_MINUTES = 15;

/** Ekran „Plan na dziś”: dopisywanie, odhaczanie, usuwanie i włącznik przypomnień. */
export function planPage(
  items: PlanItem[],
  people: Person[],
  today: LocalDate,
  error: string | null,
): SafeHtml {
  return html`<section class="form-page plan-page">
    <h2>Plan na dziś <small>${formatDate(today)}</small></h2>
    ${error ? html`<p class="error" role="alert">${error}</p>` : ''}
    <form method="post" action="/plan" class="plan-add">
      <input
        name="text"
        class="text"
        required
        maxlength="${MAX_PLAN_TEXT_LENGTH}"
        placeholder="Co trzeba dziś zrobić?"
        aria-label="Co trzeba dziś zrobić?"
      />
      <select name="forPerson" aria-label="Dla kogo">
        <option value="">dla wszystkich</option>
        ${people.map((p) => html`<option value="${p.name}">dla: ${p.name}</option>`)}
      </select>
      <button class="primary">+ Dodaj</button>
    </form>
    ${
      items.length === 0
        ? html`<p class="muted">Na dziś nic nie zaplanowano.</p>`
        : html`<ul class="plan">
            ${items.map((item) => planItem(item, today))}
          </ul>`
    }
    ${reminderSwitch()}
  </section>`;
}

function planItem(item: PlanItem, today: LocalDate): SafeHtml {
  const done = item.doneOn !== null;
  const toggle = done
    ? html`<button class="secondary small" formaction="/plan/${item.id}/przywroc">↺ Przywróć</button>`
    : html`<button class="primary small" formaction="/plan/${item.id}/zrobione">✓ Zrobione</button>`;
  return html`<li class="plan-item${done ? ' done' : ''}">
    <form method="post" action="/plan/${item.id}/zrobione" class="plan-row">
      ${toggle}
      <span class="plan-text">${item.text}</span>
      ${item.forPerson ? personTag(item.forPerson) : ''}
      ${item.addedOn < today && !done ? html`<small class="late">z ${formatDate(item.addedOn)}</small>` : ''}
      <button class="link-danger small" formaction="/plan/${item.id}/usun" aria-label="Usuń: ${item.text}">
        Usuń
      </button>
    </form>
  </li>`;
}

/** Włącznik przypomnień (zapamiętany w tej przeglądarce) i zgoda na powiadomienia Windows. */
function reminderSwitch(): SafeHtml {
  return html`<div class="plan-reminders">
    <h3>Przypomnienia co ${PLAN_REMINDER_MINUTES} minut</h3>
    <p class="muted">
      Gdy coś z planu jest jeszcze do zrobienia, co ${PLAN_REMINDER_MINUTES} minut u góry ekranu pojawia się
      żółty pasek, a jeśli zezwolisz, także powiadomienie Windows. Działa, gdy program jest otwarty w
      przeglądarce.
    </p>
    <button type="button" class="secondary" id="plan-przelacz">Przypomnienia: włączone</button>
    <button type="button" class="secondary" id="plan-pozwol">Zezwól na powiadomienia Windows</button>
  </div>`;
}

/** Żółty pasek przypomnienia (ukryty; pokazuje go skrypt strony). */
export const PLAN_REMINDER_BAR = html`<div id="plan-przypomnienie" class="plan-bar" role="status" hidden>
  <span></span> <a href="/plan">Otwórz plan</a>
  <button type="button" class="secondary small" id="plan-zamknij">Zamknij</button>
</div>`;

/**
 * Skrypt przypomnień (na każdej stronie z menu). Czas ostatniego przypomnienia jest w przeglądarce,
 * więc odświeżanie strony co minutę nie liczy 15 minut od nowa. Stałe z kodu, bez danych od użytkownika.
 */
export const PLAN_REMINDER_SCRIPT = `
(function () {
  var box = document.getElementById('plan-przypomnienie');
  if (!box) return;
  var EVERY_MS = ${PLAN_REMINDER_MINUTES} * 60 * 1000;
  function get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function put(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
  function isOff() { return get('zge:plan-przypomnienia') === 'off'; }
  function show(notify) {
    fetch('/plan/dzis.json').then(function (r) { return r.json(); }).then(function (plan) {
      if (!plan.open) { put('zge:plan-pokaz', ''); box.hidden = true; return; }
      var text = 'Plan na dziś: ' + plan.open + ' do zrobienia (' + plan.items.slice(0, 3).join(', ') + (plan.open > 3 ? ', …' : '') + ')';
      box.querySelector('span').textContent = '⏰ ' + text;
      box.hidden = false;
      put('zge:plan-pokaz', '1');
      if (notify && window.Notification && Notification.permission === 'granted') new Notification(${JSON.stringify(APP_NAME)}, { body: text });
    }).catch(function () {});
  }
  if (!Number(localStorage.getItem('zge:plan-ostatnio'))) put('zge:plan-ostatnio', String(Date.now()));
  if (location.pathname === '/plan') put('zge:plan-pokaz', '');
  else if (get('zge:plan-pokaz') === '1' && !isOff()) show(false);
  document.getElementById('plan-zamknij').addEventListener('click', function () { box.hidden = true; put('zge:plan-pokaz', ''); });
  setInterval(function () {
    if (isOff() || Date.now() - Number(get('zge:plan-ostatnio')) < EVERY_MS) return;
    put('zge:plan-ostatnio', String(Date.now()));
    // Najpierw zapamiętaj „pokaż pasek”: gdyby strona zaraz się odświeżyła, pasek wróci po odświeżeniu.
    if (location.pathname !== '/plan') { put('zge:plan-pokaz', '1'); show(true); }
  }, 30000);
  var toggle = document.getElementById('plan-przelacz');
  if (toggle) {
    var label = function () { toggle.textContent = 'Przypomnienia: ' + (isOff() ? 'wyłączone' : 'włączone'); };
    label();
    toggle.addEventListener('click', function () { put('zge:plan-przypomnienia', isOff() ? 'on' : 'off'); label(); });
  }
  var allow = document.getElementById('plan-pozwol');
  if (allow) {
    if (!window.Notification) allow.hidden = true;
    else if (Notification.permission === 'granted') { allow.disabled = true; allow.textContent = 'Powiadomienia Windows: zezwolono'; }
    allow.addEventListener('click', function () {
      Notification.requestPermission().then(function (p) {
        if (p === 'granted') { allow.disabled = true; allow.textContent = 'Powiadomienia Windows: zezwolono'; }
      });
    });
  }
})();`;

export const PLAN_STYLES = `
.plan-add { display:flex; gap:8px; flex-wrap:wrap; margin:12px 0 16px; }
.plan-add input { flex:1 1 280px; font:inherit; padding:9px 10px; border:1px solid var(--line); border-radius:10px; background:var(--card); color:var(--ink); }
.plan-add select { font:inherit; padding:9px 10px; border:1px solid var(--line); border-radius:10px; background:var(--card); color:var(--ink); }
.plan { list-style:none; padding:0; margin:0; }
.plan-item { border-bottom:1px solid var(--line); padding:8px 0; }
.plan-row { display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
.plan-text { flex:1 1 200px; font-size:18px; }
.plan-item.done .plan-text { text-decoration:line-through; color:var(--muted); }
.plan-reminders { margin-top:24px; }
.plan-bar { position:sticky; top:0; z-index:5; display:flex; gap:12px; align-items:center; flex-wrap:wrap; background:var(--yellow); color:var(--yellow-ink); border-radius:12px; padding:10px 14px; margin-bottom:12px; font-weight:700; }
.plan-bar[hidden] { display:none; }
.link-danger { background:transparent; border:0; color:var(--red-ink); text-decoration:underline; cursor:pointer; }
`;
