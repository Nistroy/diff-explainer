<script setup lang="ts">
/**
 * One message in the turn's conversation: who is speaking, and what they said.
 *
 * The three actors read as a chat rather than as a stack of cards — the user
 * asks on the right, the two machines answer on the left — because that is the
 * shape the exchange actually had, and it needs no arrows to be read in order.
 */
const props = defineProps<{
  actor: 'user' | 'claude' | 'gemini'
  label: string
  icon: string
  /** Small dimmed line next to the name: time, counters, model. */
  meta?: string
}>()

const mine = computed(() => props.actor === 'user')

const TONE: Record<string, { avatar: string; bubble: string; name: string }> = {
  user: {
    avatar: 'border-user/40 bg-user-soft',
    bubble: 'border-user/25 bg-user-soft rounded-br-sm',
    name: 'text-user',
  },
  claude: {
    avatar: 'border-claude/40 bg-claude-soft',
    bubble: 'border-claude/25 bg-ink-950 rounded-bl-sm',
    name: 'text-claude',
  },
  gemini: {
    avatar: 'border-gemini/40 bg-gemini-soft',
    bubble: 'border-gemini/25 bg-ink-900 rounded-bl-sm',
    name: 'text-gemini',
  },
}
</script>

<template>
  <div class="flex gap-2.5" :class="mine ? 'flex-row-reverse' : ''">
    <span
      class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[13px]"
      :class="TONE[actor]!.avatar"
      aria-hidden="true"
    >{{ icon }}</span>

    <div class="min-w-0" :class="mine ? 'max-w-[85%]' : 'max-w-[95%] flex-1'">
      <p
        class="mb-1 flex flex-wrap items-baseline gap-x-2"
        :class="mine ? 'justify-end' : ''"
      >
        <span class="text-[11.5px] font-semibold" :class="TONE[actor]!.name">{{ label }}</span>
        <span v-if="meta" class="text-[10.5px] text-ink-600">{{ meta }}</span>
      </p>

      <div class="rounded-2xl border" :class="TONE[actor]!.bubble">
        <slot />
      </div>
    </div>
  </div>
</template>
