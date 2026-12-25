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
export default function ShoppingList({ items, storageKey }: { items: { name: string; amount: string }[]; storageKey: string }) {
  const saved = useSyncExternalStore(subscribe, () => localStorage.getItem(storageKey) ?? "", () => "");
  const ticked = new Set(saved.split("\n"));
  const count = items.filter(item => ticked.has(item.name)).length;

  function toggle(name: string) {
    const next = new Set(ticked);
    if (!next.delete(name)) next.add(name);
    localStorage.setItem(storageKey, [...next].filter(Boolean).join("\n"));
    window.dispatchEvent(new Event(changed));
  }

  return <>
    <p className="ac-panel-line ac-shop-head ac-muted"><span>What your plan uses in 7 days</span><span role="status">{count} of {items.length} ticked</span></p>
    <ul className="ac-rows ac-shop">{items.map(item => <li key={item.name}>
      <label className="ac-row"><input type="checkbox" checked={ticked.has(item.name)} onChange={() => toggle(item.name)} />
        <span><strong>{item.name}</strong></span><b>{item.amount}</b></label>
    </li>)}</ul>
  </>;
}
