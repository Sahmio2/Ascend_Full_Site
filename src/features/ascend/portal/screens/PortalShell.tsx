"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import PortalIcon from "./PortalIcon";

const destinations = [
  { href: "/client/dashboard", label: "Today", icon: "home" },
  { href: "/client/plan", label: "Plan", icon: "calendar" },
  { href: "/client/progress", label: "Progress", icon: "chart" },
] as const;

type Message = { id: string; subject: string; body: string; reply: string | null; createdAt: string };

export default function PortalShell({ children, messages, remaining }: {
  children: ReactNode; messages: Message[]; remaining: number;
}) {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const active = pathname === "/client/dashboard"
    ? "/client/dashboard"
    : ["/client/progress", "/client/achievements", "/client/check-ins"].includes(pathname ?? "")
      ? "/client/progress"
      : "/client/plan";

  useEffect(() => {
    if (dialog.current?.open) dialog.current.close();
  }, [pathname]);

  // The workout runs full screen, in the visitor's own light or dark theme.
  if (pathname?.startsWith("/client/workout-logger")) return <main>{children}</main>;

  function navigation(mobile = false) {
    return (
      <nav className={mobile ? "ac-mobile-nav ac-glass" : "ac-desktop-nav"} aria-label="Client portal">
        {destinations.map(item => (
          <Link key={item.href} href={item.href} prefetch={false}
            aria-current={active === item.href ? "page" : undefined}>
            <PortalIcon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <div className="ac-portal">
      <header className="ac-header">
        <div className="ac-frame ac-header-line">
          <Link href="/client/dashboard" className="ac-wordmark" prefetch={false}>ASCEND</Link>
          {navigation()}
          <Link href="/account" className="ac-round ac-glass" aria-label="Account" prefetch={false}>
            <PortalIcon name="user" />
          </Link>
        </div>
      </header>
      <main className="ac-frame ac-content">{children}</main>
      <div className="ac-dock">
        {navigation(true)}
        <button className="ac-coach ac-glass" type="button" aria-haspopup="dialog"
          onClick={() => dialog.current?.showModal()}>
          <PortalIcon name="chat" /><span className="ac-sr">Coach inbox</span>
        </button>
      </div>

      <dialog
        ref={dialog}
        className="ac-dialog"
        aria-labelledby="ac-dialog-title"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="ac-dialog-header">
          <h2 id="ac-dialog-title">Coach inbox</h2>
          <form method="dialog">
            <button type="submit" className="ac-round ac-glass" aria-label="Close coach inbox"><PortalIcon name="close" /></button>
          </form>
        </div>
        <p className="ac-muted">{remaining} priority {remaining === 1 ? "message" : "messages"} remaining this billing month.</p>
        {messages.length > 0 ? (
          <ul className="ac-list">{messages.map(message => (
            <li key={message.id}>
              <strong>{message.subject}</strong>
              <p><time dateTime={message.createdAt}>{new Intl.DateTimeFormat("en-NG", {
                dateStyle: "medium", timeZone: "Africa/Lagos",
              }).format(new Date(message.createdAt))}</time></p>
              <p className="ac-message">{message.body}</p>
              {message.reply && <p className="ac-message"><strong>Coach reply</strong> {message.reply}</p>}
            </li>
          ))}</ul>
        ) : <p className="ac-muted">No messages yet.</p>}
      </dialog>
    </div>
  );
}
