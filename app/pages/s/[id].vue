<script setup lang="ts">
/**
 * One discussion, laid out like an IDE.
 *
 * A discussion is a sequence of turns, and a turn is what owns files — so the
 * page shows one turn at a time rather than stacking every turn's diff. Two
 * tabs split the two questions a reader has: "what changed" (the files, and
 * Gemini's notes next to the lines they explain) and "how did it get there"
 * (the three actors, as the conversation they were). Gemini's global narration
 * lives only in the second tab, so the diff view stays code-first. The Gemini
 * chat keeps its column, foldable when the diff needs room.
 */
import { fileChanges } from '~~/lib/changes.ts'

type Tab = 'diff' | 'story'

const route = useRoute()
const id = computed(() => String(route.params.id))

const { data, refresh } = await useSessionView(id)
useStoreStream(refresh)

const session = computed(() => data.value?.session)
const turns = computed(() => data.value?.turns ?? [])
const chatReady = computed(() => Boolean(session.value?.agyConversationId))

const tab = ref<Tab>('diff')
const diffMode = useDiffMode()
const chatOpen = useChatOpen()

/* -------------------------------------------------------------------------- */
/* Turn selection                                                             */
/* -------------------------------------------------------------------------- */

const selectedTurnIndex = ref<number | null>(null)

const selectedTurn = computed(
  () => turns.value.find((t) => t.index === selectedTurnIndex.value) ?? null,
)

/** Follows the newest turn until the reader picks one, then stays put. */
watch(
  turns,
  (list) => {
    if (!list.length) {
      selectedTurnIndex.value = null
      return
    }
    const stillThere = list.some((t) => t.index === selectedTurnIndex.value)
    if (!stillThere) selectedTurnIndex.value = list[list.length - 1]!.index
  },
  { immediate: true },
)

/* -------------------------------------------------------------------------- */
/* File selection                                                             */
/* -------------------------------------------------------------------------- */

const changes = computed(() =>
  selectedTurn.value ? fileChanges(selectedTurn.value.files, selectedTurn.value.stat) : [],
)

const selectedPath = ref<string | null>(null)

const selectedFile = computed(
  () => selectedTurn.value?.files.find((f) => f.path === selectedPath.value) ?? null,
)

/** Opens the most annotated file of the turn — the one worth reading first. */
watch(
  changes,
  (list) => {
    if (list.some((c) => c.path === selectedPath.value)) return
    const best = [...list].sort((a, b) => b.annotations - a.annotations)[0]
    selectedPath.value = best?.path ?? null
  },
  { immediate: true },
)

const glossary = computed(() => selectedTurn.value?.explanation?.glossary ?? [])

/* -------------------------------------------------------------------------- */
/* Keyboard                                                                   */
/* -------------------------------------------------------------------------- */

const helpOpen = ref(false)
const diffPanel = ref<{ jump: (delta: number) => void } | null>(null)
const chatFocusRequest = useChatFocusRequest()

/** Steps through a list by offset, stopping at both ends rather than wrapping. */
function step<T>(list: T[], current: T | null, delta: number): T | null {
  if (!list.length) return null
  const at = current === null ? -1 : list.indexOf(current)
  const next = Math.min(Math.max(at + delta, 0), list.length - 1)
  return list[next] ?? null
}

/** File and note shortcuts only mean something on the diff tab, so they open it. */
function onDiffTab(run: () => void) {
  tab.value = 'diff'
  run()
}

useShortcuts({
  'file-next': () =>
    onDiffTab(() => {
      selectedPath.value = step(changes.value.map((c) => c.path), selectedPath.value, 1)
    }),
  'file-prev': () =>
    onDiffTab(() => {
      selectedPath.value = step(changes.value.map((c) => c.path), selectedPath.value, -1)
    }),
  'note-next': () => onDiffTab(() => nextTick(() => diffPanel.value?.jump(1))),
  'note-prev': () => onDiffTab(() => nextTick(() => diffPanel.value?.jump(-1))),
  'turn-next': () => {
    selectedTurnIndex.value = step(turns.value.map((t) => t.index), selectedTurnIndex.value, 1)
  },
  'turn-prev': () => {
    selectedTurnIndex.value = step(turns.value.map((t) => t.index), selectedTurnIndex.value, -1)
  },
  'tab-toggle': () => {
    tab.value = tab.value === 'diff' ? 'story' : 'diff'
  },
  'toggle-mode': () => {
    diffMode.value = diffMode.value === 'split' ? 'unified' : 'split'
  },
  'toggle-chat': () => {
    chatOpen.value = !chatOpen.value
  },
  'focus-chat': async () => {
    chatOpen.value = true
    await nextTick()
    chatFocusRequest.value += 1
  },
  help: () => {
    helpOpen.value = !helpOpen.value
  },
  escape: () => {
    if (helpOpen.value) {
      helpOpen.value = false
      return
    }
    ;(document.activeElement as HTMLElement | null)?.blur()
  },
})

/** Scroll position is per-pane, so a new file used to open half-way down. */
const diffPane = ref<HTMLElement | null>(null)
watch([selectedPath, selectedTurnIndex], () => {
  if (diffPane.value) diffPane.value.scrollTop = 0
})

/**
 * Why the diff view has nothing to show, when it has nothing to show.
 * The narration moved to the activity tab, but a turn still owes the reader a
 * reason for an empty file list — an empty sidebar alone would look like a bug.
 */
const diffNotice = computed(() => {
  const turn = selectedTurn.value
  if (!turn || changes.value.length) return null
  if (turn.status === 'pending') return 'Gemini est en train de lire ce changement…'
  if (turn.status === 'error') return `L'explication n'a pas pu être générée : ${turn.error ?? ''}`
  return "Ce tour n'a modifié aucun fichier."
})

