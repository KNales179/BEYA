import type { Learner } from './types'

/** "Garcia, Kevin M." as on a class record. */
export function learnerName(l: Learner): string {
  const suffix = l.suffix ? ` ${l.suffix}` : ''
  const middle = l.middleName ? ` ${l.middleName[0]}.` : ''
  return `${l.lastName}, ${l.firstName}${suffix}${middle}`
}

/** "Kevin Mendoza Garcia Jr." */
export function learnerFullName(l: Learner): string {
  return [l.firstName, l.middleName, l.lastName, l.suffix].filter(Boolean).join(' ')
}
