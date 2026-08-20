export default function Loading() {
  return (
    <div className="mx-auto min-h-[65dvh] w-full max-w-7xl animate-pulse px-4 py-16 sm:px-6 lg:px-8" aria-label="Загрузка страницы">
      <div className="h-3 w-28 bg-secondary" />
      <div className="mt-8 h-12 w-full max-w-2xl bg-secondary" />
      <div className="mt-4 h-4 w-full max-w-xl bg-secondary" />
      <div className="mt-12 grid gap-px border-y border-border bg-border sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-40 bg-card" />)}
      </div>
    </div>
  )
}
