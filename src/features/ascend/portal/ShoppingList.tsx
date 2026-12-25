"use client";

import { useSyncExternalStore } from "react";

const changed = "ascend-shopping";

function subscribe(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener("storage", update);
  };
}

/** Ticks stay on this device for one week of one plan. */
export default function ShoppingList({ items, storageKey }: { items: { key: string; name: string; amount: string }[]; storageKey: string }) {
  const saved = useSyncExternalStore(subscribe, () => localStorage.getItem(storageKey) ?? "", () => "");
  const ticked = new Set(saved.split("\n"));
  const count = items.filter(item => ticked.has(item.key)).length;

  function toggle(key: string) {
    const next = new Set(ticked);
    if (!next.delete(key)) next.add(key);
    localStorage.setItem(storageKey, [...next].filter(Boolean).join("\n"));
    window.dispatchEvent(new Event(changed));
  }

  // Ticked food drops to the end, so what is left to buy stays at the top.
  const ordered = [...items.filter(item => !ticked.has(item.key)), ...items.filter(item => ticked.has(item.key))];

  return <>
    <p className="ac-panel-line ac-muted"><span>Food for 7 days of your plan</span><span role="status">{count} of {items.length} ticked</span></p>
    <ul className="ac-card ac-shop">{ordered.map(item => <li key={item.key}>
      <label><input type="checkbox" checked={ticked.has(item.key)} onChange={() => toggle(item.key)} />
        <strong>{item.name}</strong><b>{item.amount}</b></label>
    </li>)}</ul>
  </>;
}
