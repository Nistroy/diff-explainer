<script setup lang="ts">
/** Landing: jump straight to the most recent discussion, or explain the setup. */
const { data, refresh } = useSessions()
useStoreStream(refresh)

const latest = computed(() => data.value?.sessions?.[0])

watchEffect(() => {
  if (latest.value) navigateTo(`/s/${latest.value.id}`, { replace: true })
})
</script>

<template>
  <div class="flex h-full items-center justify-center px-8">
    <div v-if="!latest" class="max-w-lg">
      <h2 class="text-lg font-semibold text-ink-100">Rien à expliquer pour l'instant</h2>
      <p class="mt-2 text-[14px] leading-relaxed text-ink-300">
        Les hooks enregistrent chaque tour de Claude Code qui modifie des fichiers dans un dépôt
        git, puis Gemini en rédige l'explication ligne par ligne.
      </p>
      <div class="mt-5 rounded-lg border border-ink-800 bg-ink-900 px-4 py-3">
        <p class="mb-1.5 text-[11px] uppercase tracking-wide text-ink-500">Installer les hooks</p>
        <code class="font-mono text-[12.5px] text-accent">pnpm install-hooks</code>
      </div>
    </div>
  </div>
</template>
