"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import CoachInbox, { type InboxMessage } from "./CoachInbox";
import PortalIcon from "./PortalIcon";
import "./client-portal.css";
import "./workout.css";

const destinations = [
  { href: "/client", label: "Today", icon: "home" },
  { href: "/client/plan", label: "Plan", icon: "calendar" },
  { href: "/client/progress", label: "Progress", icon: "chart" },
] as const;

/** The portal is for phones. CSS swaps it for a short message on a computer. */
export default function PortalShell({ children, messages, messagesLeft }: { children: ReactNode; messages: InboxMessage[]; messagesLeft: number }) {
  const pathname = usePathname();
  const active = pathname === "/client" ? "/client" : /^\/client\/(progress|achievements)/.test(pathname) ? "/client/progress" : "/client/plan";
  return (
    <>
      <div className="ac-portal">
        <main className="ac-content">{children}</main>
        <div className="ac-dock">
        <nav className="ac-nav ac-glass" aria-label="Your coaching">
          {destinations.map(item => (
            <Link key={item.href} href={item.href} prefetch={false} aria-current={active === item.href ? "page" : undefined}>
              <PortalIcon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <CoachInbox messages={messages} left={messagesLeft} />
        </div>
      </div>
      <main className="ac-desktop">
        <div>
          <h1>Open your plan on your phone</h1>
          <p>Your workouts and meals are made for a phone, so you can use them at the gym and in the kitchen.</p>
          <p>On your phone, go to this website and sign in with the same email address.</p>
          <Link href="/account">Back to your account</Link>
        </div>
      </main>
    </>
  );
}
