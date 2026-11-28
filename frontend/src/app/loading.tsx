export default function GlobalLoading() {
  return (
    <div className="space-y-6 animate-pulse pb-12">
      <div className="h-12 rounded-xl bg-neutral-200/80 dark:bg-[#111827] border border-neutral-200 dark:border-neutral-800/80" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 rounded-xl bg-white dark:bg-[#111827] border border-neutral-200 dark:border-neutral-800/80"
          />
        ))}
      </div>
      <div className="h-72 rounded-xl bg-white dark:bg-[#111827] border border-neutral-200 dark:border-neutral-800/80" />
    </div>
  );
}
