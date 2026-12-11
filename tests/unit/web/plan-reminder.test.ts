import { describe, it, expect } from 'vitest';
import { layout } from '../../../src/web/views.js';
import { html } from '../../../src/web/html.js';
import { PLAN_REMINDER_MINUTES } from '../../../src/web/plan-views.js';

describe('przypomnienie „Plan na dziś” co 15 minut', () => {
  const page = layout('Tablica', html`<p>treść</p>`);

  it('runs every 15 minutes on every screen with the menu', () => {
    expect(PLAN_REMINDER_MINUTES).toBe(15);
    expect(page).toContain('/plan/dzis.json');
    expect(page).toContain('id="plan-przypomnienie"');
  });

  it('remembers the last reminder in the browser, so the 60-second page refresh does not restart the count', () => {
    expect(page).toContain("localStorage.getItem('zge:plan-ostatnio')");
  });
});
