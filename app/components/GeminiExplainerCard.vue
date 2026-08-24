<script setup lang="ts">
import type { TurnView } from '~~/lib/types.ts'

/**
 * Actor 3 — what the change means.
 *
 * Lives only in the activity tab: the diff view keeps Gemini's per-file intent
 * and per-line notes, which sit next to the code they explain, while the global
 * narration belongs to the story of the turn.
 *
 * The diagram is folded by default — it is a second reading of the same idea,
 * and unfolding it should be a choice.
 */
const props = defineProps<{ turn: TurnView }>()

const showDiagram = ref(false)
const glossary = computed(() => props.turn.explanation?.glossary ?? [])

const meta = computed(() =>
  props.turn.durationSeconds ? `expliqué en ${Math.round(props.turn.durationSeconds)} s` : '',
)
</script>

<template>
  <ActorBubble actor="gemini" icon="✨" label="Gemini" :meta="meta">
    <div class="px-4 py-3.5">
      <p v-if="turn.status === 'observed'" class="text-[13.5px] leading-relaxed text-ink-500">
        Ce tour n'a modifié aucun fichier — rien à expliquer ligne par ligne. Le déroulé de Claude
        Code ci-dessus dit ce qui a été fait.
      </p>

      <p v-else-if="turn.status === 'pending'" class="text-[13.5px] text-ink-500">
        Gemini est en train de lire ce changement…
      </p>

      <template v-else-if="turn.status === 'error'">
        <p class="text-[13.5px] text-ink-100">L'explication n'a pas pu être générée.</p>
        <p class="mt-1 font-mono text-[11px] text-del">{{ turn.error }}</p>
      </template>

      <template v-else-if="turn.explanation">
        <h2 class="mb-2 text-[17px] font-semibold leading-snug tracking-tight text-ink-100">
          <GlossText :text="turn.explanation.headline" :glossary="glossary" />
        </h2>

        <p class="max-w-[72ch] text-[14.5px] leading-relaxed text-ink-300">
          <GlossText :text="turn.explanation.summary" :glossary="glossary" />
        </p>

        <!-- Risks -->
        <div
          v-if="turn.explanation.watchOut?.length"
          class="mt-4 rounded-lg border border-warn/30 bg-warn/8 px-3.5 py-3"
        >
          <p class="mb-2 text-[11px] font-medium uppercase tracking-wide text-warn">
            ⚠️ À garder en tête
          </p>
          <ul class="space-y-1.5">
            <li
              v-for="(risk, i) in turn.explanation.watchOut"
              :key="i"
              class="flex gap-2 text-[13.5px] leading-relaxed text-ink-300"
            >
              <span class="select-none text-warn">•</span>
              <span><GlossText :text="risk" :glossary="glossary" /></span>
            </li>
          </ul>
        </div>

        <!-- Before / after diagram -->
        <div v-if="turn.explanation.diagram" class="mt-4">
          <button
            type="button"
            class="flex items-center gap-2 text-[12.5px] text-gemini transition-opacity hover:opacity-80"
            :aria-expanded="showDiagram"
            @click="showDiagram = !showDiagram"
          >
            <span class="font-mono text-[11px]">{{ showDiagram ? '▾' : '▸' }}</span>
            <span>📊 Schéma avant / après</span>
          </button>

          <MermaidBlock
            v-if="showDiagram"
            class="mt-2.5"
            :code="turn.explanation.diagram.mermaid"
            :title="turn.explanation.diagram.title"
          />
        </div>

        <p v-if="turn.truncated" class="mt-4 text-[11px] text-ink-600">
          Diff tronqué : {{ turn.omittedLines }} lignes n'ont pas été soumises à l'analyse.
        </p>
      </template>
    </div>
  </ActorBubble>
</template>
