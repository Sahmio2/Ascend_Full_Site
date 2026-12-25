import { z } from 'zod';
import { mealsFrom } from '../features/ascend/portal/screens/plan-data';
import { calendarDay, getCalendar } from './client-portal';
import { db } from './db';

const foodList = z.array(z.object({ name: z.string(), grams: z.number(), state: z.string().optional() }));

type Client = { userId: string; programme: { nutritionJson: unknown; publishedAt: Date | null } };

/** The planned meals for one day of this week, with what the client recorded. Any other day falls back to today. */
export async function getMealDay({ userId, programme }: Client, requested?: string) {
  const week = getCalendar();
  const day = week.dates.map(calendarDay).find(item => item === requested) ?? week.day;
  const [logs, extras] = await Promise.all([
    db().dailyMealLog.findMany({
      where: { userId, date: day, status: { not: 'NOT_RECORDED' } }, orderBy: { createdAt: 'asc' },
      select: { id: true, mealType: true, mealName: true, status: true, customFoods: true },
    }),
    db().extraFood.findMany({
      where: { userId, date: day, removedAt: null }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, grams: true, state: true },
    }),
  ]);
  // Days before this plan started keep what was logged then. They never show the new plan's meals.
  const planned = !programme.publishedAt || day >= calendarDay(programme.publishedAt);
  const meals = (planned ? mealsFrom(programme.nutritionJson) : []).map(meal => {
    const log = logs.find(item => item.mealType === meal.kind);
    return { ...meal, status: log?.status, eaten: foodList.safeParse(log?.customFoods).data ?? [] };
  });
  return {
    ...week, today: week.day, day, isToday: day === week.day, isFuture: day > week.day, planned, meals, logs,
    recorded: meals.filter(meal => meal.status).length,
    extras: extras.map(item => ({ ...item, grams: Number(item.grams) })),
  };
}

export type MealDay = Awaited<ReturnType<typeof getMealDay>>;

/** Names to suggest while typing: the plan's own foods, then what this client logged before. */
export async function knownFoods({ userId, programme }: Client) {
  const [extras, changed] = await Promise.all([
    db().extraFood.findMany({ where: { userId, removedAt: null }, orderBy: { createdAt: 'desc' }, take: 50, select: { name: true } }),
    db().dailyMealLog.findMany({ where: { userId, status: 'CHANGED' }, orderBy: { date: 'desc' }, take: 30, select: { customFoods: true } }),
  ]);
  const names = [
    ...mealsFrom(programme.nutritionJson).flatMap(meal => meal.foods),
    ...extras, ...changed.flatMap(log => foodList.safeParse(log.customFoods).data ?? []),
  ].map(food => food.name);
  return [...new Map(names.map(name => [name.toLowerCase(), name])).values()].slice(0, 60);
}

/** Seven days of every food in the plan. Amounts are what the plan uses, not pack sizes. */
export function weekOfFood(nutritionJson: unknown) {
  const items = new Map<string, { name: string; grams: number; other: string[] }>();
  for (const { name, amount } of mealsFrom(nutritionJson).flatMap(meal => meal.foods)) {
    const key = name.toLowerCase();
    const item = items.get(key) ?? { name, grams: 0, other: [] };
    const grams = amount.match(/^([\d,]+(?:\.\d+)?)\s*g$/i);
    if (grams) item.grams += Number(grams[1].replaceAll(',', '')) * 7;
    else if (amount) item.other.push(`${amount} a day`);
    items.set(key, item);
  }
  return [...items.values()].map(({ name, grams, other }) => ({
    name, amount: [grams && `${grams.toLocaleString('en-NG', { maximumFractionDigits: 1 })} g`, ...other].filter(Boolean).join(' + '),
  }));
}
