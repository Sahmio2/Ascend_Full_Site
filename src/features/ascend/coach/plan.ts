/** The shape of a client's plan, and the rules the editor and the server share. */
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const MEALS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'] as const;
export const MUSCLES = ['Legs', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core'] as const;
export const WEIGHED = ['Cooked', 'Raw', 'Dry', 'Peeled', 'Drained', 'As sold'] as const;

/** Values stay as typed, so an unfinished draft can be saved. `planProblems` checks them before publishing. */
export interface PlanExercise { name: string; muscle: string; sets: string; reps: string; rest: string; swap: string }
export interface PlanFood { name: string; weighed: string; grams: string; swap: string }
export interface PlanDay { day: string; focus: string; exercises: PlanExercise[] }
export interface PlanMeal { meal: string; foods: PlanFood[] }
export interface Plan { training: PlanDay[]; nutrition: PlanMeal[]; notes: string }

export const LIMITS = { items: 30, name: 120, value: 40, notes: 4000 };

export const emptyPlan = (): Plan => ({
  training: DAYS.map(day => ({ day, focus: '', exercises: [] })),
  nutrition: MEALS.map(meal => ({ meal, foods: [] })),
  notes: '',
});

/** What still has to be fixed before this plan can be published. */
export function planProblems({ training, nutrition }: Pick<Plan, 'training' | 'nutrition'>) {
  const problems: string[] = [];
  if (!training.some(day => day.exercises.length)) problems.push('Training: add at least one exercise.');
  for (const { day, exercises } of training) {
    for (const exercise of exercises) {
      const label = `${day}, ${exercise.name.trim() || 'unnamed exercise'}`;
      if (!exercise.name.trim()) problems.push(`${label}: add a name.`);
      if (!/^([1-9]|1\d|20)$/.test(exercise.sets.trim())) problems.push(`${label}: sets must be a whole number from 1 to 20.`);
      if (!exercise.reps.trim()) problems.push(`${label}: add the reps.`);
      if (!exercise.rest.trim()) problems.push(`${label}: add the rest.`);
    }
  }
  if (!nutrition.some(meal => meal.foods.length)) problems.push('Meals: add at least one food.');
  for (const { meal, foods } of nutrition) {
    for (const food of foods) {
      const label = `${meal}, ${food.name.trim() || 'unnamed food'}`;
      if (!food.name.trim()) problems.push(`${label}: add a name.`);
      const grams = food.grams.trim();
      if (!/^\d+(\.\d+)?$/.test(grams) || Number(grams) <= 0 || Number(grams) > 5000) problems.push(`${label}: grams must be a number up to 5000.`);
    }
  }
  return problems;
}

/** `list` is a day or a meal, by position. A library item has no list yet. */
export type DragSource<Item> = { item: Item } | { list: number; index: number } | { list: number; whole: true };
export type DropTarget = { list: number; index: number } | 'remove';

/** Every change to where things sit goes through here. The lists passed in are not changed. */
export function moveItem<Item>(lists: Item[][], source: DragSource<Item>, target: DropTarget): Item[][] {
  const next = lists.map(list => [...list]);
  if ('whole' in source) {
    if (target !== 'remove') [next[source.list], next[target.list]] = [next[target.list], next[source.list]];
    return next;
  }
  let item: Item;
  let index = target === 'remove' ? 0 : target.index;
  if ('item' in source) item = { ...source.item };
  else {
    [item] = next[source.list].splice(source.index, 1);
    // Taking an item out moves everything below it up by one.
    if (target !== 'remove' && target.list === source.list && source.index < target.index) index -= 1;
  }
  if (target !== 'remove') next[target.list].splice(index, 0, item);
  return next;
}
