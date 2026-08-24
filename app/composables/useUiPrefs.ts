import { DEFAULT_IDE } from '~~/lib/ide.ts'

/**
 * View preferences that outlive a page visit: which editor the "open in IDE"
 * button targets, whether the diff is split or unified, whether the chat is
 * folded away.
 *
 * `useState` keeps them shared and SSR-safe; `localStorage` is only read once
 * the component is mounted, so the server render never touches it.
 */

const STORAGE_PREFIX = 'diff-explainer:'

export type DiffMode = 'split' | 'unified'

/** Binds a piece of shared state to `localStorage`, tolerating a locked store. */
function persisted<T extends string | boolean>(key: string, fallback: T) {
  const state = useState<T>(`pref-${key}`, () => fallback)

  onMounted(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + key)
      if (raw === null) return
      state.value = (typeof fallback === 'boolean' ? raw === 'true' : raw) as T
    } catch {
      /* private mode, or storage disabled: the default stands */
    }

    watch(state, (value) => {
      try {
        localStorage.setItem(STORAGE_PREFIX + key, String(value))
      } catch {
        /* nothing to do: the preference simply will not survive a reload */
      }
    })
  })

  return state
}

/** Which editor scheme the file toolbar links to. */
export const useIdeTarget = () => persisted<string>('ide', DEFAULT_IDE)

/** Side-by-side by default; unified is the escape hatch for narrow screens. */
export const useDiffMode = () => persisted<DiffMode>('diff-mode', 'split')

/** The Gemini chat column, open by default. */
export const useChatOpen = () => persisted<boolean>('chat-open', true)
