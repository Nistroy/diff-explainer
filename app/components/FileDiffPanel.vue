<script setup lang="ts">
import { noteAnchors } from '~~/lib/changes.ts'
import { IDE_TARGETS, ideFileUrl } from '~~/lib/ide.ts'
import type { DiffFile, GlossaryEntry } from '~~/lib/types.ts'
import type { DiffMode } from '~/composables/useUiPrefs'

/**
 * The centre panel of the diff view: one file, its toolbar, its diff.
 *
 * The toolbar owns the two things a reader does to a file rather than to the
 * change — open it in the editor, and switch how it is laid out.
 */
const props = defineProps<{
  file: DiffFile
  /** Absolute repository root, used to build the editor deep link. */
  root?: string
  glossary?: GlossaryEntry[]
  mode: DiffMode
}>()

defineEmits<{ 'update:mode': [mode: DiffMode] }>()

const ideTarget = useIdeTarget()

/** Opens the editor on the first line Gemini annotated, or on the first change. */
const anchorLine = computed(() => {
  for (const hunk of props.file.hunks) {
    for (const line of hunk.lines) {
      if (line.highlight && line.newNo) return line.newNo
    }
  }
  return props.file.hunks[0]?.lines.find((l) => l.newNo)?.newNo ?? undefined
})

const ideUrl = computed(() =>
  ideFileUrl(props.root, props.file.path, ideTarget.value, anchorLine.value),
)

const ideLabel = computed(
  () => IDE_TARGETS.find((t) => t.id === ideTarget.value)?.label ?? ideTarget.value,
)

/* -------------------------------------------------------------------------- */
/* Walking the explanations                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The sidebar promises "4 explanations"; without a way to step through them a
 * reader has to scroll the whole file hunting for tinted rows. This makes the
 * promise navigable.
 */
const anchors = computed(() => noteAnchors(props.file))
const cursor = ref(-1)

watch(
  () => props.file.path,
  () => {
    cursor.value = -1
  },
)

defineExpose({ jump })

function jump(delta: number) {
  if (!anchors.value.length) return
  const next = (cursor.value + delta + anchors.value.length) % anchors.value.length
  cursor.value = next

  const target = document.getElementById(`note-${anchors.value[next]}`)
  if (!target) return
  target.scrollIntoView({ block: 'center', behavior: 'smooth' })
  target.classList.remove('note-flash')
  // Restart the animation even when the same note is targeted twice.
  void target.offsetWidth
  target.classList.add('note-flash')
}
</script>

<template>
  <div class="min-w-0">
    <!-- Toolbar -->
    <div
      class="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-ink-800 bg-ink-950/95 px-4 py-2.5 backdrop-blur"
    >
      <span class="text-[13px]" aria-hidden="true">📄</span>
      <span class="min-w-0 flex-1 truncate font-mono text-[12.5px] text-ink-100"
        :title="file.path ?? ''">
        {{ file.path }}
      </span>

      <!-- Step through Gemini's notes -->
      <div
        v-if="anchors.length"
        class="flex shrink-0 items-center gap-1 rounded-md border border-gemini/30 bg-gemini-soft pl-2"
      >
        <span class="text-[11px] font-medium text-gemini">
          ✨ {{ anchors.length }} note{{ anchors.length > 1 ? 's' : '' }}
        </span>
        <button
          type="button"
          class="px-1.5 py-1 text-[11px] text-gemini transition-opacity hover:opacity-70"
          title="Explication précédente"
          @click="jump(-1)"
        >‹</button>
        <button
          type="button"
          class="pr-2 pl-1.5 py-1 text-[11px] text-gemini transition-opacity hover:opacity-70"
          title="Explication suivante"
          @click="jump(1)"
        >›</button>
      </div>

      <!-- Split / unified -->
      <div class="flex shrink-0 overflow-hidden rounded-md border border-ink-800">
        <button
          v-for="option in (['split', 'unified'] as DiffMode[])"
          :key="option"
          type="button"
          class="px-2.5 py-1 text-[11px] transition-colors"
          :class="mode === option ? 'bg-ink-800 text-ink-100' : 'text-ink-500 hover:text-ink-300'"
          @click="$emit('update:mode', option)"
        >
          {{ option === 'split' ? 'Côte à côte' : 'Ligne par ligne' }}
        </button>
      </div>

      <select
        v-model="ideTarget"
        class="shrink-0 rounded-md border border-ink-800 bg-ink-900 px-2 py-1 text-[11px] text-ink-400 outline-none focus:border-accent"
        title="Éditeur ciblé par le bouton d'ouverture"
      >
        <option v-for="target in IDE_TARGETS" :key="target.id" :value="target.id">
          {{ target.label }}
        </option>
      </select>

      <a
        v-if="ideUrl"
        :href="ideUrl"
        class="shrink-0 rounded-md border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent transition-colors hover:bg-accent/20"
        :title="`Ouvrir ${file.path} dans ${ideLabel}`"
      >🚀 Ouvrir dans {{ ideLabel }}</a>
    </div>

    <!-- What this file is for -->
    <p
      v-if="file.intent"
      class="border-b border-ink-800 bg-gemini-soft px-4 py-3 text-[14px] leading-relaxed text-ink-100"
    >
      <GlossText :text="file.intent" :glossary="glossary" />
    </p>

    <div class="p-4">
      <SideBySideDiff v-if="mode === 'split'" :file="file" :glossary="glossary" />
      <AnnotatedDiff v-else :file="file" :glossary="glossary" />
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
</template>
