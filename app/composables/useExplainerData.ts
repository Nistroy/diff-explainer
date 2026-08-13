import type { Session, SessionView } from '~~/lib/types.ts'

/**
 * Live view of the store.
 *
 * The hook writes JSON files while the page is open, so both the session list
 * and the opened discussion refresh on a server-sent event rather than on a
 * timer — a turn appears as soon as Gemini has finished explaining it.
 */

/** Shared across components so the drawer and the page issue one request. */
export function useSessions() {
  return useFetch<{ sessions: Session[] }>('/api/sessions', {
    key: 'sessions',
    default: () => ({ sessions: [] }),
  })
}

export function useSessionView(id: MaybeRefOrGetter<string>) {
  return useFetch<SessionView>(() => `/api/sessions/${toValue(id)}`, {
    key: () => `session-${toValue(id)}`,
    default: () => ({ session: null as unknown as Session, turns: [] }),
  })
}

/**
 * Subscribes to store changes for as long as the component lives.
 * `onChange` is debounced server-side already; here it simply triggers refetches.
 */
export function useStoreStream(onChange: () => void) {
  onMounted(() => {
    const source = new EventSource('/api/stream')
    source.addEventListener('changed', onChange)
    onBeforeUnmount(() => source.close())
  })
}

/** "il y a 4 min" — relative time, refreshed on render. */
export function formatRelative(iso?: string): string {
  if (!iso) return ''
  const delta = Date.now() - new Date(iso).getTime()
  const minutes = Math.round(delta / 60_000)
  if (minutes < 1) return "à l'instant"
  if (minutes < 60) return `il y a ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `il y a ${hours} h`
  const days = Math.round(hours / 24)
  return days === 1 ? 'hier' : `il y a ${days} j`
}

export async function deleteSessionApi(id: string): Promise<boolean> {
  try {
    await $fetch(`/api/sessions/${id}`, { method: 'DELETE' })
    return true
  } catch (err) {
    console.error('Erreur lors de la suppression de la session:', err)
    return false
  }
}
