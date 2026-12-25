import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ClientPlans } from "@/server/plans";
import type { Plan } from "./plan";

const RELOAD = "Reload the page to carry on.";
const ERRORS: Record<string, string> = {
  PLAN_CHANGED: `This plan was changed in another tab or on another device. ${RELOAD}`,
  CLIENT_ON_HOLD: `This client now has an open hold, so the plan can’t change. ${RELOAD}`,
  ASSESSMENT_NOT_SUBMITTED: `This client’s assessment is not submitted. ${RELOAD}`,
  ANSWERS_CHANGED: `This client’s answers just changed. ${RELOAD}`,
  UNAUTHENTICATED: "Your session has ended. Sign in again in another tab, then try again here.",
};
const PLAN_NOT_SENT = "The plan was not saved. Check your connection, then try again.";

export type SaveState = { status: "saved" | "saving" } | { status: "failed"; message: string; reload: boolean };

async function send(url: string, method: string, data: object): Promise<ClientPlans> {
  let response: Response, result: { error?: string; plans?: ClientPlans };
  try {
    response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    result = await response.json();
  } catch {
    throw new Error(PLAN_NOT_SENT);
  }
  if (!response.ok || !result.plans) throw new Error(ERRORS[result.error ?? ""] ?? PLAN_NOT_SENT);
  return result.plans;
}

/** Saves the draft shortly after each change, one request at a time, and publishes it. */
export function useDraft(clientId: string, initial: ClientPlans) {
  const router = useRouter();
  const [plans, setPlans] = useState(initial);
  const [plan, setPlan] = useState<Plan | null>(initial.draft?.plan ?? null);
  const [save, setSave] = useState<SaveState>({ status: "saved" });
  const latest = useRef(plan);
  const savedAt = useRef(initial.draft?.savedAt ?? null);
  const unsaved = useRef(false);
  const everSaved = useRef(false);
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef(0);
  const url = `/api/coach/clients/${clientId}/plan`;

  /** Resolves to whether everything typed so far is saved. */
  const flush = useCallback(() => {
    async function run() {
      while (unsaved.current && latest.current) {
        unsaved.current = false;
        setSave({ status: "saving" });
        try {
          const next = await send(url, "PUT", { savedAt: savedAt.current, plan: latest.current });
          savedAt.current = next.draft?.savedAt ?? null;
          everSaved.current = true;
          setPlans(next);
        } catch (error) {
          unsaved.current = true;
          const { message } = error as Error;
          setSave({ status: "failed", message, reload: message.endsWith(RELOAD) });
          return false;
        }
      }
      setSave({ status: "saved" });
      return true;
    }
    window.clearTimeout(timer.current);
    return running.current ??= run().finally(() => { running.current = null; });
  }, [url]);

  const change = useCallback((next: Plan, wait = 700) => {
    latest.current = next;
    unsaved.current = true;
    setPlan(next);
    setSave({ status: "saving" });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, wait);
  }, [flush]);

  async function publish() {
    if (!(await flush())) throw new Error("The last change was not saved, so the plan was not published.");
    const next = await send(`${url}/publish`, "POST", { savedAt: savedAt.current, checks: { exercises: true, meals: true, health: true } });
    savedAt.current = null;
    latest.current = null;
    setPlans(next);
    setPlan(null);
    router.refresh();
    return next;
  }

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved.current || running.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      // Leaving for another page in the app: save what is left, then drop the stored copy of this page,
      // so that the Back button shows the plan as it is now.
      void flush().then(() => { if (everSaved.current) router.refresh(); });
    };
  }, [flush, router]);

  return { plans, plan, latest, save, change, flush, publish };
}
