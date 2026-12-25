"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MealStatus, MealType } from "@/generated/prisma/enums";
import { recordMeal } from "../data/mealApi";
import PortalIcon from "./PortalIcon";
import { mealStates } from "./plan-data";

/** Records one planned meal as eaten, changed or skipped, or takes that back. */
export default function MealActions({ date, name, type, status, changeHref, back }: {
  date: string; name: string; type: MealType; status?: MealStatus; changeHref: string; back: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<MealStatus | null>(null);
  const [failed, setFailed] = useState(false);

  async function save(next: MealStatus) {
    setPending(next);
    setFailed(false);
    try {
      await recordMeal({ date, mealType: type, mealName: name, status: next });
      if (next !== "NOT_RECORDED") router.push(back);
      router.refresh();
    } catch {
      setFailed(true);
    }
    setPending(null);
  }

  const button = (next: MealStatus, label: string, className?: string) => <button type="button" className={className}
    disabled={pending !== null} aria-busy={pending === next} onClick={() => void save(next)}>{pending === next ? "Saving…" : label}</button>;

  return <div className="ac-bar">
    {failed && <p role="alert">That couldn’t be saved. Check your connection and try again.</p>}
    {status && status !== "NOT_RECORDED" ? <div className="ac-bar-done">
      <strong><PortalIcon name="check" /> {mealStates[status]}</strong>{button("NOT_RECORDED", "Undo")}
    </div> : <>
      {button("PLANNED", "Eaten", "ac-primary")}
      <div className="ac-bar-pair"><Link href={changeHref} prefetch={false}>Changed</Link>{button("SKIPPED", "Skipped")}</div>
    </>}
  </div>;
}
