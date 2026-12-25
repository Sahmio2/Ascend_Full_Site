import type { PlanExercise, PlanFood } from './plan';

/** Starting points only. Sahmi changes the numbers for each client, and can add anything that is not listed. */
const exercisesByMuscle: Record<string, string[]> = {
  Legs: ['Leg press', 'Goblet squat', 'Barbell back squat', 'Split squat', 'Walking lunge', 'Step-up', 'Romanian deadlift', 'Lying leg curl', 'Leg extension', 'Hip thrust', 'Glute bridge', 'Standing calf raise'],
  Chest: ['Dumbbell bench press', 'Incline dumbbell press', 'Machine chest press', 'Barbell bench press', 'Push-up', 'Push-up on a bench', 'Cable fly'],
  Back: ['Lat pulldown', 'Seated cable row', 'One-arm dumbbell row', 'Assisted pull-up', 'Band row', 'Back extension'],
  Shoulders: ['Dumbbell shoulder press', 'Machine shoulder press', 'Lateral raise', 'Rear delt fly', 'Face pull'],
  Arms: ['Dumbbell curl', 'Cable curl', 'Hammer curl', 'Cable triceps pushdown', 'Overhead triceps extension'],
  Core: ['Plank', 'Side plank', 'Dead bug', 'Cable crunch'],
};

const TIMED = ['Plank', 'Side plank'];

export const newExercise = (name: string, muscle = ''): PlanExercise =>
  ({ name, muscle, sets: '3', reps: TIMED.includes(name) ? '30 sec' : '10', rest: '90 sec', swap: '' });
export const newFood = (name: string, weighed = 'Cooked', grams = ''): PlanFood => ({ name, weighed, grams, swap: '' });

export const EXERCISES = Object.entries(exercisesByMuscle).flatMap(([muscle, names]) => names.map(name => newExercise(name, muscle)));

export const FOODS = ([
  ['Oats', 'Dry', '60'], ['Whole-wheat bread', 'As sold', '80'], ['Boiled eggs', 'Cooked', '100'], ['Akara', 'Cooked', '120'], ['Pap', 'Cooked', '300'],
  ['White rice', 'Cooked', '200'], ['Jollof rice', 'Cooked', '250'], ['Ofada rice', 'Cooked', '250'], ['Boiled yam', 'Cooked', '250'], ['Boiled plantain', 'Cooked', '200'],
  ['Sweet potato', 'Cooked', '250'], ['Spaghetti', 'Cooked', '220'], ['Eba', 'Cooked', '220'], ['Amala', 'Cooked', '220'], ['Beans', 'Cooked', '200'], ['Moi moi', 'Cooked', '200'],
  ['Grilled chicken', 'Cooked', '150'], ['Lean beef', 'Cooked', '130'], ['Turkey', 'Cooked', '150'], ['Titus fish', 'Cooked', '150'], ['Sardines', 'Drained', '90'],
  ['Tomato stew', 'Cooked', '120'], ['Egusi soup with beef', 'Cooked', '250'], ['Okra soup with fish', 'Cooked', '280'], ['Vegetable soup with fish', 'Cooked', '280'],
  ['Plain yoghurt', 'As sold', '170'], ['Milk', 'As sold', '250'], ['Groundnuts', 'As sold', '30'], ['Banana', 'Peeled', '120'], ['Pawpaw', 'Peeled', '200'], ['Orange', 'Peeled', '150'], ['Watermelon', 'Peeled', '250'],
] as const).map(([name, weighed, grams]) => newFood(name, weighed, grams));
