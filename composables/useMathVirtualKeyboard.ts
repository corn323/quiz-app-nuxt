import { onBeforeUnmount } from 'vue'
import type { VirtualKeyboardInterface } from 'mathlive'

function keyboard(): VirtualKeyboardInterface | null {
  if (typeof window === 'undefined') return null
  return window.mathVirtualKeyboard ?? null
}

function isInsideKeyboard(event: PointerEvent): boolean {
  const virtualKeyboard = keyboard()
  if (!virtualKeyboard || !virtualKeyboard.visible) return false
  const rect = virtualKeyboard.boundingRect
  return (
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom
  )
}

function isMathFieldTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('math-field') !== null
}

let activeCount = 0
let pointerHandler: ((event: PointerEvent) => void) | null = null
let keyHandler: ((event: KeyboardEvent) => void) | null = null

function install(): void {
  if (pointerHandler) return
  pointerHandler = (event) => {
    const virtualKeyboard = keyboard()
    if (!virtualKeyboard || !virtualKeyboard.visible) return
    if (isInsideKeyboard(event)) return
    if (isMathFieldTarget(event.target)) return
    virtualKeyboard.hide()
  }
  keyHandler = (event) => {
    if (event.key !== 'Escape') return
    const virtualKeyboard = keyboard()
    if (virtualKeyboard?.visible) virtualKeyboard.hide()
  }
  window.addEventListener('pointerdown', pointerHandler, true)
  window.addEventListener('keydown', keyHandler, true)
}

function uninstall(): void {
  if (pointerHandler) window.removeEventListener('pointerdown', pointerHandler, true)
  if (keyHandler) window.removeEventListener('keydown', keyHandler, true)
  pointerHandler = null
  keyHandler = null
}

function showKeyboard(): void {
  const virtualKeyboard = keyboard()
  if (virtualKeyboard && !virtualKeyboard.visible) virtualKeyboard.show()
}

function hideKeyboard(): void {
  const virtualKeyboard = keyboard()
  if (virtualKeyboard?.visible) virtualKeyboard.hide()
}

export function useMathVirtualKeyboard(): { showKeyboard: () => void; hideKeyboard: () => void } {
  activeCount += 1
  if (activeCount === 1) install()

  onBeforeUnmount(() => {
    activeCount = Math.max(0, activeCount - 1)
    if (activeCount === 0) {
      uninstall()
      hideKeyboard()
    }
  })

  return { showKeyboard, hideKeyboard }
}
