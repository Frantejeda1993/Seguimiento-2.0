/** Tema claro u oscuro, recordado en el navegador. Oscuro por defecto. */
import { useState } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'tema'

export const storedTheme = (): Theme => (localStorage.getItem(KEY) === 'light' ? 'light' : 'dark')

export function applyTheme(t: Theme): void {
  if (t === 'light') document.documentElement.dataset.theme = 'light'
  else delete document.documentElement.dataset.theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#F1F5F9' : '#020617')
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(storedTheme)
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem(KEY, next)
    applyTheme(next)
    setTheme(next)
  }
  return [theme, toggle]
}
