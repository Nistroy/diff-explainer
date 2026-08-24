<script setup lang="ts">
import type { DiffFile, GlossaryEntry } from '~~/lib/types.ts'

/**
 * Unified rendering of one file: the classic single column of `+`/`-` lines,
 * each explanation printed directly under the line it describes.
 *
 * The escape hatch from `SideBySideDiff` — on a narrow screen two columns of
 * wrapped code are worse than one. Path, intent and orphan notes are the
 * surrounding panel's business, so this component draws the hunks and nothing
 * else, exactly like its split-view counterpart.
 */
defineProps<{
  file: DiffFile
  glossary?: GlossaryEntry[]
}>()

const lineTone = (type: string) =>
  type === 'add'
    ? 'bg-add-bg text-ink-100'
    : type === 'del'
      ? 'bg-del-bg text-ink-300'
      : 'text-ink-400'

const marker = (type: string) => (type === 'add' ? '+' : type === 'del' ? '−' : ' ')
</script>

<template>
  <div class="overflow-hidden rounded-lg border border-ink-800 bg-ink-950">
    <p v-if="file.binary" class="px-4 py-4 text-[13px] text-ink-500">
      Fichier binaire : son contenu n'est pas affichable.
    </p>

    <div v-for="hunk in file.hunks" v-else :key="hunk.n" class="border-b border-ink-800 last:border-0">
      <div
        class="flex items-baseline gap-2 bg-ink-900/70 px-4 py-1 font-mono text-[11px] text-ink-400"
      >
        <span>{{ hunk.header.split('@@')[1] ? `@@${hunk.header.split('@@')[1]}@@` : hunk.header }}</span>
        <span v-if="hunk.context" class="truncate text-ink-500">{{ hunk.context }}</span>
      </div>

      <AnnotatedLineWidget
        v-if="hunk.noteAfter"
        :note="hunk.noteAfter"
        :anchor="hunk.n"
        indent="6.5rem"
        :glossary="glossary"
      />

      <template v-for="line in hunk.lines" :key="line.n">
        <div
          class="flex border-l-2 font-mono text-[12.5px] leading-[1.65]"
          :class="[
            lineTone(line.type),
            line.highlight
              ? line.severity === 'warning'
                ? 'border-l-warn'
                : 'border-l-gemini'
              : 'border-l-transparent',
          ]"
        >
          <span
            class="w-11 shrink-0 select-none pr-2 text-right"
            :class="
              line.highlight
                ? line.severity === 'warning'
                  ? 'text-warn'
                  : 'text-gemini'
                : 'text-ink-700'
            "
          >{{ line.oldNo ?? '' }}</span>
          <span
            class="w-11 shrink-0 select-none pr-3 text-right"
            :class="
              line.highlight
                ? line.severity === 'warning'
                  ? 'text-warn'
                  : 'text-gemini'
                : 'text-ink-700'
            "
          >{{ line.newNo ?? '' }}</span>
          <span
            class="w-4 shrink-0 select-none"
            :class="line.type === 'add' ? 'text-add' : line.type === 'del' ? 'text-del' : ''"
          >{{ marker(line.type) }}</span>
          <span class="whitespace-pre-wrap break-words pr-4">{{ line.text }}</span>
        </div>

        <AnnotatedLineWidget
          v-if="line.noteAfter"
          :note="line.noteAfter"
          :side="line.type === 'del' ? 'left' : line.type === 'add' ? 'right' : 'both'"
          :anchor="line.n"
          indent="6.5rem"
          :glossary="glossary"
        />
      </template>
    </div>
  </div>
</template>
