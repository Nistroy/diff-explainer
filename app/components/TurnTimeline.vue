<script setup lang="ts">
import { describeAction, type ToolAction } from '~~/lib/transcript.ts'
import { formatDuration } from '~~/lib/timeline.ts'

/**
 * What the assistant did, step by step.
 *
 * The diff below answers "what is different"; this answers "how did it get
 * there". Shell commands, test runs and migrations leave no trace in a diff at
 * all, and a call that failed before it succeeded is usually the step that
 * explains the shape of the fix — so failures are open by default and
 * everything else starts folded.
 */
const props = defineProps<{ actions: ToolAction[]; failures?: number }>()

const open = ref(false)
const expanded = ref(new Set<string>())

const toggle = (id: string) => {
  const next = new Set(expanded.value)
  if (!next.delete(id)) next.add(id)
  expanded.value = next
}

/** A failure is worth reading before anything is clicked. */
onMounted(() => {
  expanded.value = new Set(props.actions.filter((a) => a.isError).map((a) => a.id))
  if (props.failures) open.value = true
})

const summary = computed(() => {
  const counts = new Map<string, number>()
  for (const action of props.actions) counts.set(action.tool, (counts.get(action.tool) ?? 0) + 1)
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([tool, n]) => (n > 1 ? `${tool} ×${n}` : tool))
    .join(' · ')
})

/** Only worth unfolding when the result says something the label does not. */
const QUIET_TOOLS = new Set(['Read', 'Glob', 'Grep', 'ToolSearch', 'TodoWrite'])
const hasBody = (action: ToolAction) =>
  Boolean(action.result) && (action.isError || !QUIET_TOOLS.has(action.tool))
</script>

<template>
  <section v-if="actions.length" class="surface overflow-hidden rounded-xl">
    <button
      type="button"
      class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-ink-850"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="font-mono text-[11px] text-ink-500">{{ open ? '▾' : '▸' }}</span>
      <span class="text-[12.5px] font-medium text-ink-300">
        {{ actions.length }} action{{ actions.length > 1 ? 's' : '' }}
      </span>
      <span class="truncate font-mono text-[11px] text-ink-600">{{ summary }}</span>
      <span
        v-if="failures"
        class="ml-auto shrink-0 rounded-md bg-del-bg px-2 py-0.5 text-[11px] font-medium text-del"
      >
        {{ failures }} échec{{ failures > 1 ? 's' : '' }}
      </span>
    </button>

    <ol v-if="open" class="border-t border-ink-800">
      <li
        v-for="(action, i) in actions"
        :key="action.id"
        class="border-b border-ink-850 last:border-b-0"
        :class="action.isError ? 'bg-del-bg/40' : ''"
      >
        <button
          type="button"
          class="flex w-full items-start gap-2.5 px-4 py-2 text-left transition-colors hover:bg-ink-850/60"
          :disabled="!hasBody(action)"
          @click="hasBody(action) && toggle(action.id)"
        >
          <span class="w-5 shrink-0 pt-0.5 text-right font-mono text-[11px] text-ink-700">
            {{ i + 1 }}
          </span>

          <span
            class="shrink-0 pt-0.5 font-mono text-[11px]"
            :class="action.isError ? 'text-del' : 'text-add'"
            :title="action.isError ? 'échec' : 'succès'"
          >{{ action.isError ? '✗' : '✓' }}</span>

          <span class="min-w-0 flex-1">
            <span class="flex flex-wrap items-baseline gap-x-2">
              <span class="text-[11px] font-medium text-ink-400">{{ action.tool }}</span>
              <span
                v-if="action.sidechain"
                class="rounded bg-accent-soft px-1.5 text-[10px] text-accent"
              >{{ action.agentType || 'sous-agent' }}</span>
              <span v-if="action.durationMs" class="text-[10.5px] text-ink-700">
                {{ formatDuration(action.durationMs) }}
              </span>
              <span v-if="!action.settled" class="text-[10.5px] text-ink-700">en cours…</span>
            </span>
            <span class="mt-0.5 block break-all font-mono text-[12px] leading-snug text-ink-200">
              {{ describeAction(action) }}
            </span>
          </span>

          <span
            v-if="hasBody(action)"
            class="shrink-0 pt-0.5 font-mono text-[10px] text-ink-700"
          >{{ expanded.has(action.id) ? '−' : '+' }}</span>
        </button>

        <pre
          v-if="hasBody(action) && expanded.has(action.id)"
          class="mx-4 mb-3 max-h-64 overflow-auto rounded-lg bg-ink-950 px-3 py-2 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap"
          :class="action.isError ? 'text-del' : 'text-ink-400'"
        >{{ action.result }}<span v-if="action.resultTruncated" class="text-ink-700">
 […] sortie tronquée à l'enregistrement</span></pre>
      </li>
    </ol>
  </section>
</template>
