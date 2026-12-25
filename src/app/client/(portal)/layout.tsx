import type { ReactNode } from "react";
import PortalShell from "@/features/ascend/portal/PortalShell";
import { getPortalClient } from "@/server/client-plan";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  await getPortalClient();
  return <PortalShell>{children}</PortalShell>;
}
