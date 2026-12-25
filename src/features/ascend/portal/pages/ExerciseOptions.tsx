"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Report, WorkoutData } from "../data/workoutApi";
import { restSeconds, type ExerciseChoice } from "../data/workoutProgramme";
import PortalIcon from "../screens/PortalIcon";
import { clock, type Slot } from "./WorkoutLogger";

export type Panel = "menu" | "swap" | "rest" | "how" | "note" | "pain";

const REST_CHOICES = [30, 60, 90, 120, 150, 180];

function restWords(seconds: number) {
  const parts = [Math.floor(seconds / 60) && `${Math.floor(seconds / 60)} min`, seconds % 60 && `${seconds % 60} sec`];
  return parts.filter(Boolean).join(" ") || "No timer";
}

const options = (slot: Slot) => [
  { panel: "swap", icon: "swap", label: "Swap exercise", detail: "Coach-approved choices", short: "" },
  { panel: "rest", icon: "clock", label: "Rest time", detail: restWords(slot.restFor), short: slot.restFor ? clock(slot.restFor) : "" },
  { panel: "how", icon: "play", label: "How to do it", detail: "Form cues", short: "" },
  { panel: "note", icon: "note", label: "Add a note", detail: "Sahmi sees this", short: "" },
  ...(slot.held ? [] : [{ panel: "pain", icon: "alert", label: "Report pain", detail: "Stops this exercise", short: "" } as const]),
] as const;

/** The small menu beside an exercise in All sets. */
export function ExerciseMenu({ slot, onPick, onClose }: { slot: Slot; onPick: (panel: Panel) => void; onClose: () => void }) {
  const menu = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const element = menu.current;
    const opener = element?.parentElement?.querySelector<HTMLElement>("[aria-haspopup]");
    element?.querySelector("button")?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: "nearest" });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !element?.contains(event.target) && !opener?.contains(event.target)) close.current();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  return <div className="wk-menu" role="menu" aria-label={`Options for ${slot.current.name}`} ref={menu} onKeyDown={event => {
    const items = [...event.currentTarget.querySelectorAll("button")];
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      items[(items.indexOf(document.activeElement as HTMLButtonElement) + step + items.length) % items.length].focus();
    } else if (event.key === "Escape" || event.key === "Tab") {
      event.currentTarget.parentElement?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
      onClose();
    }
  }}>
    {options(slot).map(item => <button key={item.panel} role="menuitem" data-danger={item.panel === "pain"} onClick={() => onPick(item.panel)}>
      <PortalIcon name={item.icon} /><span>{item.label}</span>{item.short && <small>{item.short}</small>}
    </button>)}
  </div>;
}

export function ExerciseSheet({ slot, panel, data, notes, onPanel, onClose, onSwap, onRest, onReport }: {
  slot: Slot;
  panel: Panel;
  data: WorkoutData;
  notes: Report[];
  onPanel: (panel: Panel) => void;
  onClose: () => void;
  onSwap: (choice: ExerciseChoice) => void;
  onRest: (seconds: number) => void;
  onReport: (kind: "note" | "pain", body: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element?.open) element?.showModal();
  }, []);

  const name = slot.current.name;
  return <dialog className="wk-sheet" ref={dialog} aria-labelledby="wk-sheet-title" onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="wk-sheet-body">
      {panel === "menu" && <>
        <h2 id="wk-sheet-title">{name}</h2>
        <ul className="wk-options">{options(slot).map(item => <li key={item.panel}>
          <button data-danger={item.panel === "pain"} onClick={() => onPanel(item.panel)}>
            <span className="wk-option-icon"><PortalIcon name={item.icon} /></span>
            <span><strong>{item.label}</strong><small>{item.detail}</small></span>
            <PortalIcon name="chevron" />
          </button>
        </li>)}</ul>
        <button className="wk-close" onClick={onClose}>Close</button>
      </>}
      {panel === "swap" && <SwapPanel slot={slot} data={data} onSwap={onSwap} onClose={onClose} />}
      {panel === "rest" && <RestPanel slot={slot} onRest={onRest} onClose={onClose} />}
      {panel === "how" && <>
        <h2 id="wk-sheet-title">{name}</h2>
        <p>{slot.current.notes || "Sahmi hasn’t added form cues for this exercise yet. Ask before you add weight if you’re not sure of the movement."}</p>
        <p className="wk-hint">Stop if you feel pain or lose control of the movement.</p>
        <button className="wk-close" onClick={onClose}>Close</button>
      </>}
      {(panel === "note" || panel === "pain") && <ReportPanel name={name} kind={panel} notes={notes} onReport={onReport} onClose={onClose} />}
    </div>
  </dialog>;
}

