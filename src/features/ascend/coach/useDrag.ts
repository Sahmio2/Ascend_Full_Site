import { useEffect, useRef, useState } from "react";
import type { DragSource, DropTarget } from "./plan";

const sameTarget = (a: DropTarget | null, b: DropTarget | null) =>
  a === b || (a !== null && b !== null && a !== "remove" && b !== "remove" && a.list === b.list && a.index === b.index);

/**
 * Dragging with a mouse, pen or finger. A finger drags only from the dotted grip, so the page still scrolls.
 * Lists are marked with data-list, their items with data-item, and the element with data-grip is the grip.
 */
export function useDrag<Item>(onDrop: (source: DragSource<Item>, target: DropTarget) => void) {
  const [drag, setDrag] = useState<{ source: DragSource<Item>; label: string } | null>(null);
  const [over, setOver] = useState<DropTarget | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const stop = useRef<(() => void) | null>(null);
  /** True while the click that ends a drag is still on its way. */
  const justDragged = useRef(false);

  useEffect(() => () => stop.current?.(), []);

  function start(event: React.PointerEvent, source: DragSource<Item>, label: string) {
    if (event.button || (event.pointerType !== "mouse" && !(event.target as Element).closest("[data-grip]"))) return;
    stop.current?.();
    const { pointerId, clientX: startX, clientY: startY } = event;
    let x = startX, y = startY, dragging = false, scrollTimer = 0;
    let target: DropTarget | null = null;

    function find(): DropTarget | null {
      const box = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-list]");
      if (!box) return null;
      if (box.dataset.list === "remove") return "list" in source && !("whole" in source) ? "remove" : null;
      const list = Number(box.dataset.list);
      if ("whole" in source) return list === source.list ? null : { list, index: -1 };
      const items = [...box.querySelectorAll("[data-item]")];
      const index = items.findIndex(item => {
        const { top, height } = item.getBoundingClientRect();
        return y < top + height / 2;
      });
      return { list, index: index < 0 ? items.length : index };
    }
    function look() {
      if (ghost.current) ghost.current.style.transform = `translate(${x + 12}px, ${y + 12}px)`;
      const next = find();
      if (!sameTarget(next, target)) setOver(target = next);
    }
    function move(moved: PointerEvent) {
      if (moved.pointerId !== pointerId) return;
      x = moved.clientX;
      y = moved.clientY;
      if (!dragging) {
        if (Math.hypot(x - startX, y - startY) < 6) return;
        dragging = true;
        setDrag({ source, label });
        scrollTimer = window.setInterval(() => {
          const by = y < 60 ? -14 : y > window.innerHeight - 60 ? 14 : 0;
          if (by) {
            window.scrollBy({ top: by, behavior: "instant" });
            look();
          }
        }, 16);
      }
      look();
    }
    function finish(drop: boolean) {
      stop.current?.();
      if (!dragging) return;
      justDragged.current = true;
      setTimeout(() => { justDragged.current = false; }, 0);
      setDrag(null);
      setOver(null);
      if (drop && target) onDrop(source, target);
    }
    const up = (ended: PointerEvent) => { if (ended.pointerId === pointerId) finish(true); };
    const cancel = (ended: PointerEvent) => { if (ended.pointerId === pointerId) finish(false); };
    const key = (pressed: KeyboardEvent) => { if (pressed.key === "Escape") finish(false); };

    stop.current = () => {
      window.clearInterval(scrollTimer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      stop.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
  }

  /** Wraps a click so that letting go of a dragged card does not also press it. */
  const click = (action: () => void) => () => { if (!justDragged.current) action(); };

  return { drag, over, ghost, start, click };
}
