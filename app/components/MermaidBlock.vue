<script setup lang="ts">
/**
 * Renders the optional before/after diagram the model may return.
 *
 * Mermaid is imported lazily and only in the browser: it is a heavy dependency
 * and most turns come with no diagram at all.
 */
const props = defineProps<{ code: string; title?: string }>()

const container = ref<HTMLElement | null>(null)
const failed = ref(false)
const id = `mermaid-${Math.random().toString(36).slice(2)}`

async function render() {
  if (!import.meta.client || !props.code) return
  failed.value = false
  try {
    const mermaid = (await import('mermaid')).default
    mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      securityLevel: 'strict',
      themeVariables: {
        background: 'transparent',
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
      },
    })
    const { svg } = await mermaid.render(id, props.code)
    if (container.value) container.value.innerHTML = svg
  } catch {
    // A malformed diagram must not take the explanation down with it.
    failed.value = true
  }
}

onMounted(render)
watch(() => props.code, render)
</script>

<template>
  <figure v-if="code" class="surface overflow-hidden rounded-xl">
    <figcaption
      v-if="title"
      class="border-b border-ink-800 px-4 py-2.5 text-xs font-medium text-ink-300"
    >
      {{ title }}
    </figcaption>

    <div class="overflow-x-auto p-4">
      <div v-show="!failed" ref="container" class="flex justify-center [&_svg]:max-w-full" />
      <p v-if="failed" class="text-xs text-ink-500">
        Le schéma fourni n'a pas pu être affiché.
      </p>
    </div>
  </figure>
</template>
