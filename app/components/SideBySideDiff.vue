<script setup lang="ts">
import { toSideBySide } from '~~/lib/sidebyside.ts'
import type { DiffFile, DiffLine, GlossaryEntry } from '~~/lib/types.ts'

/**
 * One file, before on the left and after on the right.
 *
 * Both sides live in a single CSS grid rather than in two scrollable panes:
 * a row's two cells are laid out together, so the columns are aligned by
 * construction and cannot drift apart — no scroll synchronisation to write, and
 * none to get wrong. Long lines wrap instead of scrolling sideways, which keeps
 * the note widgets, spanning the full width, readable underneath.
 */
const props = defineProps<{ file: DiffFile; glossary?: GlossaryEntry[] }>()

const hunks = computed(() => toSideBySide(props.file))

/**
 * Every class a code cell needs, in one string.
 *
 * Deliberately not split between a "tone" and a "marker colour": two competing
 * `text-*` utilities on the same element resolve by CSS source order, not by
 * the order they are written in the class attribute, so the marker used to pick
 * up whichever colour Tailwind happened to emit last.
 */
function cellTone(line: DiffLine | null): string {
  if (!line) return 'diff-void'
  if (line.type === 'add') return 'bg-add-bg text-ink-100'
  if (line.type === 'del') return 'bg-del-bg text-ink-300'
  return 'text-ink-400'
}

/** A solid bar on the annotated line, so the note below has a visible owner. */
function annotatedTone(line: DiffLine | null): string {
  if (!line?.highlight) return ''
  return line.severity === 'warning'
    ? 'shadow-[inset_3px_0_0_var(--color-warn)]'
    : 'shadow-[inset_3px_0_0_var(--color-gemini)]'
}

function gutterTone(line: DiffLine | null): string {
  if (!line) return 'diff-void'
  if (!line.highlight) return 'text-ink-700'
  return line.severity === 'warning' ? 'text-warn' : 'text-gemini'
}

/** Splits `@@ -10,4 +10,5 @@` into the range that belongs to each side. */
function ranges(header: string): [string, string] {
  const match = /^@@ (\S+) (\S+) @@/.exec(header)
  return match ? [match[1]!, match[2]!] : [header, '']
}
</script>

<template>
  <div class="overflow-hidden rounded-lg border border-ink-800 bg-ink-950">
    <!-- Column headers -->
    <div
      class="grid grid-cols-2 border-b border-ink-800 bg-ink-900 text-[11px] font-medium uppercase tracking-wide text-ink-400"
    >
      <span class="border-r border-ink-800 px-3 py-1.5">Avant ce tour</span>
      <span class="px-3 py-1.5">Après ce tour</span>
    </div>

    <p v-if="file.binary" class="px-4 py-4 text-[13px] text-ink-400">
      Fichier binaire : son contenu n'est pas affichable.
    </p>

    <div v-for="hunk in hunks" v-else :key="hunk.n" class="border-b border-ink-800 last:border-b-0">
      <div class="split-grid font-mono text-[12.5px] leading-[1.65]">
        <!-- Hunk header, restated per side so each column stays self-explanatory -->
        <div
          class="split-half flex items-baseline gap-2 border-r border-ink-800 bg-ink-900/70 px-3 py-1 text-[11px] text-ink-400"
        >
          <span>{{ ranges(hunk.header)[0] }}</span>
        </div>
        <div
          class="split-half flex items-baseline gap-2 bg-ink-900/70 px-3 py-1 text-[11px] text-ink-400"
        >
          <span>{{ ranges(hunk.header)[1] }}</span>
          <span v-if="hunk.context" class="truncate text-ink-500">{{ hunk.context }}</span>
        </div>

        <AnnotatedLineWidget
          v-if="hunk.noteAfter"
          class="split-full"
          :note="hunk.noteAfter"
          :anchor="hunk.n"
          :glossary="glossary"
        />

        <template v-for="(row, i) in hunk.rows">
          <template v-if="row.kind === 'code'" :key="`c${hunk.n}-${i}`">
            <!-- Left: before -->
            <span
              class="select-none pr-2 text-right"
              :class="[cellTone(row.left), gutterTone(row.left), annotatedTone(row.left)]"
            >{{ row.left?.oldNo ?? '' }}</span>
            <span
              class="select-none text-center font-semibold"
              :class="[cellTone(row.left), row.left?.type === 'del' ? 'text-del' : '']"
            >{{ row.left?.type === 'del' ? '−' : '' }}</span>
            <span
              class="whitespace-pre-wrap break-words border-r border-ink-800 pr-3"
              :class="cellTone(row.left)"
            >{{ row.left?.text ?? '' }}</span>

            <!-- Right: after -->
            <span
              class="select-none pr-2 text-right"
              :class="[cellTone(row.right), gutterTone(row.right), annotatedTone(row.right)]"
            >{{ row.right?.newNo ?? '' }}</span>
            <span
              class="select-none text-center font-semibold"
              :class="[cellTone(row.right), row.right?.type === 'add' ? 'text-add' : '']"
            >{{ row.right?.type === 'add' ? '+' : '' }}</span>
            <span
              class="whitespace-pre-wrap break-words pr-3"
              :class="cellTone(row.right)"
            >{{ row.right?.text ?? '' }}</span>
          </template>

          <AnnotatedLineWidget
            v-else-if="row.kind === 'note'"
            :key="`n${row.n}`"
            class="split-full"
            :note="row.note"
            :side="row.side"
            :anchor="row.n"
            :glossary="glossary"
          />

          <span
            v-else
            :key="`m${row.n}`"
            class="split-full px-3 py-0.5 text-[11px] text-ink-600"
          >{{ row.text }}</span>
        </template>
      </div>
    </div>
  </div>
</template>
