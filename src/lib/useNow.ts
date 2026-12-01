import { useEffect, useState } from 'react'

/** The current time, refreshed every half minute so "now" and "next" stay right while a page is open. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}
