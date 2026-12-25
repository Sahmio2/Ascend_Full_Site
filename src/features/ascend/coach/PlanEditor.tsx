"use client";

import { useEffect, useRef, useState } from "react";
import type { ToldFact } from "@/server/coach";
import type { ClientPlans } from "@/server/plans";
import {
  DAYS, LIMITS, MEALS, MUSCLES, WEIGHED, emptyPlan, moveItem, planProblems,
  type DragSource, type DropTarget, type Plan, type PlanExercise, type PlanFood,
} from "./plan";
import { EXERCISES, FOODS, newExercise, newFood } from "./planLibrary";
import { formatDate } from "./format";
import { useDraft } from "./useDraft";
import { useDrag } from "./useDrag";
import styles from "./Coach.module.css";

type Part = "training" | "meals";
type Item = PlanExercise | PlanFood;
type Spot = { list: number; index: number };

interface Props {
  client: { id: string; name: string; approved: boolean };
  part: Part;
  initial: ClientPlans;
  told: Record<Part, ToldFact[]>;
}

const listsOf = (plan: Plan, part: Part): Item[][] =>
  part === "training" ? plan.training.map(day => day.exercises) : plan.nutrition.map(meal => meal.foods);

function withLists(plan: Plan, part: Part, lists: Item[][]): Plan {
  return part === "training"
    ? { ...plan, training: plan.training.map((day, index) => ({ ...day, exercises: lists[index] as PlanExercise[] })) }
    : { ...plan, nutrition: plan.nutrition.map((meal, index) => ({ ...meal, foods: lists[index] as PlanFood[] })) };
}

/** Moving a whole day takes its name along. */
function swapDayNames(plan: Plan, a: number, b: number): Plan {
  const names = plan.training.map(day => day.focus);
  [names[a], names[b]] = [names[b], names[a]];
  return { ...plan, training: plan.training.map((day, index) => ({ ...day, focus: names[index] })) };
}

