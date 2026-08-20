import type { Metadata } from "next"
import { ManagerAccess } from "@/components/manager/ManagerAccess"

export const metadata: Metadata = {
  title: "Пульт менеджера",
  robots: { index: false, follow: false, nocache: true },
}

export default function ManagerLayout({ children }: { children: React.ReactNode }) {
  return <ManagerAccess>{children}</ManagerAccess>
}
