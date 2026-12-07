import { en } from './en'
import { fil } from './fil'

// The app's wording: English or Filipino (Plan/01 §3). The choice is kept on the device and read once
// when BEYA opens; changing it reloads the app, so every page switches together.

export type Language = 'en' | 'fil'
const KEY = 'beya.lang'

function savedLanguage(): Language {
  try {
    return localStorage.getItem(KEY) === 'fil' ? 'fil' : 'en'
  } catch {
    return 'en'
  }
}

export const language: Language = savedLanguage()
export const t = language === 'fil' ? fil : en

export function setLanguage(next: Language) {
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Private browsing: stays in English.
  }
  window.location.reload()
}

if (typeof document !== 'undefined') document.documentElement.lang = language === 'fil' ? 'fil' : 'en'

export type { Strings } from './en'
