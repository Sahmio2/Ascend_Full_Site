import { z } from 'zod';
import { db } from './db';
import { ApiError } from './http';
import { oneAtATime } from './workouts';
import type { PlanClient } from './client-plan';
import type { PlanMeal } from '../features/ascend/coach/plan';
import { dayKey, findMeal, weekOf } from '../features/ascend/portal/view';
import { Prisma } from '../generated/prisma/client';
import type { MealType } from '../generated/prisma/enums';

const food = z.object({
  name: z.string().trim().min(1).max(120),
  grams: z.number().positive().max(5000),
  state: z.string().trim().max(60).default(''),
});
export type EatenFood = z.infer<typeof food>;
const savedFoods = (value: unknown): EatenFood[] => z.array(food).safeParse(value).data ?? [];

/** Today or one of the thirteen days before it. */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const age = (Date.parse(dayKey(new Date())) - Date.parse(value)) / 86_400_000;
  return age >= 0 && age < 14;
}, 'Choose a day in the last two weeks');

export const mealAction = z.discriminatedUnion('status', [
  z.object({ status: z.enum(['PLANNED', 'SKIPPED', 'NOT_RECORDED']), day, meal: z.string().max(20) }),
  z.object({ status: z.literal('CHANGED'), day, meal: z.string().max(20), foods: z.array(food).min(1).max(20) }),
]);
export const foodsInput = z.object({ day, foods: z.array(food.extend({ requestId: z.uuid() })).min(1).max(20) });

export const mealType = (meal: string) => meal.toUpperCase() as MealType;
const mealsOf = (client: PlanClient) => client.plan.nutrition.filter(meal => meal.foods.length);
/** Days before this plan keep what was logged then. They never show the new plan's meals. */
const isPlanned = (client: PlanClient, date: string) => date >= dayKey(client.publishedAt);

