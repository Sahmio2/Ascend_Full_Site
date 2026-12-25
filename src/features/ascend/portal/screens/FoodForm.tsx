"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { MealType } from "@/generated/prisma/enums";
import { addFoods, recordMeal } from "../data/mealApi";
import PortalIcon from "./PortalIcon";

type Row = { requestId: string; name: string; state: string; grams: string };
const emptyRow = (): Row => ({ requestId: crypto.randomUUID(), name: "", state: "", grams: "" });

/** Foods the client really ate: in place of a planned meal, or on top of the plan. */
export default function FoodForm({ date, meal, known, back }: {
  date: string; meal?: { type: MealType; name: string }; known: string[]; back: string;
}) {
  const router = useRouter();
  // The first row gets its id when something is typed, so server and browser agree.
  const [rows, setRows] = useState<Row[]>([{ requestId: "", name: "", state: "", grams: "" }]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  // An edited row is a new request; pressing Save again on the same row is not.
  const change = (index: number, values: Partial<Row>) => {
    setError("");
    setRows(current => current.map((row, i) => i === index ? { ...row, ...values, requestId: crypto.randomUUID() } : row));
  };
  const step = (index: number, by: number) => change(index, { grams: String(Math.max(10, (Number(rows[index].grams) || 0) + by)) });

  async function save(event: FormEvent) {
    event.preventDefault();
    const foods = rows.map(row => ({ requestId: row.requestId, name: row.name.trim(), state: row.state.trim() || undefined, grams: Number(row.grams.replace(",", ".")) }));
    if (foods.some(food => !food.name || !(food.grams > 0 && food.grams <= 5000))) {
      setError("Give each food a name and a weight up to 5,000 g.");
      return;
    }
    setPending(true);
    setError("");
    try {
      await (meal
        ? recordMeal({ date, mealType: meal.type, mealName: meal.name, status: "CHANGED", customFoods: foods.map(({ name, grams, state }) => ({ name, grams, state })) })
        : addFoods(date, foods));
      router.push(back);
      router.refresh();
    } catch {
      setError("That couldn’t be saved. Check your connection and try again.");
      setPending(false);
    }
  }

  return <form className="ac-foods" onSubmit={save} noValidate>
    <datalist id="ac-known-foods">{known.map(name => <option key={name} value={name} />)}</datalist>
    {rows.map((row, index) => <fieldset key={index} className="ac-card ac-panel">
      <legend className="ac-sr">Food {index + 1}</legend>
      <label>Food<input list="ac-known-foods" maxLength={100} value={row.name} onChange={event => change(index, { name: event.target.value })} /></label>
      <label>How it was prepared<input maxLength={60} placeholder="Cooked, raw, fried" value={row.state} onChange={event => change(index, { state: event.target.value })} /></label>
      <div className="ac-grams">
        <button type="button" aria-label="10 grams less" onClick={() => step(index, -10)}><PortalIcon name="minus" /></button>
        <label>Grams<input inputMode="decimal" maxLength={6} value={row.grams} onChange={event => change(index, { grams: event.target.value })} /></label>
        <button type="button" aria-label="10 grams more" onClick={() => step(index, 10)}><PortalIcon name="plus" /></button>
      </div>
      {rows.length > 1 && <button type="button" className="ac-text-button" onClick={() => setRows(current => current.filter((_, i) => i !== index))}>Remove this food</button>}
    </fieldset>)}
    {rows.length < 20 && <button type="button" className="ac-text-button" onClick={() => setRows(current => [...current, emptyRow()])}>+ Another food</button>}
    <div className="ac-bar">
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="ac-primary" disabled={pending} aria-busy={pending}>{pending ? "Saving…" : "Save"}</button>
    </div>
  </form>;
}
