"use client";

import type { ReactNode } from "react";
import {
  mealNames, newExercise, newFood, newMeal, newWorkout,
  type DraftExercise, type DraftFood, type DraftMeal, type DraftWorkout,
} from "./planDraft";

const swapAt = <T,>(list: T[], index: number, item: T) => list.map((entry, i) => i === index ? item : entry);
const without = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index);
function moved<T>(list: T[], from: number, to: number) {
  const next = without(list, from);
  next.splice(to, 0, list[from]);
  return next;
}

function Field({ label, value, onChange, wide, ...input }: {
  label: string; value: string; onChange: (value: string) => void; wide?: boolean;
  placeholder?: string; maxLength?: number; inputMode?: "numeric" | "decimal"; type?: string; "aria-label"?: string;
}) {
  return <label className={wide ? "plan-field wide" : "plan-field"}>{label}
    <input className="field-input" value={value} onChange={event => onChange(event.target.value)} {...input} /></label>;
}

/** Move and remove buttons. The name tells screen readers which item they act on. */
function Order({ name, index, count, onMove, onRemove }: {
  name: string; index: number; count: number; onMove?: (to: number) => void; onRemove: () => void;
}) {
  return <span className="plan-order">
    {onMove && count > 1 && <>
      <button type="button" className="btn small" disabled={index === 0} aria-label={`Move ${name} up`} onClick={() => onMove(index - 1)}>↑</button>
      <button type="button" className="btn small" disabled={index === count - 1} aria-label={`Move ${name} down`} onClick={() => onMove(index + 1)}>↓</button>
    </>}
    <button type="button" className="btn small" disabled={count === 1} aria-label={`Remove ${name}`} onClick={onRemove}>Remove</button>
  </span>;
}

const Block = ({ title, order, children }: { title: string; order: ReactNode; children: ReactNode }) =>
  <fieldset className="plan-block"><legend>{title}</legend>{order}{children}</fieldset>;

export function TrainingEditor({ workouts, editing, onChange }: {
  workouts: DraftWorkout[]; editing: boolean; onChange: (workouts: DraftWorkout[]) => void;
}) {
  if (!editing) return <>{workouts.map(workout => <section key={workout.id} className="plan-read">
    <h3>{workout.name}{workout.focus && <small>{workout.focus}</small>}</h3>
    <ul>{workout.exercises.map((item, index) => <li key={index}>
      <strong>{item.name || "Unnamed exercise"}</strong>
      <span>{item.sets || "?"} sets × {item.reps || "?"} reps{item.rest && `, ${item.rest} rest`}</span>
      {item.swap && <small>Approved swap: {item.swap}</small>}
      {item.notes && <small>{item.notes}</small>}
    </li>)}</ul>
  </section>)}</>;

  return <>
    {workouts.map((workout, index) => {
      const name = workout.name || `workout ${index + 1}`;
      const update = (values: Partial<DraftWorkout>) => onChange(swapAt(workouts, index, { ...workout, ...values }));
      const { exercises } = workout;
      const updateExercise = (position: number, values: Partial<DraftExercise>) =>
        update({ exercises: swapAt(exercises, position, { ...exercises[position], ...values }) });
      return <section key={workout.id} className="plan-group" aria-label={name}>
        <div className="plan-group-head">
          <Field label="Workout name" value={workout.name} maxLength={100} onChange={value => update({ name: value })} />
          <Field label="Focus" value={workout.focus} maxLength={100} placeholder="Back and arms" onChange={value => update({ focus: value })} />
          <Order name={name} index={index} count={workouts.length} onMove={to => onChange(moved(workouts, index, to))} onRemove={() => onChange(without(workouts, index))} />
        </div>
        {exercises.map((item, position) => <Block key={position} title={`Exercise ${position + 1}`}
          order={<Order name={item.name || `exercise ${position + 1}`} index={position} count={exercises.length}
            onMove={to => update({ exercises: moved(exercises, position, to) })} onRemove={() => update({ exercises: without(exercises, position) })} />}>
          {/* A renamed exercise is a different one, so it does not keep the old one's id and history. */}
          <Field wide label="Exercise" value={item.name} maxLength={128} onChange={value => updateExercise(position, { name: value, id: undefined })} />
          <Field label="Sets" value={item.sets} maxLength={2} inputMode="numeric" onChange={value => updateExercise(position, { sets: value })} />
          <Field label="Reps" value={item.reps} maxLength={40} placeholder="8–12" onChange={value => updateExercise(position, { reps: value })} />
          <Field label="Rest" value={item.rest} maxLength={20} placeholder="90 s" onChange={value => updateExercise(position, { rest: value })} />
          <Field wide label="Approved swaps, separated by commas" value={item.swap} maxLength={300} onChange={value => updateExercise(position, { swap: value })} />
          <Field wide label="Coaching note for the client" value={item.notes} maxLength={500} onChange={value => updateExercise(position, { notes: value })} />
        </Block>)}
        <button type="button" className="btn small" onClick={() => update({ exercises: [...exercises, newExercise()] })}>+ Add exercise</button>
      </section>;
    })}
    <button type="button" className="btn" onClick={() => onChange([...workouts, newWorkout(workouts.length)])}>+ Add workout</button>
  </>;
}

