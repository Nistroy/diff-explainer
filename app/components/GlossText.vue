<script setup lang="ts">
import { splitGlossaryTerms } from '~~/lib/render.ts'
import { parseInline, type InlineSegment } from '~~/lib/markdown.ts'
import type { GlossaryEntry } from '~~/lib/types.ts'

/**
 * Renders a sentence where every jargon term reveals its definition in place.
 *
 * The definition appears next to the word rather than in a section further
 * down: the point is to never make the reader leave the line being explained.
 *
 * Inline code and bold are honoured, because the model writes them; nothing is
 * ever injected as HTML.
 */
const props = defineProps<{
  text?: string | null
  /** Pre-parsed inline segments, when the caller already tokenised the line. */
  inline?: InlineSegment[]
  glossary?: GlossaryEntry[]
}>()

/** Flattens to a list of renderable pieces, glossary terms included. */
const pieces = computed(() => {
  const inline = props.inline ?? parseInline(String(props.text ?? ''))

  return inline.flatMap((segment) => {
    if (segment.type !== 'text') return [segment]
    return splitGlossaryTerms(segment.text, props.glossary).map((part) =>
      part.type === 'term'
        ? { type: 'term' as const, text: part.text, definition: part.definition }
        : { type: 'text' as const, text: part.text },
    )
  })
})

const open = ref<number | null>(null)
const toggle = (index: number) => {
  open.value = open.value === index ? null : index
}
</script>

<template>
  <span>
    <template v-for="(piece, index) in pieces" :key="index">
      <template v-if="piece.type === 'text'">{{ piece.text }}</template>

      <strong v-else-if="piece.type === 'strong'" class="font-semibold text-ink-100">{{
        piece.text
      }}</strong>

      <code
        v-else-if="piece.type === 'code'"
        class="rounded bg-ink-950 px-1 py-0.5 font-mono text-[0.9em] text-ink-100"
        >{{ piece.text }}</code
      >

      <span v-else class="relative inline-block">
        <button
          type="button"
          class="cursor-help rounded-sm decoration-dotted decoration-1 underline-offset-4 transition-colors"
          :class="
            open === index
              ? 'bg-accent-soft text-ink-100 underline'
              : 'text-accent underline hover:bg-accent-soft'
          "
          :aria-expanded="open === index"
          @click="toggle(index)"
        >{{ piece.text }}</button>

        <span
          v-if="open === index"
          class="absolute left-0 top-full z-20 mt-1.5 block w-72 rounded-lg border border-ink-700 bg-ink-850 px-3 py-2.5 text-[13px] font-normal not-italic leading-relaxed text-ink-300 shadow-xl"
        >
          <span class="mb-1 block font-mono text-[11px] uppercase tracking-wide text-accent">
            {{ piece.text }}
          </span>
          {{ piece.definition }}
        </span>
      </span>
    </template>
  </span>
</template>
