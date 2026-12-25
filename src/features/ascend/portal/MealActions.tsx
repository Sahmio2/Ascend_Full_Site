"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MealStatus } from "@/generated/prisma/enums";
import { failure, send } from "./api";
import PortalIcon from "./PortalIcon";
import { mealStates, slug } from "./view";

type PlannedMeal = { day: string; meal: string };
const notSaved = "That didn’t save. Check your connection and try again.";

function useMealRecord({ day, meal }: PlannedMeal, back?: string) {
  const router = useRouter();
  const [pending, setPending] = useState<MealStatus | null>(null);
  const [error, setError] = useState("");

  async function save(status: MealStatus) {
    setPending(status);
    setError("");
    try {
      await send("meals", "POST", { day, meal: slug(meal), status });
      if (back && status !== "NOT_RECORDED") router.push(back);
      router.refresh();
    } catch (error) {
      setError(failure(error, notSaved));
    }
    setPending(null);
  }
  return { pending, error, save };
}

/** Records one planned meal as eaten, changed or skipped, or takes that back. With no way back it sits inside the day's list. */
export default function MealActions({ status, changeHref, back, ...meal }: PlannedMeal & {
  status?: MealStatus; changeHref: string; back?: string;
}) {
  const { pending, error, save } = useMealRecord(meal, back);
  const button = (next: MealStatus, label: string, className?: string) => <button type="button" className={className}
    disabled={pending !== null} aria-busy={pending === next} onClick={() => void save(next)}>{pending === next ? "Saving…" : label}</button>;

  return <div className={back ? "ac-bar" : "ac-now-actions"}>
    {error && <p role="alert">{error}</p>}
    {status && status !== "NOT_RECORDED" ? <div className="ac-bar-done">
      <strong><PortalIcon name="check" /> {mealStates[status]}</strong>
      <span>{status === "CHANGED" && <Link href={changeHref} prefetch={false}>Edit</Link>}{button("NOT_RECORDED", "Undo")}</span>
    </div> : <>
      {button("PLANNED", "Eaten", "ac-primary")}
      <div className="ac-bar-pair"><Link href={changeHref} prefetch={false}>Changed</Link>{button("SKIPPED", "Skipped")}</div>
    </>}
  </div>;
}

/** One tap marks a meal eaten as planned. Another takes it back. */
export function MealTick({ eaten, ...meal }: PlannedMeal & { eaten: boolean }) {
  const { pending, error, save } = useMealRecord(meal);
  return <>
    {error && <small role="alert">Not saved. Try again.</small>}
    <button type="button" className="ac-tick" aria-label={`${meal.meal} eaten`} aria-pressed={eaten} disabled={pending !== null} aria-busy={pending !== null}
      onClick={() => void save(eaten ? "NOT_RECORDED" : "PLANNED")}><span><PortalIcon name="check" /></span></button>
  </>;
}

export function RemoveFood({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [state, setState] = useState<"ready" | "saving" | "failed">("ready");
  async function remove() {
    setState("saving");
    try {
      await send("foods", "DELETE", { id });
      router.refresh();
    } catch {
      setState("failed");
    }
  }
  return <>
    {state === "failed" && <small role="alert">Not removed. Try again.</small>}
    <button type="button" aria-label={`Remove ${name}`} disabled={state === "saving"} onClick={() => void remove()}><PortalIcon name="close" /></button>
  </>;
}
