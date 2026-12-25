import { z } from 'zod';
import { db } from '@/server/db';
import { requireUser } from '@/server/auth';
import { calendarDay, isCalendarDate } from '@/server/calendar';
import { ApiError, assertOrigin, body, handler, json } from '@/server/http';

export const runtime = 'nodejs';

const input = z.object({
  date: z.string().refine(isCalendarDate, 'INVALID_CALENDAR_DATE'),
  foods: z.array(z.object({
    requestId: z.uuid(),
    name: z.string().trim().min(1).max(100),
    grams: z.number().positive().max(5000),
    state: z.string().trim().max(60).optional(),
  }).strict()).min(1).max(20),
}).strict();

async function requireActiveClient(request: Request) {
  assertOrigin(request);
  const userId = await requireUser(request);
  const assessment = await db().clientAssessment.findUnique({ where: { userId }, select: { status: true } });
  if (assessment?.status === 'SAFETY_HELD') throw new ApiError(403, 'SAFETY_HOLD_ACTIVE');
  return userId;
}

/** Saves food eaten outside the plan. Sending the same request again saves nothing twice. */
export const POST = handler(async request => {
  const userId = await requireActiveClient(request);
  const { date, foods } = input.parse(await body(request));
  if (date > calendarDay(new Date())) throw new ApiError(400, 'DAY_NOT_STARTED');
  await db().extraFood.createMany({
    data: foods.map(food => ({ ...food, state: food.state || null, date, userId })), skipDuplicates: true,
  });
  return json({ ok: true });
});

export const DELETE = handler(async request => {
  const userId = await requireActiveClient(request);
  const { id } = z.object({ id: z.string().min(1).max(64) }).strict().parse(await body(request));
  const { count } = await db().extraFood.updateMany({ where: { id, userId, removedAt: null }, data: { removedAt: new Date() } });
  if (!count) throw new ApiError(404, 'NOT_FOUND');
  return json({ ok: true });
});
