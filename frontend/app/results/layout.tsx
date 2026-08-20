import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Результаты поиска",
  robots: { index: false, follow: true },
}

export default function ResultsLayout({ children }: { children: React.ReactNode }) {
  return children
}
