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
  const [weekLogs, extras] = await Promise.all([
    db().dailyMealLog.findMany({
      where: { userId, date: { in: week.dates.map(calendarDay) }, status: { not: 'NOT_RECORDED' } }, orderBy: { createdAt: 'asc' },
      select: { id: true, date: true, mealType: true, mealName: true, status: true, customFoods: true },
    }),
    db().extraFood.findMany({
      where: { userId, date: day, removedAt: null }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, grams: true, state: true },
    }),
  ]);
  // Days before this plan started keep what was logged then. They never show the new plan's meals.
  const isPlanned = (date: string) => !programme.publishedAt || date >= calendarDay(programme.publishedAt);
  const planned = isPlanned(day);
  const plan = mealsFrom(programme.nutritionJson);
  const logs = weekLogs.filter(log => log.date === day);
  const meals = (planned ? plan : []).map(meal => {
    const log = logs.find(item => item.mealType === meal.kind);
    return { ...meal, status: log?.status, eaten: foodList.safeParse(log?.customFoods).data ?? [] };
  });
  /** For each day of the week: every planned meal recorded, some, or none. */
  const progress = week.dates.map(calendarDay).map(date => {
    const types = new Set(weekLogs.filter(log => log.date === date).map(log => log.mealType));
    if (!types.size) return 'none';
    return isPlanned(date) && plan.length > 0 && plan.every(meal => meal.kind && types.has(meal.kind)) ? 'all' : 'some';
  });
  return {
    ...week, progress, today: week.day, day, isToday: day === week.day, isFuture: day > week.day, planned, meals, logs,
    recorded: meals.filter(meal => meal.status).length,
    extras: extras.map(item => ({ ...item, grams: Number(item.grams) })),
  };
}

export type MealDay = Awaited<ReturnType<typeof getMealDay>>;

/** Names to suggest while typing, and the last foods this client logged, to add again in one tap. */
export async function knownFoods({ userId, programme }: Client) {
  const [extras, changed] = await Promise.all([
    db().extraFood.findMany({ where: { userId, removedAt: null }, orderBy: { createdAt: 'desc' }, take: 50, select: { name: true, grams: true, state: true } }),
    db().dailyMealLog.findMany({ where: { userId, status: 'CHANGED' }, orderBy: { date: 'desc' }, take: 30, select: { customFoods: true } }),
  ]);
  const logged = [
    ...extras.map(food => ({ name: food.name, grams: Number(food.grams), state: food.state ?? '' })),
    ...changed.flatMap(log => foodList.safeParse(log.customFoods).data ?? []).map(food => ({ ...food, state: food.state ?? '' })),
  ];
  const once = <T extends { name: string }>(foods: T[]) => foods.filter((food, index) =>
    foods.findIndex(item => item.name.toLowerCase() === food.name.toLowerCase()) === index);
  return {
    names: once([...mealsFrom(programme.nutritionJson).flatMap(meal => meal.foods), ...logged]).map(food => food.name).slice(0, 60),
    recent: once(logged).slice(0, 6),
  };
}

const weight = (grams: number) => grams >= 1000
  ? `${(grams / 1000).toLocaleString('en-NG', { maximumFractionDigits: 2 })} kg`
  : `${grams.toLocaleString('en-NG', { maximumFractionDigits: 1 })} g`;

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
    name, amount: [grams && weight(grams), ...other].filter(Boolean).join(' + '),
  }));
}
