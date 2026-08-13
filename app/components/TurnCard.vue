<script setup lang="ts">
import { totals } from '~~/lib/render.ts'
import type { TurnView } from '~~/lib/types.ts'

/** One Claude Code turn: what was asked, what changed, and why it matters. */
const props = defineProps<{ turn: TurnView }>()

const counts = computed(() => totals(props.turn.stat))
const glossary = computed(() => props.turn.explanation?.glossary ?? [])
</script>

<template>
  <article :id="`turn-${turn.index}`" class="scroll-mt-6">
    <!-- Header -->
    <div class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="rounded-md bg-ink-850 px-2 py-0.5 font-mono text-[11px] text-ink-300">
        tour {{ turn.index }}
      </span>
      <span class="text-[11px] text-ink-500">{{ formatRelative(turn.createdAt) }}</span>
      <span class="font-mono text-[11px]">
        <span class="text-add">+{{ counts.added }}</span>
        <span class="ml-1.5 text-del">−{{ counts.removed }}</span>
      </span>
      <span class="text-[11px] text-ink-500">
        {{ counts.files }} fichier{{ counts.files > 1 ? 's' : '' }}
      </span>
      <span
        v-if="turn.durationSeconds"
        class="ml-auto text-[11px] text-ink-700"
      >expliqué en {{ Math.round(turn.durationSeconds) }} s</span>
    </div>

    <!-- What was asked -->
    <blockquote
      v-if="turn.userPrompt"
      class="mb-5 border-l-2 border-ink-700 pl-3 text-[13px] italic leading-relaxed text-ink-500"
    >
      {{ turn.userPrompt }}
    </blockquote>

    <!-- Pending / failed states -->
    <div v-if="turn.status === 'pending'" class="surface rounded-xl px-4 py-6 text-center">
      <p class="text-[13px] text-ink-500">Gemini est en train de lire ce changement…</p>
    </div>

    <div
      v-else-if="turn.status === 'error'"
      class="rounded-xl border border-del/40 bg-del-bg px-4 py-4"
    >
      <p class="text-[13px] text-ink-100">L'explication n'a pas pu être générée.</p>
      <p class="mt-1 font-mono text-[11px] text-ink-500">{{ turn.error }}</p>
    </div>

    <!-- The explanation -->
    <template v-else-if="turn.explanation">
      <h2 class="mb-2 text-[19px] font-semibold leading-snug tracking-tight text-ink-100">
        <GlossText :text="turn.explanation.headline" :glossary="glossary" />
      </h2>

      <p class="mb-5 max-w-[68ch] text-[15px] leading-relaxed text-ink-300">
        <GlossText :text="turn.explanation.summary" :glossary="glossary" />
      </p>

      <MermaidBlock
        v-if="turn.explanation.diagram"
        class="mb-5"
        :code="turn.explanation.diagram.mermaid"
        :title="turn.explanation.diagram.title"
      />

      <div class="space-y-4">
        <AnnotatedDiff
          v-for="file in turn.files"
          :key="file.path ?? ''"
          :file="file"
          :glossary="glossary"
        />
      </div>

      <!-- Risks -->
      <div
        v-if="turn.explanation.watchOut?.length"
        class="mt-5 rounded-xl border border-warn/30 bg-warn/8 px-4 py-3.5"
      >
        <p class="mb-2 text-[11px] font-medium uppercase tracking-wide text-warn">
          À garder en tête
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

      <p v-if="turn.truncated" class="mt-3 text-[11px] text-ink-500">
        Diff tronqué : {{ turn.omittedLines }} lignes n'ont pas été soumises à l'analyse.
      </p>
    </template>
  </article>
</template>
