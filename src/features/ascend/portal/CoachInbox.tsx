"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { failure, send } from "./api";
import PortalIcon from "./PortalIcon";

export type InboxMessage = { id: string; body: string; sent: string; reply: string | null; replied: string | null };

/** Messages between the client and Sahmi, opened from the round button beside the navigation. */
export default function CoachInbox({ messages, left }: { messages: InboxMessage[]; left: number }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [body, setBody] = useState("");
  const [state, setState] = useState<"ready" | "sending" | "sent">("ready");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState("sending");
    setError("");
    try {
      await send("messages", "POST", { body });
      setBody("");
      setState("sent");
      router.refresh();
    } catch (error) {
      setState("ready");
      setError(failure(error, "Your message wasn’t sent. Check your connection and try again."));
    }
  }

  return <>
    <button className="ac-coach ac-glass" type="button" aria-haspopup="dialog" aria-label="Message Sahmi" onClick={() => {
      setState("ready");
      router.refresh();
      dialog.current?.showModal();
    }}><PortalIcon name="chat" /></button>
    <dialog ref={dialog} className="ac-dialog" aria-labelledby="ac-inbox-title" onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
      <div>
        <header>
          <h2 id="ac-inbox-title">Message Sahmi</h2>
          <button type="button" className="ac-round ac-glass" aria-label="Close messages" onClick={() => dialog.current?.close()}><PortalIcon name="close" /></button>
        </header>
        {left > 0 ? <form onSubmit={submit}>
          <label htmlFor="ac-message">Your message</label>
          <textarea id="ac-message" rows={3} maxLength={2000} required value={body} onChange={event => { setBody(event.target.value); setState("ready"); }} />
          {error && <p role="alert">{error}</p>}
          <button className="ac-primary" disabled={state === "sending" || !body.trim()}>{state === "sending" ? "Sending…" : "Send message"}</button>
        </form> : null}
        <p className="ac-dialog-note" role="status">{[
          state === "sent" && "Message sent.",
          left > 0 ? `You can send ${left} more this month.` : "You’ve used your messages for this month.",
        ].filter(Boolean).join(" ")}</p>
        {messages.length > 0 && <ul>{messages.map(message => (
          <li key={message.id}>
            <p>{message.body}</p>
            <small>You, {message.sent}</small>
            {message.reply ? <div><p>{message.reply}</p><small>Sahmi, {message.replied}</small></div> : <small> · No reply yet</small>}
          </li>
        ))}</ul>}
      </div>
    </dialog>
  </>;
}
