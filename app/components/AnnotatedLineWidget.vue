<script setup lang="ts">
import type { Annotation, GlossaryEntry } from '~~/lib/types.ts'

/**
 * A Gemini note, inlined under the diff line it explains.
 *
 * This is the one thing the product exists to show, so it is drawn as a card
 * laid over the code rather than as a tinted diff row: a solid background that
 * none of the diff tones use, a full-strength severity bar, and a notch
 * pointing back at the line above. Severity lives in the bar and the label, not
 * in the background — an `info` note used to be `ink-850` on `ink-850`, which
 * made the most common severity the least visible one.
 *
 * It spans both columns on purpose: prose in a half-width gutter is unreadable.
 * The side it refers to is stated in the label instead.
 */
const props = defineProps<{
  note: Annotation
  side?: 'left' | 'right' | 'both'
  glossary?: GlossaryEntry[]
  /** Global diff line number of the anchor, so navigation can scroll here. */
  anchor?: number
  /** Left offset that lines the card up with the code column of its view. */
  indent?: string
}>()

const warning = computed(() => props.note.severity === 'warning')

const bar = computed(() =>
  warning.value ? 'border-l-warn' : props.note.severity === 'key' ? 'border-l-gemini' : 'border-l-accent',
)

const label = computed(() =>
  warning.value ? 'text-warn' : props.note.severity === 'key' ? 'text-gemini' : 'text-accent',
)

const SIDE_LABEL: Record<string, string> = {
  left: 'sur la ligne supprimée',
  right: 'sur la ligne ajoutée',
  both: 'sur cette ligne',
}
</script>

<template>
  <div
    :id="anchor ? `note-${anchor}` : undefined"
    class="scroll-mt-24 py-1.5 pr-3"
    :style="{ paddingLeft: indent ?? '4.25rem' }"
  >
    <div
      class="relative rounded-r-lg rounded-bl-lg border-l-[3px] bg-ink-850 py-2.5 pl-3.5 pr-4 shadow-md shadow-black/25"
      :class="bar"
    >
      <!-- Points back at the line this note explains. -->
      <span
        class="absolute -top-1 left-3 h-2 w-2 rotate-45 bg-ink-850"
        aria-hidden="true"
      />

      <p class="mb-1 flex flex-wrap items-baseline gap-x-2">
        <span class="text-[11px] font-semibold uppercase tracking-wide" :class="label">
          {{ warning ? '⚠️ Attention' : '✨ Gemini' }}
        </span>
        <span v-if="side" class="text-[10.5px] text-ink-500">{{ SIDE_LABEL[side] }}</span>
      </p>

      <div
        class="font-sans text-[13.5px] leading-relaxed whitespace-normal text-ink-100"
      >
        <GlossText :text="note.note" :glossary="glossary" />
      </div>
    </div>
  </div>
</template>