function SwapPanel({ slot, data, onSwap, onClose }: {
  slot: Slot; data: WorkoutData; onSwap: (choice: ExerciseChoice) => void; onClose: () => void;
}) {
  const choices = slot.choices.filter(choice => choice.id !== slot.current.id);
  const blocked = slot.held
    ? "This exercise is on hold until Sahmi reviews your pain report."
    : slot.done === slot.rows.length ? "All sets are logged, so there is nothing left to swap."
      : choices.length ? "" : "Sahmi hasn’t approved a swap for this exercise yet.";
  return <>
    <h2 id="wk-sheet-title">Swap {slot.current.name}</h2>
    <p>{blocked || (slot.done
      ? `Coach-approved choices. Your ${slot.done} logged ${slot.done === 1 ? "set stays" : "sets stay"}.`
      : "Coach-approved choices, for this workout only.")}</p>
    {!blocked && <ul className="wk-options">{choices.map(choice => {
      const last = data.previousPerformance[choice.id]?.rows[0];
      const held = data.heldExercises.some(item => item.exerciseId === choice.id);
      return <li key={choice.id}><button disabled={held} onClick={() => onSwap(choice)}>
        <span className="wk-option-icon"><PortalIcon name="swap" /></span>
        <span><strong>{choice.name}</strong>{choice.id === slot.id ? <small>In your plan</small> : choice.notes && <small>{choice.notes}</small>}</span>
        <span>{held ? "On hold" : last && `Last ${last[0]} kg`}</span>
      </button></li>;
    })}</ul>}
    <button className="wk-close" onClick={onClose}>Keep {slot.current.name}</button>
  </>;
}

function RestPanel({ slot, onRest, onClose }: { slot: Slot; onRest: (seconds: number) => void; onClose: () => void }) {
  const planned = restSeconds(slot.rest);
  const choices = [...new Set([...REST_CHOICES, planned, slot.restFor])].filter(Boolean).sort((a, b) => a - b);
  return <>
    <h2 id="wk-sheet-title">Rest time</h2>
    <p>{planned ? `Your plan says ${restWords(planned)}. ` : ""}A change here is for this workout only.</p>
    <div className="wk-chips" role="group" aria-label="Rest time">
      {choices.map(seconds => <button key={seconds} aria-pressed={seconds === slot.restFor} aria-label={restWords(seconds)} onClick={() => onRest(seconds)}>{clock(seconds)}</button>)}
    </div>
    <button className="wk-close" onClick={onClose}>Close</button>
  </>;
}

function ReportPanel({ name, kind, notes, onReport, onClose }: {
  name: string; kind: "note" | "pain"; notes: Report[];
  onReport: (kind: "note" | "pain", body: string) => Promise<void>; onClose: () => void;
}) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const pain = kind === "pain";

  async function send(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setFailed(false);
    try { await onReport(kind, body); }
    catch {
      setFailed(true);
      setSending(false);
    }
  }

  return <form onSubmit={send}>
    <h2 id="wk-sheet-title">{pain ? `Stop ${name}?` : "Add a note"}</h2>
    <p>{pain
      ? "Stop this exercise now. It stays on hold until Sahmi reviews it. You can carry on with exercises that don’t hurt."
      : `Sahmi sees this with your ${name} sets.`}</p>
    {!pain && notes.length > 0 && <ul className="wk-notes">{notes.map(item => <li key={item.id}>{item.body}</li>)}</ul>}
    <label className="wk-field">{pain ? "Where does it hurt, and when? (optional)" : "Your note"}
      <textarea rows={3} maxLength={1000} required={!pain} value={body} onChange={event => setBody(event.target.value)} />
    </label>
    {pain && <p className="wk-hint">If the pain is severe, sudden or doesn’t settle, get medical help.</p>}
    {failed && <p className="wk-alert" role="alert">{pain
      ? "Your report wasn’t sent. Stop the exercise anyway, then try again."
      : "Your note wasn’t saved. Try again."}</p>}
    <button className={pain ? "wk-primary wk-primary-danger" : "wk-primary"} disabled={sending}>
      {sending ? "Sending…" : pain ? "Stop this exercise" : "Save note"}
    </button>
    <button type="button" className="wk-link" disabled={sending} onClick={onClose}>Cancel</button>
  </form>;
}
