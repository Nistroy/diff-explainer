<script setup lang="ts">
import type { DiffFile, GlossaryEntry } from '~~/lib/types.ts'

/**
 * One file of the diff, with each explanation printed directly under the line
 * it describes — the whole point of the tool. Notes are set in prose type so
 * they read as commentary, never mistaken for code.
 */
const props = defineProps<{
  file: DiffFile
  glossary?: GlossaryEntry[]
}>()

const collapsed = ref(false)

const STATUS_LABEL: Record<string, string> = {
  added: 'nouveau fichier',
  deleted: 'fichier supprimé',
  renamed: 'fichier renommé',
  modified: 'modifié',
}

const noteTone = (severity?: string) =>
  severity === 'warning'
    ? 'border-l-warn bg-warn/8 text-ink-100'
    : severity === 'key'
      ? 'border-l-accent bg-accent-soft text-ink-100'
      : 'border-l-ink-700 bg-ink-850 text-ink-300'

const lineTone = (type: string) =>
  type === 'add'
    ? 'bg-add-bg text-ink-100'
    : type === 'del'
      ? 'bg-del-bg text-ink-300'
      : 'text-ink-500'

const marker = (type: string) => (type === 'add' ? '+' : type === 'del' ? '-' : ' ')

const annotationCount = computed(() =>
  props.file.hunks.reduce((n, h) => n + h.lines.filter((l) => l.noteAfter).length, 0),
)
</script>

<template>
  <section class="surface overflow-hidden rounded-xl">
    <!-- File header -->
    <header
      class="flex items-center gap-3 border-b border-ink-800 bg-ink-850/60 px-4 py-3"
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center gap-2 text-left"
        @click="collapsed = !collapsed"
      >
        <span
          class="text-ink-500 transition-transform"
          :class="collapsed ? '-rotate-90' : ''"
          aria-hidden="true"
        >▾</span>
        <span class="truncate font-mono text-[13px] text-ink-100">{{ file.path }}</span>
      </button>

      <span
        v-if="file.status !== 'modified'"
        class="shrink-0 rounded-full border border-ink-700 px-2 py-0.5 text-[11px] text-ink-300"
      >
        {{ STATUS_LABEL[file.status] }}
      </span>
      <span v-if="annotationCount" class="shrink-0 text-[11px] text-ink-500">
        {{ annotationCount }} explication{{ annotationCount > 1 ? 's' : '' }}
      </span>
    </header>

    <div v-if="!collapsed">
      <!-- What this file is for -->
      <p v-if="file.intent" class="border-b border-ink-800 px-4 py-3 text-[14px] leading-relaxed text-ink-300">
        <GlossText :text="file.intent" :glossary="glossary" />
      </p>

      <p v-if="file.binary" class="px-4 py-3 text-[13px] text-ink-500">
        Fichier binaire : son contenu n'est pas affichable.
      </p>

      <!-- Hunks -->
      <div v-for="hunk in file.hunks" :key="hunk.n" class="border-b border-ink-800 last:border-0">
        <div
          class="flex items-baseline gap-2 bg-ink-850/40 px-4 py-1.5 font-mono text-[11px] text-ink-500"
        >
          <span>{{ hunk.header.split('@@')[1] ? `@@${hunk.header.split('@@')[1]}@@` : hunk.header }}</span>
          <span v-if="hunk.context" class="truncate not-italic text-ink-500">{{ hunk.context }}</span>
        </div>

        <template v-for="line in hunk.lines" :key="line.n">
          <!-- Code line -->
          <div
            class="flex border-l-2 font-mono text-[12.5px] leading-[1.65]"
            :class="[
              lineTone(line.type),
              line.highlight
                ? line.severity === 'warning'
                  ? 'border-l-warn'
                  : 'border-l-accent'
                : 'border-l-transparent',
            ]"
          >
            <span class="w-11 shrink-0 select-none pr-2 text-right text-ink-700">
              {{ line.oldNo ?? '' }}
            </span>
            <span class="w-11 shrink-0 select-none pr-3 text-right text-ink-700">
              {{ line.newNo ?? '' }}
            </span>
            <span
              class="w-4 shrink-0 select-none"
              :class="line.type === 'add' ? 'text-add' : line.type === 'del' ? 'text-del' : ''"
            >{{ marker(line.type) }}</span>
            <span class="whitespace-pre-wrap break-words pr-4">{{ line.text }}</span>
          </div>

          <!-- Its explanation, right here -->
          <div
            v-if="line.noteAfter"
            class="my-1 ml-[5.5rem] mr-4 rounded-r-md border-l-2 px-3 py-2 text-[13.5px] leading-relaxed"
            :class="noteTone(line.noteAfter.severity)"
          >
            <span
              v-if="line.noteAfter.severity === 'warning'"
              class="mr-1.5 font-medium text-warn"
            >Attention —</span>
            <GlossText :text="line.noteAfter.note" :glossary="glossary" />
          </div>
        </template>
      </div>

      <!-- Notes the model anchored to a line that does not exist -->
      <div v-if="file.orphanNotes?.length" class="border-t border-ink-800 px-4 py-3">
        <p class="mb-2 text-[11px] uppercase tracking-wide text-ink-500">
          Remarques non rattachées à une ligne
        </p>
        <p
          v-for="(note, i) in file.orphanNotes"
          :key="i"
          class="mb-1 text-[13.5px] leading-relaxed text-ink-300"
        >
          <GlossText :text="note.note" :glossary="glossary" />
        </p>
      </div>
    </div>
  </section>
</template>
