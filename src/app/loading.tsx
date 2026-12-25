export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5">
      <div className="h-12 w-full animate-pulse rounded-lg bg-slate-200" />
      <div className="flex gap-2">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-10 w-24 animate-pulse rounded-full bg-slate-200"
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <div
            key={n}
            className="aspect-[3/4] animate-pulse rounded-xl border border-[var(--border)] bg-white"
          />
        ))}
      </div>
    </div>
  );
}
