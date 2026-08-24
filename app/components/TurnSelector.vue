<script setup lang="ts">
import type { TurnView } from '~~/lib/types.ts'

/**
 * Horizontal strip of the session's turns, newest last.
 *
 * The redesign shows one turn at a time; this is how a reader moves between
 * them. Labels stay in plain language — "changement 3", never "tour 3" — and
 * each chip carries enough signal (files touched, failures, status) to pick the
 * right one without opening it.
 */
const props = defineProps<{ turns: TurnView[]; selected: number | null }>()
defineEmits<{ select: [index: number] }>()

const strip = ref<HTMLElement | null>(null)

/** A session that keeps running appends turns; follow them. */
watch(
  () => props.selected,
  async () => {
    await nextTick()
    strip.value?.querySelector('[data-selected="true"]')?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    })
  },
)

const STATUS_DOT: Record<string, string> = {
  pending: 'bg-warn',
  error: 'bg-del',
  observed: 'bg-ink-700',
  done: 'bg-add',
}
</script>

<template>
  <nav
    ref="strip"
    class="flex shrink-0 gap-1.5 overflow-x-auto border-b border-ink-800 bg-ink-900/60 px-4 py-2"
    aria-label="Changements de la discussion"
  >
    <button
      v-for="turn in turns"
      :key="turn.index"
      type="button"
      :data-selected="turn.index === selected"
      :aria-current="turn.index === selected"
      class="flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors"
      :class="
        turn.index === selected
          ? 'border-accent/50 bg-accent-soft'
          : 'border-ink-800 hover:border-ink-700 hover:bg-ink-850'
      "
      @click="$emit('select', turn.index)"
    >
      <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="STATUS_DOT[turn.status]" />
      <span class="min-w-0">
        <span
          class="block text-[11.5px] font-medium"
          :class="turn.index === selected ? 'text-ink-100' : 'text-ink-400'"
        >changement {{ turn.index }}</span>
        <span class="block whitespace-nowrap font-mono text-[10px] text-ink-600">
          {{ turn.stat.length }} fichier{{ turn.stat.length > 1 ? 's' : '' }}
          <span v-if="turn.actionFailures" class="text-del">· {{ turn.actionFailures }} échec</span>
        </span>
      </span>
    </button>
  </nav>
</template>
