"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MealStatus, MealType } from "@/generated/prisma/enums";
import { recordMeal } from "../data/mealApi";
import PortalIcon from "./PortalIcon";
import { mealStates } from "./plan-data";

type PlannedMeal = { date: string; name: string; type: MealType };

function useMealRecord({ date, name, type }: PlannedMeal, back?: string) {
  const router = useRouter();
  const [pending, setPending] = useState<MealStatus | null>(null);
  const [failed, setFailed] = useState(false);

  async function save(next: MealStatus) {
    setPending(next);
    setFailed(false);
    try {
      await recordMeal({ date, mealType: type, mealName: name, status: next });
      if (back && next !== "NOT_RECORDED") router.push(back);
      router.refresh();
    } catch {
      setFailed(true);
    }
    setPending(null);
  }
  return { pending, failed, save };
}

/** Records one planned meal as eaten, changed or skipped, or takes that back. With no way back it sits inside the day's list. */
export default function MealActions({ status, changeHref, back, ...meal }: PlannedMeal & {
  status?: MealStatus; changeHref: string; back?: string;
}) {
  const { pending, failed, save } = useMealRecord(meal, back);
  const button = (next: MealStatus, label: string, className?: string) => <button type="button" className={className}
    disabled={pending !== null} aria-busy={pending === next} onClick={() => void save(next)}>{pending === next ? "Saving…" : label}</button>;

  return <div className={back ? "ac-bar" : "ac-now-actions"}>
    {failed && <p role="alert">That couldn’t be saved. Check your connection and try again.</p>}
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
  const { pending, failed, save } = useMealRecord(meal);
  return <>
    {failed && <small role="alert">Not saved. Try again.</small>}
    <button type="button" className="ac-tick" aria-label={`${meal.name} eaten`} aria-pressed={eaten} disabled={pending !== null} aria-busy={pending !== null}
      onClick={() => void save(eaten ? "NOT_RECORDED" : "PLANNED")}><span><PortalIcon name="check" /></span></button>
  </>;
}