async function onDelete() {
  if (!confirm('Voulez-vous vraiment supprimer cette conversation ?')) return
  if (await deleteSessionApi(id.value)) await navigateTo('/')
}
</script>

<template>
  <div class="flex h-full">
    <div class="flex min-w-0 flex-1 flex-col">
      <!-- Session header -->
      <header
        class="flex shrink-0 items-center justify-between gap-4 border-b border-ink-800 bg-ink-950/90 px-6 py-4 backdrop-blur"
      >
        <div class="min-w-0">
          <h1 class="truncate text-[15px] font-semibold leading-snug text-ink-100">
            {{ session?.title || 'Discussion' }}
          </h1>
          <p class="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-ink-500">
            <span v-if="session?.project" class="font-mono">{{ session.project }}</span>
            <span v-if="session?.branch" class="font-mono">{{ session.branch }}</span>
            <span>{{ turns.length }} changement{{ turns.length > 1 ? 's' : '' }}</span>
            <span>{{ formatRelative(session?.updatedAt) }}</span>
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <button
            type="button"
            class="rounded-lg border border-ink-800 bg-ink-900 px-2.5 py-1.5 text-[12px] text-ink-400 transition-colors hover:text-ink-100"
            title="Raccourcis clavier (?)"
            @click="helpOpen = true"
          >
            ⌨
          </button>

          <button
            type="button"
            class="rounded-lg border border-ink-800 bg-ink-900 px-3 py-1.5 text-[12px] text-ink-400 transition-colors hover:text-ink-100"
            :title="chatOpen ? 'Masquer les questions (c)' : 'Afficher les questions (c)'"
            @click="chatOpen = !chatOpen"
          >
            💬 {{ chatOpen ? 'Masquer' : 'Questions' }}
          </button>

          <button
            type="button"
            title="Supprimer la conversation"
            class="rounded-lg border border-ink-800 bg-ink-900 px-3 py-1.5 text-[12px] font-medium text-ink-400 transition-colors hover:border-del/40 hover:bg-del/10 hover:text-del"
            @click="onDelete"
          >
            Supprimer
          </button>
        </div>
      </header>

      <p v-if="!turns.length" class="px-6 py-8 text-[13.5px] leading-relaxed text-ink-500">
        Cette discussion n'a encore modifié aucun fichier.
      </p>

      <template v-else>
        <TurnSelector
          :turns="turns"
          :selected="selectedTurnIndex"
          @select="selectedTurnIndex = $event"
        />

        <!-- Tabs -->
        <div
          role="tablist"
          aria-label="Vues du changement"
          class="flex shrink-0 gap-1 border-b border-ink-800 bg-ink-950 px-4"
        >
          <button
            v-for="option in ([['diff', '📖 Explication & Diff'], ['story', '💬 Déroulé & Activité']] as [Tab, string][])"
            :key="option[0]"
            type="button"
            role="tab"
            :id="`tab-${option[0]}`"
            :aria-selected="tab === option[0]"
            :aria-controls="`panel-${option[0]}`"
            :tabindex="tab === option[0] ? 0 : -1"
            class="-mb-px border-b-2 px-3 py-2 text-[12.5px] transition-colors"
            :class="
              tab === option[0]
                ? 'border-accent font-medium text-ink-100'
                : 'border-transparent text-ink-400 hover:text-ink-100'
            "
            @click="tab = option[0]"
            @keydown.left.prevent="tab = 'diff'"
            @keydown.right.prevent="tab = 'story'"
          >
            {{ option[1] }}
          </button>
        </div>

        <!-- Tab: explanation & diff -->
        <div
          v-if="tab === 'diff'"
          id="panel-diff"
          role="tabpanel"
          aria-labelledby="tab-diff"
          class="flex min-h-0 flex-1"
        >
          <FileChangesSidebar
            :changes="changes"
            :selected="selectedPath"
            :empty-label="diffNotice ?? undefined"
            @select="selectedPath = $event"
          />

          <div ref="diffPane" class="min-w-0 flex-1 overflow-y-auto">
            <FileDiffPanel
              v-if="selectedFile"
              ref="diffPanel"
              :key="selectedFile.path ?? ''"
              :file="selectedFile"
              :root="session?.cwd"
              :glossary="glossary"
              :mode="diffMode"
              @update:mode="diffMode = $event"
            />

            <div v-else-if="diffNotice" class="px-6 py-8">
              <p class="text-[13.5px] leading-relaxed text-ink-400">{{ diffNotice }}</p>
              <button
                type="button"
                class="mt-2 text-[12.5px] text-accent transition-opacity hover:opacity-80"
                @click="tab = 'story'"
              >
                Voir le déroulé de ce changement →
              </button>
            </div>

            <p v-else class="px-6 py-8 text-[13px] text-ink-400">
              Sélectionne un fichier à gauche pour voir son diff.
            </p>
          </div>
        </div>

        <!-- Tab: the three actors, in order -->
        <div
          v-else
          id="panel-story"
          role="tabpanel"
          aria-labelledby="tab-story"
          class="min-h-0 flex-1 overflow-y-auto px-6 py-5"
        >
          <div v-if="selectedTurn" class="mx-auto max-w-4xl space-y-5">
            <UserPromptCard :turn="selectedTurn" :project="session?.project" />
            <ClaudeActivityCard :turn="selectedTurn" />
            <GeminiExplainerCard :turn="selectedTurn" />
          </div>
        </div>
      </template>
    </div>

    <ChatPanel v-if="chatOpen" :session-id="id" :ready="chatReady" />

    <ShortcutHelp v-if="helpOpen" @close="helpOpen = false" />
  </div>
</template>
