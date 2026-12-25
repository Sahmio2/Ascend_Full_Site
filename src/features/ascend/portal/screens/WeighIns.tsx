"use client";

import { useRef, useState, type FormEvent, type PointerEvent } from "react";
import { useRouter } from "next/navigation";

type WeighIn = { id: string; kg: number; at: string; date: string };

const width = 330;
const height = 74;

/** Bodyweight over time, a form to add a weigh-in, and the list behind the line. */
export default function WeighIns({ items }: { items: WeighIn[] }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  // Trying the same number again sends the same request, so a lost reply never saves it twice.
  const request = useRef<{ kg: number; requestId: string; measuredAt: string } | null>(null);

  async function send(method: "POST" | "DELETE", data: object, failed: string) {
    if (pending) return false;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/progress/observations", {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error("Save failed");
      setPicked(null);
      router.refresh();
      return true;
    } catch {
      setMessage(failed);
      return false;
    } finally {
      setPending(false);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    const kg = Number(value.replace(",", "."));
    if (!(kg >= 20 && kg <= 350)) {
      setMessage("Enter a weight between 20 and 350 kg.");
      return;
    }
    const rounded = Math.round(kg * 10) / 10;
    if (request.current?.kg !== rounded) {
      request.current = { kg: rounded, requestId: crypto.randomUUID(), measuredAt: new Date().toISOString() };
    }
    const { requestId, measuredAt } = request.current;
    if (await send("POST", { requestId, metric: "BODYWEIGHT_KG", value: rounded, measuredAt }, "That weigh-in couldn’t be saved. Try again.")) {
      request.current = null;
      setValue("");
      setMessage("Weigh-in saved.");
    }
  }

  async function remove(item: WeighIn) {
    if (await send("DELETE", { id: item.id }, "That weigh-in couldn’t be removed. Try again.")) setMessage("Weigh-in removed.");
  }

  const first = items[0];
  const last = items[items.length - 1];
  const change = first && last ? Math.round((last.kg - first.kg) * 10) / 10 : 0;
  const summary = items.length < 2 ? "" : change
    ? `${Math.abs(change)} kg ${change < 0 ? "lower" : "higher"} since ${first.date}` : `Same as ${first.date}`;

  // At least 2 kg from top to bottom, so ordinary daily changes don't look dramatic.
  const weights = items.map(item => item.kg);
  const middle = (Math.min(...weights) + Math.max(...weights)) / 2;
  const span = Math.max(2, Math.max(...weights) - Math.min(...weights));
  const start = first ? +new Date(first.at) : 0;
  const length = last ? Math.max(1, +new Date(last.at) - start) : 1;
  const points = items.map(item => ({
    x: 8 + (width - 16) * (+new Date(item.at) - start) / length,
    y: height / 2 - (height - 20) * (item.kg - middle) / span,
  }));
  const shown = picked === null ? null : items[picked];

  function pick(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * width;
    setPicked(points.reduce((best, point, index) => Math.abs(point.x - x) < Math.abs(points[best].x - x) ? index : best, 0));
  }

  return (
    <section className="ac-card ac-panel" aria-labelledby="ac-weight-title">
      <div className="ac-panel-line">
        <h2 id="ac-weight-title">Bodyweight</h2>
        <span className="ac-muted">{shown ? <><b>{shown.kg} kg</b> · {shown.date}</> : summary}</span>
      </div>
      {items.length > 1 && <>
        <svg className="ac-weight" role="img" viewBox={`0 0 ${width} ${height}`} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setPicked(null)}
          aria-label={`Bodyweight from ${first.kg} kg on ${first.date} to ${last.kg} kg on ${last.date}`}>
          {picked !== null && points[picked] && <line x1={points[picked].x} x2={points[picked].x} y1="0" y2={height} />}
          <polyline points={points.map(point => `${point.x},${point.y}`).join(" ")} />
          <circle cx={points[0].x} cy={points[0].y} r="4" />
          <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="6" />
          {picked !== null && points[picked] && <circle cx={points[picked].x} cy={points[picked].y} r="6" />}
        </svg>
        <div className="ac-panel-line ac-weight-ends">
          <span><b>{first.kg} kg</b>{first.date}</span>
          <span><b>{last.kg} kg</b>{last.date}</span>
        </div>
      </>}
      {items.length === 1 && <p className="ac-weight-one"><b>{last.kg} kg</b><span className="ac-muted">{last.date}</span></p>}
      {!items.length && <p className="ac-muted">No weigh-ins yet. Adding your weight is optional.</p>}
      <form className="ac-weigh-form" onSubmit={add} noValidate>
        <label htmlFor="ac-weight-input">Today’s weight, kg</label>
        <input id="ac-weight-input" inputMode="decimal" autoComplete="off" maxLength={6} value={value} onChange={event => setValue(event.target.value)} />
        <button type="submit" disabled={pending || !value.trim()} aria-busy={pending}>{pending ? "Saving…" : "Save"}</button>
      </form>
      <p className="ac-muted ac-weigh-status" role="status">{message}</p>
      {items.length > 0 && <details className="ac-weigh-list">
        <summary>All weigh-ins</summary>
        <ul className="ac-list">{items.toReversed().map(item => <li key={item.id}>
          <span><strong>{item.kg} kg</strong> <span className="ac-muted">{item.date}</span></span>
          <button type="button" disabled={pending} onClick={() => void remove(item)} aria-label={`Remove ${item.kg} kg, ${item.date}`}>Remove</button>
        </li>)}</ul>
      </details>}
    </section>
  );
}
