/** A page-shaped placeholder while a page's code or data loads: never a spinner. */
export function PageSkeleton() {
  const block = 'animate-pulse rounded-2xl bg-surface-2'
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <div className={`${block} h-5 w-48`} />
      <div className={`${block} h-9 w-80 max-w-full`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${block} h-20`} />
        ))}
      </div>
      <div className={`${block} h-64`} />
    </div>
  )
}
