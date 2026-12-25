import { readWorkoutProgramme, restSeconds } from "../portal/data/workoutProgramme";
import { mealsFrom, rows } from "../portal/screens/plan-data";

type Extra = Record<string, unknown>;
export type DraftExercise = Extra & { name: string; sets: string; reps: string; rest: string; swap: string; notes: string };
export type DraftWorkout = Extra & { id: string; name: string; focus: string; exercises: DraftExercise[] };
/** `amount` only holds an older weight that was not written in grams. */
export type DraftFood = Extra & { name: string; grams: string; amount?: string };
export type DraftMeal = Extra & { meal: string; food: string; time: string; ingredients: DraftFood[]; steps: string };

export const mealNames = ["Breakfast", "Lunch", "Dinner", "Snack"];
export const newExercise = (): DraftExercise => ({ name: "", sets: "3", reps: "", rest: "", swap: "", notes: "" });
export const newFood = (): DraftFood => ({ name: "", grams: "" });
export const newWorkout = (count: number): DraftWorkout =>
  ({ id: `workout-${crypto.randomUUID()}`, name: `Workout ${count + 1}`, focus: "", exercises: [newExercise()] });
export const newMeal = (meal: string): DraftMeal => ({ meal, food: "", time: "", ingredients: [newFood()], steps: "" });

const text = (value: unknown) => typeof value === "string" || typeof value === "number" ? String(value) : "";

/**
 * Plans come as one list of exercises or as named workouts. The editor always works with workouts,
 * and each keeps the id the client's screens already use, so recorded sessions still match.
 */
export function workoutsFrom(training: unknown): DraftWorkout[] {
  const plan = rows(training);
  const shown = readWorkoutProgramme(training);
  const grouped = plan.some(row => Array.isArray(row.exercises));
  return (grouped ? plan : [{ exercises: plan }]).flatMap((source: Extra) => {
    const exercises = rows(source.exercises);
    // Clients never see a workout without a named exercise, but a draft of one stays here.
    const workout = exercises.some(item => text(item.name).trim()) ? shown.shift()
      : grouped ? { id: text(source.id) || crypto.randomUUID(), name: text(source.name), focus: text(source.focus) } : undefined;
    return workout ? [{
      ...source, id: workout.id, name: workout.name, focus: workout.focus,
      exercises: exercises.map(({ prescribedSets, ...item }) => ({
        ...item, name: text(item.name), sets: text(prescribedSets ?? item.sets), reps: text(item.reps),
        rest: text(item.rest), swap: text(item.swap), notes: text(item.notes),
      })),
    }] : [];
  });
}

export function draftMealsFrom(nutrition: unknown): DraftMeal[] {
  const plan = rows(nutrition);
  return mealsFrom(nutrition).map(meal => {
    // These are rebuilt below as a list of foods.
    const { amount, other, ingredients, ...source } = plan[Number(meal.key.slice(5)) - 1];
    void [amount, other, ingredients];
    return {
      ...source, meal: meal.name, food: meal.food, time: meal.time, steps: text(source.steps),
      ingredients: meal.foods.map(food => {
        const grams = food.amount.match(/^([\d,]+(?:\.\d+)?)\s*g$/i)?.[1].replaceAll(",", "");
        return { name: food.name, grams: grams ?? "", ...(!grams && food.amount ? { amount: food.amount } : {}) };
      }),
    };
  });
}

/** What still has to be fixed before the client can see this plan. */
export function planProblems(workouts: DraftWorkout[], meals: DraftMeal[]) {
  const problems: string[] = [];
  if (!workouts.length) problems.push("Add a workout.");
  workouts.forEach((workout, index) => {
    const label = workout.name.trim() || `Workout ${index + 1}`;
    if (!workout.name.trim()) problems.push(`${label}: add a name.`);
    if (!workout.exercises.length) problems.push(`${label}: add an exercise.`);
    workout.exercises.forEach((exercise, position) => {
      const name = `${label}, ${exercise.name.trim() || `exercise ${position + 1}`}`;
      if (!exercise.name.trim()) problems.push(`${name}: add a name.`);
      if (!/^\d+$/.test(exercise.sets.trim()) || Number(exercise.sets) < 1 || Number(exercise.sets) > 20) problems.push(`${name}: sets must be a whole number from 1 to 20.`);
      if (!exercise.reps.trim()) problems.push(`${name}: add the reps.`);
      if (exercise.rest.trim() && !restSeconds(exercise.rest)) problems.push(`${name}: write the rest like “90 s” or “2 min”.`);
    });
  });
  if (!meals.length) problems.push("Add a meal.");
  meals.forEach((meal, position) => {
    // Clients can record only these four, once each a day.
    const kind = (text(meal.mealType) || meal.meal).toUpperCase();
    if (!mealNames.some(name => name.toUpperCase() === kind)) problems.push(`${meal.meal}: choose Breakfast, Lunch, Dinner or Snack.`);
    if (meals.findIndex(item => (text(item.mealType) || item.meal).toUpperCase() === kind) < position) problems.push(`${meal.meal}: this meal is in the plan twice.`);
    if (!meal.food.trim()) problems.push(`${meal.meal}: name the dish.`);
    if (!meal.ingredients.length) problems.push(`${meal.meal}: add a food.`);
    meal.ingredients.forEach((food, index) => {
      const name = `${meal.meal}, ${food.name.trim() || `food ${index + 1}`}`;
      if (!food.name.trim()) problems.push(`${name}: add a name.`);
      const grams = food.grams.trim();
      if (grams ? !/^\d+(\.\d+)?$/.test(grams) || Number(grams) <= 0 || Number(grams) > 5000 : !food.amount) {
        problems.push(`${name}: add the weight in grams, up to 5000.`);
      }
    });
  });
  return problems;
}
