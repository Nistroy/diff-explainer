<script setup lang="ts">
/**
 * One discussion: its turns in order, newest work appended as Claude keeps
 * going, with the chat panel on the right sharing the same Gemini conversation.
 */
const route = useRoute()
const id = computed(() => String(route.params.id))

const { data, refresh } = await useSessionView(id)
useStoreStream(refresh)

const session = computed(() => data.value?.session)
const turns = computed(() => data.value?.turns ?? [])
const chatReady = computed(() => Boolean(session.value?.agyConversationId))
</script>

<template>
  <div class="flex h-full">
    <div class="min-w-0 flex-1 overflow-y-auto">
      <header class="border-b border-ink-800 bg-ink-950/90 px-8 py-5 backdrop-blur">
        <h1 class="text-[15px] font-semibold leading-snug text-ink-100">
          {{ session?.title || 'Discussion' }}
        </h1>
        <p class="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-ink-500">
          <span v-if="session?.project" class="font-mono">{{ session.project }}</span>
          <span v-if="session?.branch" class="font-mono">{{ session.branch }}</span>
          <span>{{ turns.length }} changement{{ turns.length > 1 ? 's' : '' }}</span>
          <span>{{ formatRelative(session?.updatedAt) }}</span>
        </p>
      </header>

      <div class="space-y-10 px-8 py-7">
        <p v-if="!turns.length" class="text-[13.5px] leading-relaxed text-ink-500">
          Cette discussion n'a encore modifié aucun fichier.
        </p>

        <TurnCard v-for="turn in turns" :key="turn.index" :turn="turn" />
      </div>
    </div>

    <ChatPanel :session-id="id" :ready="chatReady" />
  </div>
</template>