const count = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`;
const subtitle = (item: Item) => "sets" in item
  ? `${item.sets || "?"} × ${item.reps || "?"}`
  : `${item.grams || "?"} g, ${item.weighed.toLowerCase()}`;

const Grip = () => <span className={styles.grip} data-grip aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>;

export default function PlanEditor({ client, part, initial, told }: Props) {
  const { plans, plan: draft, latest, save, change, flush, publish } = useDraft(client.id, initial);
  const [past, setPast] = useState<Plan[]>([]);
  const lastField = useRef("");
  const [spot, setSpot] = useState<Spot | null>(null);
  const [chosenList, setChosenList] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [asking, setAsking] = useState(false);
  const [published, setPublished] = useState("");
  const [announcement, setAnnouncement] = useState("");

  const { live } = plans;
  const drafting = draft !== null || !live;
  const plan = draft ?? live?.plan ?? emptyPlan();
  const names: readonly string[] = part === "training" ? DAYS : MEALS;
  const lists = listsOf(plan, part);
  const target = chosenList ?? Math.max(lists.findIndex(list => list.length), 0);
  const selected = spot && lists[spot.list][spot.index];

  // Training and Meals each have their own days, search and selection.
  const [shownPart, setShownPart] = useState(part);
  if (shownPart !== part) {
    setShownPart(part);
    setSpot(null);
    setChosenList(null);
    setQuery("");
  }

  /** Keeps the plan as it was for Undo. Typing in one field counts as one step. */
  function edit(update: (current: Plan) => Plan, field = "") {
    const current = latest.current ?? emptyPlan();
    if (!field || field !== lastField.current) setPast(steps => [...steps.slice(-49), current]);
    lastField.current = field;
    setPublished("");
    change(update(current));
  }

  function drop(source: DragSource<Item>, to: DropTarget) {
    const before = listsOf(latest.current ?? emptyPlan(), part);
    edit(current => {
      const next = withLists(current, part, moveItem(listsOf(current, part), source, to));
      return "whole" in source && to !== "remove" ? swapDayNames(next, source.list, to.list) : next;
    });
    if ("whole" in source) {
      setSpot(null);
      if (to !== "remove") setAnnouncement(`${names[source.list]} and ${names[to.list]} swapped.`);
      return;
    }
    const { name } = "item" in source ? source.item : before[source.list][source.index];
    if (to === "remove") {
      setSpot(null);
      setAnnouncement(`${name} removed.`);
      return;
    }
    const movedDown = "list" in source && source.list === to.list && source.index < to.index;
    setChosenList(to.list);
    // On a phone the details cover much of the plan, so there they open only when a card is tapped.
    if (spot || window.innerWidth > 820) setSpot({ list: to.list, index: to.index - (movedDown ? 1 : 0) });
    setAnnouncement(`${name} is in ${names[to.list]}, number ${to.index + (movedDown ? 0 : 1)}.`);
  }

  function setField(key: string, value: string) {
    if (!spot) return;
    edit(current => withLists(current, part, listsOf(current, part).map((list, index) =>
      index === spot.list ? list.map((item, position) => position === spot.index ? { ...item, [key]: value } : item) : list
    )), `${part}-${spot.list}-${spot.index}-${key}`);
  }

  function undo() {
    const previous = past.at(-1);
    if (!previous) return;
    lastField.current = "";
    setPast(past.slice(0, -1));
    setSpot(null);
    change(previous);
    setAnnouncement("Last change undone.");
  }

  function startNewVersion() {
    setPublished("");
    setPast([]);
    change(live?.plan ?? emptyPlan(), 0);
  }

  const { drag, over, ghost, start, click } = useDrag<Item>(drop);
  const draggingCard = drag && "list" in drag.source && !("whole" in drag.source) ? drag.source as Spot : null;

  const version = draft || !live ? plans.nextVersion : live.version;
  const note = draft || !live
    ? live ? `${client.name} stays on the published plan until you publish this one.` : `Only you can see this draft.`
    : client.approved
      ? `Published ${formatDate(new Date(live.publishedAt))}.`
      : `Paused, because ${client.name}’s health answers changed after you published it. Start a new version and publish it when it is safe to train.`;

  return (
    <div className={styles.editor}>
      {published && <p role="status" className={styles.done}>{published}</p>}
      <div className={styles.planbar}>
        <div>
          <h2>{/^\d+$/.test(String(version)) ? `Version ${version}` : version}, {drafting ? "draft" : client.approved ? "published" : "paused"}</h2>
          <p className={styles.muted}>{note}</p>
        </div>
        {drafting ? (
          <div className={styles.actions}>
            {draft && save.status !== "failed" && <span className={styles.muted} role="status">{save.status === "saving" ? "Saving…" : "Draft saved"}</span>}
            <button type="button" className={styles.secondary} disabled={!past.length} onClick={undo}>Undo</button>
            <button type="button" className={styles.primary} onClick={() => setAsking(true)}>Review and publish</button>
          </div>
        ) : <button type="button" className={styles.secondary} onClick={startNewVersion}>Start a new version</button>}
      </div>
      {save.status === "failed" && (
        <div role="alert" className={styles.failed}>
          <p>{save.message}</p>
          <button type="button" className={styles.secondary} onClick={() => save.reload ? window.location.reload() : void flush()}>
            {save.reload ? "Reload" : "Try again"}
          </button>
        </div>
      )}

      {!drafting && !live?.plan ? (
        <section className={styles.panel}>
          <p>This plan was written in the earlier Coach Studio, so it can’t be shown here. It is still stored. A new version starts empty.</p>
        </section>
      ) : (
        <div className={drafting ? styles.build : undefined}>
          {drafting && (
            <Library
              part={part} query={query} setQuery={setQuery} targetName={names[target]} removing={Boolean(draggingCard)} overRemove={over === "remove"}
              onAdd={item => click(() => drop({ item }, { list: target, index: lists[target].length }))}
              onDrag={(event, item) => start(event, { item }, item.name)}
            />
          )}

          <div className={styles.workspace}>
            <div className={`${styles.board} ${part === "training" ? styles.week : styles.meals}`} data-drafting={drafting || undefined}>
              {lists.map((items, list) => {
                const aim = over !== null && over !== "remove" && over.list === list ? over.index : null;
                const isTarget = drafting && list === target;
                const full = items.length >= LIMITS.items;
                const canMoveDay = drafting && part === "training" && items.length > 0;
                return (
                  <section key={names[list]} className={styles.column} data-list={drafting && !(full && !draggingCard) ? list : undefined} data-aim={aim !== null || undefined} aria-label={names[list]}>
                    {drafting ? (
                      <button
                        type="button" className={styles.columnHead} aria-pressed={isTarget} aria-label={`Add to ${names[list]}`}
                        data-movable={canMoveDay || undefined}
                        onPointerDown={event => { if (canMoveDay) start(event, { list, whole: true }, `All of ${names[list]}`); }}
                        onClick={click(() => setChosenList(list))}
                      >
                        <span>{names[list]}{isTarget && <i className={styles.targetDot} />}</span>
                        {canMoveDay && <Grip />}
                      </button>
                    ) : <h3 className={styles.columnHead}>{names[list]}</h3>}
                    {part === "training" && (drafting ? (
                      <input
                        className={styles.focus} aria-label={`Name of ${names[list]}’s workout`} placeholder={items.length ? "Name it" : "Rest day"}
                        maxLength={LIMITS.name} value={plan.training[list].focus}
                        onChange={event => {
                          const { value } = event.target;
                          edit(current => ({ ...current, training: current.training.map((day, index) => index === list ? { ...day, focus: value } : day) }), `focus-${list}`);
                        }}
                      />
                    ) : <p className={styles.focus}>{plan.training[list].focus || (items.length ? "" : "Rest day")}</p>)}
                    {items.map((item, index) => (
                      <button
                        key={index} type="button" className={styles.item} data-item
                        data-at={aim === index || undefined} data-gone={(draggingCard?.list === list && draggingCard.index === index) || undefined}
                        aria-pressed={spot?.list === list && spot.index === index}
                        onPointerDown={event => { if (drafting) start(event, { list, index }, item.name); }}
                        onClick={click(() => { setSpot({ list, index }); setChosenList(list); })}
                      >
                        <span><b>{item.name || "Unnamed"}</b><small>{subtitle(item)}</small></span>
                        {drafting && <Grip />}
                      </button>
                    ))}
                    {aim === items.length && <div className={styles.end} />}
                  </section>
                );
              })}
            </div>

            {spot && selected && (
              <Details
                key={`${part}-${spot.list}-${spot.index}`} item={selected} where={names[spot.list]} spot={spot} lists={names} size={lists[spot.list].length} drafting={drafting}
                setField={setField} onClose={() => setSpot(null)}
                onMove={to => drop(spot, { list: to, index: lists[to].length })}
                onShift={by => drop(spot, { list: spot.list, index: by < 0 ? spot.index - 1 : spot.index + 2 })}
                onRemove={() => drop(spot, "remove")}
              />
            )}

            <section className={`${styles.panel} ${styles.beside}`}>
              {part === "training" && <SetTally plan={plan} />}
              <div>
                <h3>What {client.name} told you</h3>
                {told[part].length ? (
                  <dl className={styles.told}>
                    {told[part].map(({ label, answers }) => (
                      <div key={label}><dt>{label}</dt><dd>{answers.map((answer, index) => <p key={index}>{answer}</p>)}</dd></div>
                    ))}
                  </dl>
                ) : <p className={styles.muted}>These answers are from the earlier assessment, which can’t be shown here.</p>}
              </div>
            </section>

            <section className={styles.panel}>
              <label className={styles.notes}>
                <b>Your notes</b>
                <span className={styles.muted}>Kept with this version of the plan. {client.name} never sees them.</span>
                <textarea
                  rows={3} maxLength={LIMITS.notes} readOnly={!drafting} value={plan.notes}
                  onChange={event => { const { value } = event.target; edit(current => ({ ...current, notes: value }), "notes"); }}
                />
              </label>
            </section>
          </div>
        </div>
      )}

      <div ref={ghost} className={styles.ghost} data-show={Boolean(drag) || undefined} aria-hidden="true">{drag?.label}</div>
      <p role="status" className="sr-only">{announcement}</p>
      {asking && (
        <PublishDialog
          name={client.name} plan={plan} replaces={live?.version} onClose={() => setAsking(false)}
          onPublish={async () => {
            const next = await publish();
            setPast([]);
            setSpot(null);
            setAsking(false);
            setPublished(`Version ${next.live?.version} is published.`);
          }}
        />
      )}
    </div>
  );
}

function Library({ part, query, setQuery, targetName, removing, overRemove, onAdd, onDrag }: {
  part: Part;
  query: string;
  setQuery: (query: string) => void;
  targetName: string;
  removing: boolean;
  overRemove: boolean;
  onAdd: (item: Item) => () => void;
  onDrag: (event: React.PointerEvent, item: Item) => void;
}) {
  const words = query.trim().toLowerCase();
  const all: Item[] = part === "training" ? EXERCISES : FOODS;
  const sub = (item: Item) => "muscle" in item ? item.muscle : subtitle(item);
  const found = all.filter(item => `${item.name} ${sub(item)}`.toLowerCase().includes(words));
  const typed = query.trim().slice(0, LIMITS.name);
  const known = !typed || all.some(item => item.name.toLowerCase() === words);
  const custom: Item | null = known ? null : part === "training" ? newExercise(typed) : newFood(typed);

  const card = (item: Item, label: string) => (
    <button key={`${label}-${item.name}`} type="button" className={styles.item} aria-label={`Add ${item.name} to ${targetName}`} onPointerDown={event => onDrag(event, item)} onClick={onAdd(item)}>
      <span><b>{item.name}</b><small>{label}</small></span>
      <Grip />
    </button>
  );

  return (
    <aside className={styles.shelf} data-list="remove" aria-label={part === "training" ? "Exercises to add" : "Foods to add"}>
      <div className={styles.shelfHead}>
        <h3>{part === "training" ? "Exercises" : "Foods"}</h3>
        <p className={styles.muted}>Drag one onto {part === "training" ? "a day" : "a meal"}, or tap it to add it to {targetName}.</p>
      </div>
      <input
        type="search" className={styles.input} value={query} onChange={event => setQuery(event.target.value)}
        aria-label={part === "training" ? "Search or name an exercise" : "Search or name a food"} placeholder="Search or add"
      />
      <div className={styles.library}>
        {found.map(item => card(item, sub(item)))}
        {custom && card(custom, "Add your own")}
      </div>
      <div className={styles.bin} data-show={removing || undefined} data-aim={overRemove || undefined}>Drop here to remove</div>
    </aside>
  );
}

function Details({ item, where, spot, lists, size, drafting, setField, onClose, onMove, onShift, onRemove }: {
  item: Item;
  where: string;
  spot: Spot;
  lists: readonly string[];
  size: number;
  drafting: boolean;
  setField: (key: string, value: string) => void;
  onClose: () => void;
  onMove: (list: number) => void;
  onShift: (by: 1 | -1) => void;
  onRemove: () => void;
}) {
  const text = (label: string, key: string, value: string, options: { wide?: boolean; numeric?: boolean; max?: number } = {}) => (
    <label data-wide={options.wide || undefined}>{label}
      <input
        className={styles.input} value={value} readOnly={!drafting} maxLength={options.max ?? LIMITS.value}
        inputMode={options.numeric ? "decimal" : undefined} onChange={event => setField(key, event.target.value)}
      />
    </label>
  );
  const choice = (label: string, key: string, value: string, options: readonly string[], blank?: string) => (
    <label>{label}
      <select className={styles.input} value={value} disabled={!drafting} onChange={event => setField(key, event.target.value)}>
        {blank && <option value="">{blank}</option>}
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    </label>
  );

  return (
    <section className={`${styles.panel} ${styles.details}`} aria-label={`${item.name || "Unnamed"}, ${where}`}>
      <div className={styles.detailsHead}>
        <h2>{item.name || "Unnamed"}, {where}</h2>
        <button type="button" className={styles.textButton} onClick={onClose}>Done</button>
      </div>
      <div className={styles.fields}>
        {text("Name", "name", item.name, { wide: true, max: LIMITS.name })}
        {"sets" in item ? (
          <>
            {text("Sets", "sets", item.sets, { numeric: true })}
            {text("Reps", "reps", item.reps)}
            {text("Rest", "rest", item.rest)}
            {choice("Muscle", "muscle", item.muscle, MUSCLES, "Not set")}
          </>
        ) : (
          <>
            {text("Grams", "grams", item.grams, { numeric: true })}
            {choice("Weighed", "weighed", item.weighed, WEIGHED)}
          </>
        )}
        {text("Approved swap", "swap", item.swap, { wide: true, max: LIMITS.name })}
        {drafting && (
          <label>Move to
            <select className={styles.input} value={spot.list} onChange={event => onMove(Number(event.target.value))}>
              {lists.map((name, index) => <option key={name} value={index}>{name}</option>)}
            </select>
          </label>
        )}
      </div>
      {drafting && (
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={spot.index === 0} onClick={() => onShift(-1)}>Move up</button>
          <button type="button" className={styles.secondary} disabled={spot.index === size - 1} onClick={() => onShift(1)}>Move down</button>
          <button type="button" className={styles.secondary} onClick={onRemove}>Remove</button>
        </div>
      )}
    </section>
  );
}

function SetTally({ plan }: { plan: Plan }) {
  const totals = new Map<string, number>(MUSCLES.map(muscle => [muscle, 0]));
  for (const { muscle, sets } of plan.training.flatMap(day => day.exercises)) {
    const key = muscle || "Not set";
    totals.set(key, (totals.get(key) ?? 0) + (Number.parseInt(sets, 10) || 0));
  }
  return (
    <div>
      <h3>Sets a week</h3>
      <dl className={styles.tally}>
        {[...totals].map(([muscle, total]) => (
          <div key={muscle}>
            <dt>{muscle}</dt>
            <dd><span aria-hidden="true">{Array.from({ length: Math.min(total, 40) }, (_, index) => <i key={index} />)}</span><b>{total}</b></dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function PublishDialog({ name, plan, replaces, onClose, onPublish }: {
  name: string;
  plan: Plan;
  replaces?: string;
  onClose: () => void;
  onPublish: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [checks, setChecks] = useState([false, false, false]);
  const [state, setState] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });
  const problems = planProblems(plan);
  const days = plan.training.filter(day => day.exercises.length);
  const exercises = days.reduce((total, day) => total + day.exercises.length, 0);
  const foods = plan.nutrition.reduce((total, meal) => total + meal.foods.length, 0);

  useEffect(() => { dialog.current?.showModal(); }, []);

  async function confirm() {
    setState({ busy: true, error: "" });
    try {
      await onPublish();
    } catch (error) {
      setState({ busy: false, error: (error as Error).message });
    }
  }

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="publish-title" onClose={onClose}>
      {problems.length ? (
        <>
          <h2 id="publish-title">Finish these before you publish</h2>
          <ul className={styles.reasons}>{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>
          <div className={styles.actions}><button type="button" className={styles.primary} onClick={() => dialog.current?.close()}>Back to the plan</button></div>
        </>
      ) : (
        <>
          <h2 id="publish-title">Publish {name}’s plan?</h2>
          <p>{count(exercises, "exercise")} over {count(days.length, "day")}, and {count(foods, "food")}.{replaces ? " This replaces the published plan." : ""}</p>
          <p>{name}’s account will say you have approved the plan. Clients can’t open the plan in ASCEND yet, so send it to {name} yourself for now.</p>
          <div>
            {["I checked the exercises, rest and swaps", "I checked the meals and gram portions", "I read the health answers again"].map((label, index) => (
              <label key={label} className={styles.check}>
                <input type="checkbox" checked={checks[index]} onChange={() => setChecks(checks.map((value, position) => position === index ? !value : value))} />
                {label}
              </label>
            ))}
          </div>
          {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} disabled={state.busy} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="button" className={styles.primary} disabled={state.busy || checks.includes(false)} onClick={confirm}>{state.busy ? "Publishing…" : "Publish plan"}</button>
          </div>
        </>
      )}
    </dialog>
  );
}
