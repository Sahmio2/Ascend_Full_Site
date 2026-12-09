import type { ReactNode } from "react";
import { getPortalClient } from "@/server/client-portal";
import { db } from "@/server/db";
import PortalShell from "@/features/ascend/portal/screens/PortalShell";
import "@/features/ascend/portal/screens/client-portal.css";

export default async function CoachingLayout({ children }: { children: ReactNode }) {
  const client = await getPortalClient();
  const messages = await db().priorityMessage.findMany({
    where: { clientUserId: client.userId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, subject: true, body: true, reply: true, createdAt: true },
  });

  return (
    <PortalShell messages={messages.map(message => ({ ...message, createdAt: message.createdAt.toISOString() }))}
      remaining={client.remainingMessages}>
      {children}
    </PortalShell>
  );
}
