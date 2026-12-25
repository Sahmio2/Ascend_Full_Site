import type { ReactNode } from "react";
import PortalShell from "@/features/ascend/portal/PortalShell";
import { shortDate } from "@/features/ascend/portal/view";
import { getInbox } from "@/server/activity";
import { getPortalClient } from "@/server/client-plan";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const { userId, messagesLeft } = await getPortalClient();
  const messages = (await getInbox(userId)).map(({ id, body, reply, repliedAt, createdAt }) => ({
    id, body, reply, sent: shortDate.format(createdAt), replied: repliedAt && shortDate.format(repliedAt),
  }));
  return <PortalShell messages={messages} messagesLeft={messagesLeft}>{children}</PortalShell>;
}
