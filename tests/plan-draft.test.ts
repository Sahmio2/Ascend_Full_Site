import test from 'node:test';
import assert from 'node:assert/strict';
import { draftMealsFrom, newMeal, newWorkout, planProblems, workoutsFrom } from '../src/features/ascend/coach/planDraft';
import { readWorkoutProgramme } from '../src/features/ascend/portal/data/workoutProgramme';
import { mealsFrom } from '../src/features/ascend/portal/screens/plan-data';

const row = { name: 'Barbell Row', sets: '3', reps: '8–10', rest: '120 s', swap: 'Cable Row', notes: 'Keep your back flat.' };
const saved = <T>(value: T): T => JSON.parse(JSON.stringify(value));

test('Opening and saving a plan leaves the client’s workouts and ids unchanged', () => {
  const plans = [
    [row, { ...row }, { ...row, name: 'Squat', prescribedSets: 4 }],
    [{ id: 'pull', name: 'Pull', focus: 'Back', exercises: [row] }, { name: 'Empty', exercises: [] }, { exercises: [{ ...row, id: 'own-id' }] }],
  ];
  for (const plan of plans) assert.deepEqual(readWorkoutProgramme(saved(workoutsFrom(plan))), readWorkoutProgramme(plan));
  assert.deepEqual([workoutsFrom([]), workoutsFrom(null)], [[], []]);
});

test('An unfinished workout stays in the draft', () => {
  const draft = [...workoutsFrom([row]), { ...newWorkout(1), name: 'Legs' }];
  assert.deepEqual(workoutsFrom(saved(draft)), draft);
});

test('Opening and saving a plan leaves the client’s meals unchanged', () => {
  const plan = [
    { meal: 'Dinner', food: 'Eba · prepared', amount: '180 g', other: 'Egusi soup · verified recipe 200 g', time: '19:00', steps: 'Boil water.' },
    { meal: 'Lunch', food: 'Rice and beans', time: '13:00', ingredients: [{ name: 'White rice, cooked', grams: '1,340' }, { name: 'Pepper', amount: '2 pieces' }] },
  ];
  const shown = (value: unknown) => mealsFrom(value).map(({ name, food, time, foods, steps, kind }) =>
    ({ name, food, time, steps, kind, foods: foods.map(item => ({ ...item, amount: item.amount.replace(',', '') })) }));
  const draft = draftMealsFrom(plan);
  assert.deepEqual(shown(saved(draft)), shown(plan));
  assert.deepEqual(draft[0].ingredients, [{ name: 'White rice, cooked', grams: '1340' }, { name: 'Pepper', grams: '', amount: '2 pieces' }]);
});

test('A plan lists what must be fixed before it is published', () => {
  const workouts = workoutsFrom([row]);
  const meals = draftMealsFrom([{ meal: 'Lunch', food: 'Rice', amount: '180 g' }]);
  assert.deepEqual(planProblems(workouts, meals), []);
  assert.deepEqual(planProblems([], []), ['Add a workout.', 'Add a meal.']);
  const bad = [{ ...workouts[0], exercises: [{ ...workouts[0].exercises[0], sets: '3-4', rest: 'a bit' }] }];
  assert.deepEqual(planProblems(bad, [...meals, ...meals, newMeal('Snack')]), [
    'Full Body A, Barbell Row: sets must be a whole number from 1 to 20.',
    'Full Body A, Barbell Row: write the rest like “90 s” or “2 min”.',
    'Lunch: this meal is in the plan twice.',
    'Snack: name the dish.', 'Snack, food 1: add a name.', 'Snack, food 1: add the weight in grams, up to 5000.',
  ]);
});
