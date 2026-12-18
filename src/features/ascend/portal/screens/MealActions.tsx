"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { MealStatus, MealType } from "@/generated/prisma/enums";

const descriptions: Record<MealStatus, string> = {
  NOT_RECORDED: "Not recorded",
  PLANNED: "Ate as planned",
  CHANGED: "Changed",
  SKIPPED: "Didn’t eat",
};

export default function MealActions({ date, name, type, status }: {
  date: string; name: string; type: MealType; status: MealStatus;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState(false);

  async function save(next: MealStatus, customFoods?: { name: string; grams: number; state?: string }[]) {
    if (pending) return;
    setPending(true);
    setError(false);
    try {
      const response = await fetch("/api/client/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, mealType: type, mealName: name, status: next, customFoods }),
      });
      if (!response.ok) throw new Error("Save failed");
      setEditing(false);
      router.refresh();
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  function recordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void save("CHANGED", [{ name: String(values.get("food")).trim(), grams: Number(values.get("grams")),
      state: String(values.get("state")).trim() || undefined }]);
  }

  return (
    <div className="ac-meal-actions">
      <p aria-live="polite" className="ac-muted">{pending ? "Saving…" : descriptions[status]}</p>
      <div className="ac-meal-buttons">
        <button type="button" aria-busy={pending} disabled={pending} onClick={() => void save("PLANNED")}>Ate as planned</button>
        <button type="button" aria-busy={pending} disabled={pending} aria-expanded={editing} onClick={() => setEditing(value => !value)}>Changed</button>
        <button type="button" aria-busy={pending} disabled={pending} onClick={() => void save("SKIPPED")}>Didn’t eat</button>
        {status !== "NOT_RECORDED" && <button type="button" aria-busy={pending} disabled={pending} onClick={() => void save("NOT_RECORDED")}>Undo entry</button>}
      </div>
      {editing && <form onSubmit={recordChange} className="ac-meal-form">
        <label>Food eaten<input required name="food" maxLength={100} /></label>
        <label>Grams<input required name="grams" type="number" min="1" step="0.1" /></label>
        <label>Preparation<input name="state" placeholder="For example, cooked" maxLength={60} /></label>
        <button type="submit" aria-busy={pending} disabled={pending}>Save change</button>
      </form>}
      {error && <p role="alert">This meal update couldn’t be saved. Try again.</p>}
    </div>
  );
}
