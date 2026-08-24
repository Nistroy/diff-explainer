<script setup lang="ts">
import type { Annotation, GlossaryEntry } from '~~/lib/types.ts'

/**
 * A Gemini note, inlined under the diff line it explains.
 *
 * It spans both columns on purpose: a note is prose, and prose in a half-width
 * gutter is unreadable. The side it refers to is stated in the label instead.
 */
defineProps<{
  note: Annotation
  side?: 'left' | 'right' | 'both'
  glossary?: GlossaryEntry[]
}>()

const tone = (severity?: string) =>
  severity === 'warning'
    ? 'border-l-warn bg-warn/8'
    : severity === 'key'
      ? 'border-l-gemini bg-gemini-soft'
      : 'border-l-ink-700 bg-ink-850'

const SIDE_LABEL: Record<string, string> = {
  left: 'sur la ligne supprimée',
  right: 'sur la ligne ajoutée',
  both: 'sur cette ligne',
}
</script>

<template>
  <div class="my-1 px-3">
    <div
      class="rounded-r-md border-l-2 px-3 py-2 text-[13.5px] leading-relaxed text-ink-100"
      :class="tone(note.severity)"
    >
      <p class="mb-1 flex items-center gap-1.5 text-[10.5px] uppercase tracking-wide">
        <span :class="note.severity === 'warning' ? 'text-warn' : 'text-gemini'">
          {{ note.severity === 'warning' ? '⚠️ Attention' : '💡 Note Gemini' }}
        </span>
        <span v-if="side" class="text-ink-600">— {{ SIDE_LABEL[side] }}</span>
      </p>
      <GlossText :text="note.note" :glossary="glossary" />
    </div>
  </div>
</template>
