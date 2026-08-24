<script setup lang="ts">
import type { FileChange } from '~~/lib/changes.ts'

/**
 * Source-control pane: every file the turn touched, one line each.
 *
 * Selecting a file is the only navigation in the diff view — the centre panel
 * shows one file at a time, which is the whole point of the redesign.
 */
const props = defineProps<{
  changes: FileChange[]
  selected: string | null
  /** Shown when there is nothing to list; the caller knows why. */
  emptyLabel?: string
}>()
defineEmits<{ select: [path: string] }>()

const filter = ref('')

const visible = computed(() => {
  const needle = filter.value.trim().toLowerCase()
  if (!needle) return props.changes
  return props.changes.filter((c) => c.path.toLowerCase().includes(needle))
})

/** Green for a creation, red for a removal, blue for everything else. */
const badgeTone = (badge: string) =>
  badge === 'A'
    ? 'bg-add-bg text-add'
    : badge === 'D'
      ? 'bg-del-bg text-del'
      : 'bg-accent-soft text-accent'
</script>

<template>
  <aside class="flex w-64 shrink-0 flex-col border-r border-ink-800 bg-ink-900">
    <header class="border-b border-ink-800 px-3 py-2.5">
      <h3 class="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
        📂 Fichiers modifiés
      </h3>
      <input
        v-if="changes.length > 6"
        v-model="filter"
        type="search"
        placeholder="Filtrer…"
        class="mt-2 w-full rounded-md border border-ink-800 bg-ink-950 px-2 py-1 text-[12px] text-ink-100 outline-none placeholder:text-ink-700 focus:border-accent"
      >
    </header>

    <ul class="min-h-0 flex-1 list-none overflow-y-auto py-1">
      <li v-if="!changes.length" class="px-3 py-3 text-[12px] leading-relaxed text-ink-400">
        {{ emptyLabel || "Ce tour n'a modifié aucun fichier." }}
      </li>
      <li v-else-if="!visible.length" class="px-3 py-3 text-[12px] text-ink-400">
        Aucun fichier ne correspond.
      </li>

      <li v-for="change in visible" :key="change.path">
        <button
          type="button"
          class="flex w-full items-center gap-2 border-l-2 px-2.5 py-1.5 text-left transition-colors"
          :class="
            change.path === selected
              ? 'border-l-accent bg-ink-850'
              : 'border-l-transparent hover:bg-ink-850/60'
          "
          :title="change.path"
          :aria-current="change.path === selected ? 'true' : undefined"
          @click="$emit('select', change.path)"
        >
          <span
            class="w-4 shrink-0 rounded text-center font-mono text-[10px] font-semibold leading-4"
            :class="badgeTone(change.badge)"
          >{{ change.badge }}</span>

          <span class="min-w-0 flex-1">
            <span class="block truncate font-mono text-[12px] text-ink-100">{{ change.name }}</span>
            <span v-if="change.dir" class="block truncate font-mono text-[10.5px] text-ink-500">
              {{ change.dir }}
            </span>
          </span>

          <span class="shrink-0 text-right">
            <span class="block font-mono text-[10.5px] leading-tight">
              <span v-if="change.added" class="text-add">+{{ change.added }}</span>
              <span v-if="change.removed" class="ml-1 text-del">−{{ change.removed }}</span>
            </span>
            <span
              v-if="change.annotations"
              class="mt-0.5 inline-block rounded-full bg-gemini-soft px-1.5 text-[10px] font-medium leading-4 text-gemini"
              :title="`${change.annotations} explication${change.annotations > 1 ? 's' : ''} de Gemini`"
            >✨ {{ change.annotations }}</span>
          </span>
        </button>
      </li>
    </ul>
  </aside>
</template>
