<script setup lang="ts">
import { parseChatMarkdown } from '~~/lib/markdown.ts'
import type { GlossaryEntry } from '~~/lib/types.ts'

/**
 * Renders a chat answer: fenced code stays verbatim, prose keeps its glossary
 * tooltips. Everything goes through Vue's text interpolation, so the model's
 * output can never become markup.
 */
const props = defineProps<{
  text: string
  glossary?: GlossaryEntry[]
}>()

const blocks = computed(() => parseChatMarkdown(props.text))
</script>

<template>
  <div class="space-y-2">
    <template v-for="(block, i) in blocks" :key="i">
      <pre
        v-if="block.type === 'code'"
        class="overflow-x-auto rounded-md border border-ink-800 bg-ink-950 px-3 py-2"
      ><code class="font-mono text-[12px] leading-relaxed text-ink-100">{{ block.text }}</code></pre>

      <component
        :is="`h${Math.min(block.level + 3, 6)}`"
        v-else-if="block.type === 'heading'"
        class="pt-1 text-[13px] font-semibold text-ink-100"
      >
        <GlossText :inline="block.inline" :glossary="glossary" />
      </component>

      <component
        :is="block.ordered ? 'ol' : 'ul'"
        v-else-if="block.type === 'list'"
        class="space-y-1 pl-1"
      >
        <li v-for="(item, j) in block.items" :key="j" class="flex gap-2">
          <span class="shrink-0 select-none text-ink-700">{{ block.ordered ? `${j + 1}.` : '•' }}</span>
          <span><GlossText :inline="item" :glossary="glossary" /></span>
        </li>
      </component>

      <p v-else>
        <GlossText :inline="block.inline" :glossary="glossary" />
      </p>
    </template>
  </div>
</template>
