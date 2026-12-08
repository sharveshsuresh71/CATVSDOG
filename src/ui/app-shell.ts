import { createElement, Fragment } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'

/** React owns the browser shell; the existing game overlay remains an imperative, accessible UI layer. */
export function mountAppShell(): void {
  const mount = document.getElementById('app')
  if (!mount) throw new Error('Missing #app mount element')
  const root = createRoot(mount)
  flushSync(() => {
    root.render(
      createElement(
        Fragment,
        null,
        createElement('canvas', { id: 'game', 'aria-label': 'CAT VS DOG game canvas' }),
        createElement('div', { id: 'ui' }),
      ),
    )
  })
}
