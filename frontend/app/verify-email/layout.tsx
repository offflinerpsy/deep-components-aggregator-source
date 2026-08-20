import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Подтверждение email",
  robots: { index: false, follow: false },
}

export default function VerifyEmailLayout({ children }: { children: React.ReactNode }) {
  return children
}
