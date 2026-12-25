"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { removeFood } from "../data/mealApi";
import PortalIcon from "./PortalIcon";

export default function RemoveFood({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [state, setState] = useState<"ready" | "saving" | "failed">("ready");
  async function remove() {
    setState("saving");
    try {
      await removeFood(id);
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