const weight = (food: DraftFood) => food.grams ? `${food.grams} g` : food.amount || "no weight";

export function NutritionEditor({ meals, editing, onChange }: {
  meals: DraftMeal[]; editing: boolean; onChange: (meals: DraftMeal[]) => void;
}) {
  if (!editing) return <>{meals.map((meal, index) => <section key={index} className="plan-read">
    <h3>{meal.food || "Unnamed dish"}<small>{[meal.meal, meal.time].filter(Boolean).join(", ")}</small></h3>
    <ul>{meal.ingredients.map((food, position) => <li key={position}><strong>{food.name || "Unnamed food"}</strong><span>{weight(food)}</span></li>)}</ul>
    {meal.steps.trim() && <details><summary>How to prepare it</summary><p>{meal.steps}</p></details>}
  </section>)}</>;

  // The client records one of each meal a day, so a plan has each name once.
  const unused = mealNames.filter(name => !meals.some(meal => meal.meal === name));
  return <>
    {meals.map((meal, index) => {
      const update = (values: Partial<DraftMeal>) => onChange(swapAt(meals, index, { ...meal, ...values }));
      const { ingredients } = meal;
      const updateFood = (position: number, values: Partial<DraftFood>) =>
        update({ ingredients: swapAt(ingredients, position, { ...ingredients[position], ...values }) });
      return <section key={index} className="plan-group" aria-label={meal.meal}>
        <div className="plan-group-head">
          <label className="plan-field">Meal
            <select className="field-input" value={meal.meal} onChange={event => update({ meal: event.target.value, mealType: undefined, name: undefined })}>
              {[...new Set([meal.meal, ...unused])].map(name => <option key={name}>{name}</option>)}
            </select></label>
          <Field label="Time" type="time" value={meal.time} onChange={value => update({ time: value })} />
          <Order name={meal.meal} index={index} count={meals.length} onRemove={() => onChange(without(meals, index))} />
        </div>
        <Field wide label="Dish" value={meal.food} maxLength={120} placeholder="Rice and beans with chicken stew" onChange={value => update({ food: value })} />
        {ingredients.map((food, position) => <div key={position} className="plan-food">
          <Field label={position ? "" : "Food and how it is weighed"} aria-label={`${meal.meal} food ${position + 1}`} value={food.name} maxLength={100} placeholder="White rice, cooked" onChange={value => updateFood(position, { name: value })} />
          <Field label={position ? "" : "Grams"} aria-label={`${meal.meal} food ${position + 1}, grams`} value={food.grams} maxLength={6} inputMode="decimal" placeholder={food.amount} onChange={value => updateFood(position, { grams: value })} />
          <Order name={food.name || `food ${position + 1}`} index={position} count={ingredients.length} onRemove={() => update({ ingredients: without(ingredients, position) })} />
        </div>)}
        <button type="button" className="btn small" onClick={() => update({ ingredients: [...ingredients, newFood()] })}>+ Add food</button>
        <label className="plan-field wide">How to prepare it
          <textarea className="text-field" aria-label={`${meal.meal}: how to prepare it`} maxLength={3000} value={meal.steps}
            placeholder="Write one step on each line. The client sees them numbered, below the foods." onChange={event => update({ steps: event.target.value })} /></label>
      </section>;
    })}
    {unused.length > 0 && <div className="pillbox">{unused.map(name =>
      <button key={name} type="button" className="btn" onClick={() => onChange([...meals, newMeal(name)])}>+ Add {name.toLowerCase()}</button>)}</div>}
  </>;
}
