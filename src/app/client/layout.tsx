import type { ReactNode } from "react";

export default function ClientLayout({ children }: { children: ReactNode }) {
  return <div style={{ minHeight: "100vh", background: "#000000", color: "#f4efe3" }}>{children}</div>;
}
