<script setup lang="ts">
import type { TurnView } from '~~/lib/types.ts'

/**
 * Actor 1 — what was asked.
 *
 * The prompt is the only part of a turn nobody else wrote, so it is quoted
 * verbatim, in prose type, and never summarised.
 */
const props = defineProps<{ turn: TurnView; project?: string }>()

const meta = computed(() =>
  [formatRelative(props.turn.createdAt), props.project, props.turn.branch]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <ActorBubble actor="user" icon="👤" label="Toi" :meta="meta">
    <p
      v-if="turn.userPrompt"
      class="whitespace-pre-wrap px-4 py-3 text-[14px] leading-relaxed text-ink-100"
    >{{ turn.userPrompt }}</p>
    <p v-else class="px-4 py-3 text-[13px] italic text-ink-500">
      Aucun prompt enregistré pour ce tour.
    </p>
  </ActorBubble>
</template>
