<script setup lang="ts">
import type { ChatMessage } from '~~/lib/types.ts'

/**
 * Side chat, wired to the same Gemini conversation that produced the
 * explanations — so "pourquoi cette ligne ?" needs no re-explaining of context.
 * The agent runs read-only over the repository (see the chat API route).
 */
const props = defineProps<{ sessionId: string; ready: boolean }>()

const question = ref('')
const sending = ref(false)
const errorMessage = ref('')
const scroller = ref<HTMLElement | null>(null)
const box = ref<HTMLTextAreaElement | null>(null)

/** `/` puts the cursor here; the counter re-fires even when nothing changed. */
const focusRequest = useChatFocusRequest()
watch(focusRequest, async () => {
  await nextTick()
  box.value?.focus()
})

const { data, refresh } = await useFetch<{ messages: ChatMessage[] }>(
  () => `/api/chat/${props.sessionId}`,
  { key: () => `chat-${props.sessionId}`, default: () => ({ messages: [] }) },
)

const messages = computed(() => data.value?.messages ?? [])

async function scrollDown() {
  await nextTick()
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight
}

watch(messages, scrollDown)

async function send() {
  const text = question.value.trim()
  if (!text || sending.value) return

  sending.value = true
  errorMessage.value = ''
  question.value = ''

  try {
    const result = await $fetch<{ messages: ChatMessage[] }>(`/api/chat/${props.sessionId}`, {
      method: 'POST',
      body: { question: text },
    })
    data.value = result
  } catch (err) {
    errorMessage.value =
      (err as { statusMessage?: string })?.statusMessage || 'La question n’a pas abouti.'
    await refresh()
  } finally {
    sending.value = false
    scrollDown()
  }
}
</script>

<template>
  <aside class="flex w-96 shrink-0 flex-col border-l border-ink-800 bg-ink-900">
    <header class="border-b border-ink-800 px-4 py-3">
      <h2 class="text-[13px] font-semibold text-ink-100">Poser une question</h2>
      <p class="mt-0.5 text-[11px] leading-relaxed text-ink-500">
        Gemini a déjà lu ces changements et peut relire le dépôt. Il ne modifie rien.
      </p>
    </header>

    <div ref="scroller" class="flex-1 space-y-3 overflow-y-auto px-4 py-4">
      <p v-if="!messages.length" class="text-[12.5px] leading-relaxed text-ink-500">
        Par exemple : « la ligne 19, ça bloque quoi exactement ? », « qu'est-ce qui casse si je
        retire ça ? », « c'est quoi la différence avec ce qu'on avait avant ? »
      </p>

      <div
        v-for="(message, i) in messages"
        :key="i"
        class="rounded-lg px-3 py-2.5 text-[13.5px] leading-relaxed"
        :class="
          message.role === 'user'
            ? 'ml-6 bg-accent-soft text-ink-100'
            : 'mr-2 border border-ink-800 bg-ink-850 text-ink-300'
        "
      >
        <p v-if="message.error" class="mb-1 font-mono text-[11px] text-del">
          {{ message.error }}
        </p>
        <ChatMessageBody :text="message.text" :glossary="message.glossary" />
      </div>

      <div v-if="sending" class="mr-2 rounded-lg border border-ink-800 bg-ink-850 px-3 py-2.5">
        <span class="text-[12.5px] text-ink-500">Gemini réfléchit…</span>
      </div>
    </div>

    <form class="border-t border-ink-800 p-3" @submit.prevent="send">
      <p v-if="!ready" class="mb-2 text-[11px] leading-relaxed text-ink-500">
        Le chat s'active dès qu'un premier changement a été expliqué.
      </p>
      <p v-if="errorMessage" class="mb-2 text-[11px] text-del">{{ errorMessage }}</p>

      <textarea
        ref="box"
        v-model="question"
        rows="3"
        :disabled="!ready || sending"
        placeholder="Ta question sur ce changement…"
        class="w-full resize-none rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-[13.5px] text-ink-100 outline-none placeholder:text-ink-700 focus:border-accent disabled:opacity-50"
        @keydown.enter.exact.prevent="send"
      />

      <button
        type="submit"
        :disabled="!ready || sending || !question.trim()"
        class="mt-2 w-full rounded-lg bg-accent px-3 py-2 text-[13px] font-medium text-ink-950 transition-opacity hover:opacity-90 disabled:opacity-30"
      >
        {{ sending ? 'En cours…' : 'Envoyer' }}
      </button>
    </form>
  </aside>
</template>
