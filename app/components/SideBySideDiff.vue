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

const cellTone = (line: DiffLine | null, side: 'left' | 'right') => {
  if (!line) return 'bg-ink-950/40'
  if (line.type === 'add') return 'bg-add-bg text-ink-100'
  if (line.type === 'del') return 'bg-del-bg text-ink-300'
  // A context line reads as background on both sides.
  return side === 'left' ? 'text-ink-500' : 'text-ink-500'
}

const marker = (line: DiffLine | null) =>
  !line ? '' : line.type === 'add' ? '+' : line.type === 'del' ? '−' : ''
</script>

<template>
  <div class="overflow-hidden rounded-lg border border-ink-800 bg-ink-950">
    <!-- Column headers -->
    <div
      class="grid grid-cols-2 border-b border-ink-800 bg-ink-900 text-[11px] uppercase tracking-wide text-ink-500"
    >
      <span class="border-r border-ink-800 px-3 py-1.5">Avant ce tour</span>
      <span class="px-3 py-1.5">Après ce tour</span>
    </div>

    <p v-if="file.binary" class="px-4 py-4 text-[13px] text-ink-500">
      Fichier binaire : son contenu n'est pas affichable.
    </p>

    <div v-for="hunk in hunks" v-else :key="hunk.n" class="border-b border-ink-800 last:border-b-0">
      <div class="split-grid font-mono text-[12.5px] leading-[1.65]">
        <!-- Hunk header -->
        <div
          class="split-full flex items-baseline gap-2 bg-ink-900/60 px-3 py-1 text-[11px] text-ink-600"
        >
          <span>{{ hunk.header.split('@@')[1] ? `@@${hunk.header.split('@@')[1]}@@` : hunk.header }}</span>
          <span v-if="hunk.context" class="truncate">{{ hunk.context }}</span>
        </div>

        <AnnotatedLineWidget
          v-if="hunk.noteAfter"
          class="split-full"
          :note="hunk.noteAfter"
          :glossary="glossary"
        />

        <template v-for="(row, i) in hunk.rows">
          <template v-if="row.kind === 'code'" :key="`c${hunk.n}-${i}`">
            <!-- Left: before -->
            <span
              class="select-none border-r border-ink-900 pr-2 text-right text-ink-700"
              :class="cellTone(row.left, 'left')"
            >{{ row.left?.oldNo ?? '' }}</span>
            <span
              class="select-none text-center text-del"
              :class="cellTone(row.left, 'left')"
            >{{ row.left?.type === 'del' ? marker(row.left) : '' }}</span>
            <span
              class="whitespace-pre-wrap break-words border-r border-ink-800 pr-3"
              :class="[
                cellTone(row.left, 'left'),
                row.left?.highlight ? 'ring-1 ring-inset ring-gemini/30' : '',
              ]"
            >{{ row.left?.text ?? '' }}</span>

            <!-- Right: after -->
            <span
              class="select-none border-r border-ink-900 pr-2 text-right text-ink-700"
              :class="cellTone(row.right, 'right')"
            >{{ row.right?.newNo ?? '' }}</span>
            <span
              class="select-none text-center text-add"
              :class="cellTone(row.right, 'right')"
            >{{ row.right?.type === 'add' ? marker(row.right) : '' }}</span>
            <span
              class="whitespace-pre-wrap break-words pr-3"
              :class="[
                cellTone(row.right, 'right'),
                row.right?.highlight ? 'ring-1 ring-inset ring-gemini/30' : '',
              ]"
            >{{ row.right?.text ?? '' }}</span>
          </template>

          <AnnotatedLineWidget
            v-else-if="row.kind === 'note'"
            :key="`n${row.n}`"
            class="split-full"
            :note="row.note"
            :side="row.side"
            :glossary="glossary"
          />

          <span
            v-else
            :key="`m${row.n}`"
            class="split-full px-3 py-0.5 text-[11px] text-ink-700"
          >{{ row.text }}</span>
        </template>
      </div>
    </div>
  </div>
</template>