/** One day of this week, with what the client recorded. Any other day falls back to today. */
export async function getMealDay(client: PlanClient, requested?: string, now = new Date()) {
  const { userId } = client;
  const today = dayKey(now);
  const dates = weekOf(now).dates.map(dayKey);
  const shown = dates.find(date => date === requested) ?? today;
  const [week, extras] = await Promise.all([
    db().dailyMealLog.findMany({ where: { userId, date: { in: dates }, status: { not: 'NOT_RECORDED' } }, orderBy: { createdAt: 'asc' } }),
    db().extraFood.findMany({ where: { userId, date: shown, removedAt: null }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
  ]);
  const plan = mealsOf(client);
  const logs = week.filter(log => log.date === shown);
  const planned = isPlanned(client, shown);
  const meals = (planned ? plan : []).map(meal => {
    const log = logs.find(item => item.mealType === mealType(meal.meal));
    return { ...meal, status: log?.status, eaten: savedFoods(log?.customFoods) };
  });
  return {
    today, day: shown, isToday: shown === today, isFuture: shown > today, planned, meals,
    recorded: meals.filter(meal => meal.status).length,
    logs: logs.map(log => ({ id: log.id, name: log.mealName, status: log.status })),
    extras: extras.map(item => ({ id: item.id, name: item.name, grams: Number(item.grams), state: item.state ?? '' })),
    /** Each day of the week: every planned meal recorded, some, or none. */
    week: dates.map(date => {
      const types = week.filter(log => log.date === date).map(log => log.mealType);
      const all = isPlanned(client, date) && plan.every(meal => types.includes(mealType(meal.meal)));
      return { date, recorded: !types.length ? 'no' as const : all ? 'all' as const : 'some' as const };
    }),
  };
}
export type MealDay = Awaited<ReturnType<typeof getMealDay>>;

/** Names to suggest while typing, and the last foods this client logged, to add again in one tap. */
export async function getKnownFoods({ userId, plan }: PlanClient) {
  const [extras, changed] = await Promise.all([
    db().extraFood.findMany({ where: { userId, removedAt: null }, orderBy: { createdAt: 'desc' }, take: 50 }),
    db().dailyMealLog.findMany({ where: { userId, status: 'CHANGED' }, orderBy: { date: 'desc' }, take: 30, select: { customFoods: true } }),
  ]);
  const logged = [
    ...extras.map(item => ({ name: item.name, grams: Number(item.grams), state: item.state ?? '' })),
    ...changed.flatMap(log => savedFoods(log.customFoods)),
  ];
  const once = <T extends { name: string }>(foods: T[]) =>
    foods.filter((item, index) => item.name && foods.findIndex(other => other.name.toLowerCase() === item.name.toLowerCase()) === index);
  const planned = plan.nutrition.flatMap(meal => meal.foods).flatMap(item => [{ name: item.name.trim() }, { name: item.swap.trim() }]);
  return { names: once([...planned, ...logged]).map(item => item.name).slice(0, 80), recent: once(logged).slice(0, 6) };
}

export const recordMeal = (client: PlanClient, input: z.infer<typeof mealAction>) => oneAtATime(client.userId, async tx => {
  const { userId, programmeId, version } = client;
  const meal = findMeal(client.plan.nutrition, input.meal);
  if (!meal || !isPlanned(client, input.day)) throw new ApiError(404, 'MEAL_NOT_FOUND');
  const key = { userId, date: input.day, mealType: mealType(meal.meal) };
  const before = await tx.dailyMealLog.findUnique({ where: { userId_date_mealType: key } });
  const foods = input.status === 'CHANGED' ? input.foods : null;
  if (input.status === 'NOT_RECORDED') {
    if (!before) return;
    await tx.dailyMealLog.delete({ where: { id: before.id } });
  } else {
    const data = { status: input.status, mealName: meal.meal, customFoods: foods ?? Prisma.DbNull, recordedAt: new Date() };
    await tx.dailyMealLog.upsert({
      where: { userId_date_mealType: key }, update: data,
      create: { ...key, ...data, programmeDraftId: programmeId, programmeVersion: version },
    });
  }
  await tx.mealAuditLog.create({
    data: {
      ...key, action: input.status === 'NOT_RECORDED' ? 'RESET_NOT_RECORDED' : before ? 'UPDATED' : 'CREATED',
      previousStatus: before?.status, newStatus: input.status, programmeVersion: before?.programmeVersion ?? version,
      payload: { mealName: meal.meal, foods: input.status === 'NOT_RECORDED' ? savedFoods(before?.customFoods) : foods },
    },
  });
});

/** Sending the same request again saves nothing twice. */
export const addFoods = ({ userId }: PlanClient, input: z.infer<typeof foodsInput>) => db().extraFood.createMany({
  data: input.foods.map(item => ({ ...item, name: item.name.slice(0, 100), state: item.state || null, date: input.day, userId })), skipDuplicates: true,
});

export async function removeFood({ userId }: PlanClient, id: string) {
  const { count } = await db().extraFood.updateMany({ where: { id, userId, removedAt: null }, data: { removedAt: new Date() } });
  if (!count) throw new ApiError(404, 'NOT_FOUND');
}

/** Seven days of every food in the plan, in the plan's own weights. */
export function weekOfFood(nutrition: PlanMeal[]) {
  const items = new Map<string, { name: string; weighed: string; grams: number }>();
  for (const { name, weighed, grams } of nutrition.flatMap(meal => meal.foods)) {
    const key = `${name.trim()}|${weighed}`.toLowerCase();
    const item = items.get(key) ?? { name: name.trim(), weighed: weighed.trim().toLowerCase(), grams: 0 };
    item.grams += (Number(grams) || 0) * 7;
    items.set(key, item);
  }
  return [...items].map(([key, { name, weighed, grams }]) => ({
    key, name,
    amount: [grams >= 1000 ? `${Number((grams / 1000).toFixed(2))} kg` : `${Number(grams.toFixed(1))} g`, weighed].filter(Boolean).join(' '),
  }));
}
