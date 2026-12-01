import { useSyncExternalStore } from 'react'

/** Whether a CSS media query matches, updating as the window changes. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', cb)
      return () => media.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** The side-rail layout (1024 px and wider). */
export const WIDE = '(min-width: 1024px)'
