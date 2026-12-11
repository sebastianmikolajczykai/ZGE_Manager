import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PlanService } from '../modules/plan/plan-service.js';
import type { PeopleRepository } from '../modules/people/people-repository.js';
import type { LocalDate } from '../modules/urgency/day-counter.js';
import { HTTP_BAD_REQUEST, HTTP_SEE_OTHER, message, type Form, type PageRenderer } from './http.js';
import { planPage } from './plan-views.js';

export interface PlanRouteServices {
  plan: PlanService;
  people: PeopleRepository;
  today: () => LocalDate;
  pages: PageRenderer;
}

/** „Plan na dziś”: ekran, dopisywanie, odhaczanie, usuwanie i dane dla przypomnień co 15 minut. */
export function registerPlanRoutes(app: FastifyInstance, s: PlanRouteServices): void {
  const render = (reply: FastifyReply, error: string | null = null) =>
    s.pages.send(
      reply,
      'Plan na dziś',
      planPage(s.plan.today(), s.people.list(), s.today(), error),
      error ? HTTP_BAD_REQUEST : 200,
    );

  app.get('/plan', (_req, reply) => render(reply));
  app.get('/plan/dzis.json', () => {
    const open = s.plan.today().filter((item) => item.doneOn === null);
    return { open: open.length, items: open.map((item) => item.text) };
  });

  const action = (path: string, act: (form: Form, id: number) => void) =>
    app.post(path, (req, reply) => {
      try {
        act(req.body as Form, Number((req.params as Form).id));
        return reply.redirect('/plan', HTTP_SEE_OTHER);
      } catch (err) {
        return render(reply, message(err));
      }
    });
  action('/plan', (f) => s.plan.add(f.text ?? '', f.forPerson ?? ''));
  action('/plan/:id/zrobione', (_f, id) => s.plan.markDone(id));
  action('/plan/:id/przywroc', (_f, id) => s.plan.markOpen(id));
  action('/plan/:id/usun', (_f, id) => s.plan.remove(id));
}
