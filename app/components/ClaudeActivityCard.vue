<script setup lang="ts">
import { totals } from '~~/lib/render.ts'
import type { TurnView } from '~~/lib/types.ts'

/**
 * Actor 2 — what Claude Code actually did.
 *
 * The diff says what is different; this says how it got there. Shell commands,
 * test runs and migrations leave no trace in a diff, so the tool timeline is
 * the only record of them — it leads the bubble, and Claude's closing message
 * comes after, as its own conclusion rather than as the source of truth.
 */
const props = defineProps<{ turn: TurnView }>()

const meta = computed(() => {
  const counts = totals(props.turn.stat)
  const parts: string[] = []
  if (props.turn.actions.length) {
    parts.push(`${props.turn.actions.length} action${props.turn.actions.length > 1 ? 's' : ''}`)
  }
  if (counts.files) parts.push(`+${counts.added} −${counts.removed}`)
  if (props.turn.model) parts.push(props.turn.model)
  return parts.join(' · ')
})
</script>

<template>
  <ActorBubble actor="claude" icon="🤖" label="Claude Code" :meta="meta">
    <div class="space-y-3 px-3 py-3">
      <TurnTimeline
        v-if="turn.actions.length"
        :actions="turn.actions"
        :failures="turn.actionFailures"
      />
      <p v-else class="px-1 text-[13px] leading-relaxed text-ink-500">
        Aucune action outil n'a été retrouvée dans le transcript de ce tour.
      </p>

      <div v-if="turn.assistantMessage" class="border-t border-ink-850 px-1 pt-3">
        <p class="mb-1.5 text-[10.5px] uppercase tracking-wide text-ink-600">Message final</p>
        <p class="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-300">
          {{ turn.assistantMessage }}
        </p>
      </div>
    </div>
  </ActorBubble>
</template>
