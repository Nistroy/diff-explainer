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

async function onDelete() {
  if (!confirm('Voulez-vous vraiment supprimer cette conversation ?')) return
  const ok = await deleteSessionApi(id.value)
  if (ok) {
    await navigateTo('/')
  }
}
</script>

<template>
  <div class="flex h-full">
    <div class="min-w-0 flex-1 overflow-y-auto">
      <header class="flex items-center justify-between border-b border-ink-800 bg-ink-950/90 px-8 py-5 backdrop-blur">
        <div>
          <h1 class="text-[15px] font-semibold leading-snug text-ink-100">
            {{ session?.title || 'Discussion' }}
          </h1>
          <p class="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-ink-500">
            <span v-if="session?.project" class="font-mono">{{ session.project }}</span>
            <span v-if="session?.branch" class="font-mono">{{ session.branch }}</span>
            <span>{{ turns.length }} changement{{ turns.length > 1 ? 's' : '' }}</span>
            <span>{{ formatRelative(session?.updatedAt) }}</span>
          </p>
        </div>

        <button
          type="button"
          title="Supprimer la conversation"
          class="flex items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900 px-3 py-1.5 text-[12px] font-medium text-ink-400 transition-colors hover:border-del/40 hover:bg-del/10 hover:text-del"
          @click="onDelete"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M3 6h18" />
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
          </svg>
          <span>Supprimer</span>
        </button>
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
