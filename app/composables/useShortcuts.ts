import { resolveShortcut } from '~~/lib/shortcuts.ts'
import type { ShortcutAction } from '~~/lib/shortcuts.ts'

/**
 * Binds the keyboard map to the page for as long as the component lives.
 *
 * The decision of whether a key press belongs to the page is `resolveShortcut`,
 * which is tested; this is only the wiring. A handled key has its default
 * prevented — otherwise `/` would open the browser's quick-find and `?` would
 * type into nothing.
 */
export function useShortcuts(handlers: Partial<Record<ShortcutAction, () => void>>) {
  function onKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null

    const action = resolveShortcut({
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      tagName: target?.tagName,
      isContentEditable: target?.isContentEditable,
    })

    const handler = action && handlers[action]
    if (!handler) return

    event.preventDefault()
    handler()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}

/**
 * Lets a shortcut put the cursor in the chat box without the page reaching into
 * the panel's DOM. The panel watches the counter and focuses on each bump, so a
 * second `/` re-focuses even when nothing else changed.
 */
export const useChatFocusRequest = () => useState('chat-focus-request', () => 0)
