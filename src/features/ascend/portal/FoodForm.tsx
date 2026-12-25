"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { failure, send } from "./api";
import PortalIcon from "./PortalIcon";
import { slug } from "./view";

type Food = { name: string; state: string; grams: string };
/** A listed food already has a name, so only its weight can change. */
type Row = Food & { requestId: string; listed?: boolean };
const blank: Row = { requestId: "", name: "", state: "", grams: "" };
const text = (row: Food) => [row.name.trim(), row.state.trim(), row.grams].join("|");
const isEmpty = (row: Row) => !row.name.trim() && !row.state.trim() && !row.grams.trim();

/** Foods the client really ate: in place of a planned meal, or on top of the plan. */
export default function FoodForm({ day, meal, start, known, recent, back }: {
  day: string; meal?: { name: string; changed: boolean }; start: Food[]; known: string[];
  recent: { name: string; state: string; grams: number }[]; back: string;
}) {
  const router = useRouter();
  // A blank row gets its id when something is typed, so server and browser agree.
  const [rows, setRows] = useState<Row[]>(start.length ? start.map(food => ({ ...food, requestId: "", listed: true })) : [blank]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  // An edited row is a new request; pressing Save again on the same row is not.
  const change = (index: number, values: Partial<Row>) => {
    setError("");
    setRows(current => current.map((row, i) => i === index ? { ...row, ...values, requestId: crypto.randomUUID() } : row));
  };
  const remove = (index: number) => {
    setError("");
    setRows(current => current.filter((_, i) => i !== index));
  };
  const step = (index: number, by: number) => change(index, { grams: String(Math.max(10, (Number(rows[index].grams) || 0) + by)) });

  function addRecent(food: typeof recent[number]) {
    setError("");
    const row: Row = { ...food, grams: String(food.grams), requestId: crypto.randomUUID(), listed: true };
    setRows(current => [...current.filter(item => !isEmpty(item)), row]);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const foods = rows.filter(row => !isEmpty(row))
      .map(row => ({ requestId: row.requestId, name: row.name.trim(), state: row.state.trim(), grams: Number(row.grams.replace(",", ".")) }));
    if (!foods.length) return setError(meal ? "Add what you ate, or go back and choose Skipped." : "Add at least one food.");
    if (foods.some(food => !food.name || !(food.grams > 0 && food.grams <= 5000))) return setError("Give each food a name and a weight up to 5,000 g.");
    if (meal && !meal.changed && rows.map(text).join("\n") === start.map(text).join("\n")) {
      return setError("This is still the planned meal. Change what was different, or go back and choose Eaten.");
    }
    setPending(true);
    setError("");
    try {
      await (meal
        ? send("meals", "POST", { day, meal: slug(meal.name), status: "CHANGED", foods: foods.map(({ name, grams, state }) => ({ name, grams, state })) })
        : send("foods", "POST", { day, foods }));
      router.push(back);
      router.refresh();
    } catch (error) {
      setError(failure(error, "That didn’t save. Check your connection and try again."));
      setPending(false);
    }
  }

  return <form className="ac-foodform" onSubmit={save} noValidate>
    <datalist id="ac-known-foods">{known.map(name => <option key={name} value={name} />)}</datalist>
    {recent.length > 0 && <div className="ac-recent" role="group" aria-label="Recent foods">
      {recent.map(food => <button key={food.name} type="button" disabled={rows.length >= 20} onClick={() => addRecent(food)}>
        <PortalIcon name="plus" /> {food.name} <small>{food.grams} g</small></button>)}
    </div>}
    {rows.some(row => row.listed) && <ul className="ac-card ac-listed">{rows.map((row, index) => row.listed && <li key={index}>
      <strong>{row.name}{row.state && `, ${row.state}`}</strong>
      <span><input aria-label={`${row.name}, grams`} inputMode="decimal" maxLength={6} value={row.grams} onChange={event => change(index, { grams: event.target.value })} /> g</span>
      <button type="button" aria-label={`Remove ${row.name}`} onClick={() => remove(index)}><PortalIcon name="close" /></button>
    </li>)}</ul>}
    {rows.map((row, index) => !row.listed && <fieldset key={index} className="ac-card ac-panel">
      <legend className="ac-sr">Food {index + 1}</legend>
      <label>Food<input list="ac-known-foods" maxLength={100} value={row.name} onChange={event => change(index, { name: event.target.value })} /></label>
      <label>How it was prepared<input maxLength={60} placeholder="Cooked, raw, fried" value={row.state} onChange={event => change(index, { state: event.target.value })} /></label>
      <div className="ac-grams">
        <button type="button" aria-label="10 grams less" onClick={() => step(index, -10)}><PortalIcon name="minus" /></button>
        <label>Grams<input inputMode="decimal" maxLength={6} value={row.grams} onChange={event => change(index, { grams: event.target.value })} /></label>
        <button type="button" aria-label="10 grams more" onClick={() => step(index, 10)}><PortalIcon name="plus" /></button>
      </div>
      {rows.length > 1 && <button type="button" className="ac-text-button" onClick={() => remove(index)}>Remove this food</button>}
    </fieldset>)}
    {rows.length < 20 && <button type="button" className="ac-text-button" onClick={() => setRows(current => [...current, blank])}>+ {meal ? "Add a food" : "Another food"}</button>}
    <div className="ac-bar">
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="ac-primary" disabled={pending} aria-busy={pending}>{pending ? "Saving…" : "Save"}</button>
    </div>
  </form>;
}
