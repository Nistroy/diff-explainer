<script setup lang="ts">
import type { Session } from '~~/lib/types.ts'

/**
 * Left drawer: every discussion Claude Code has had, grouped by project.
 * The open discussion expands to show its turns, each linking to its card.
 */

const route = useRoute()
const { data, refresh } = useSessions()
useStoreStream(refresh)

const currentId = computed(() => String(route.params.id ?? ''))

const groups = computed(() => {
  const byProject = new Map<string, Session[]>()
  for (const session of data.value?.sessions ?? []) {
    const key = session.project || 'sans projet'
    if (!byProject.has(key)) byProject.set(key, [])
    byProject.get(key)!.push(session)
  }
  return [...byProject.entries()].map(([project, sessions]) => ({ project, sessions }))
})
</script>

<template>
  <aside
    class="flex w-72 shrink-0 flex-col border-r border-ink-800 bg-ink-900"
  >
    <div class="border-b border-ink-800 px-4 py-4">
      <NuxtLink to="/" class="block">
        <h1 class="text-sm font-semibold tracking-tight text-ink-100">Diff Explainer</h1>
        <p class="mt-0.5 text-xs text-ink-500">Ce que Claude a changé, en clair</p>
      </NuxtLink>
    </div>

    <nav class="flex-1 overflow-y-auto px-2 py-3">
      <p v-if="!groups.length" class="px-2 py-6 text-xs leading-relaxed text-ink-500">
        Aucune discussion pour l'instant. Lance Claude Code dans un dépôt git : dès qu'un tour
        modifie des fichiers, il apparaît ici.
      </p>

      <div v-for="group in groups" :key="group.project" class="mb-5">
        <p class="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-500">
          {{ group.project }}
        </p>

        <NuxtLink
          v-for="session in group.sessions"
          :key="session.id"
          :to="`/s/${session.id}`"
          class="mb-0.5 block rounded-md px-2 py-2 transition-colors"
          :class="
            session.id === currentId
              ? 'bg-accent-soft text-ink-100'
              : 'text-ink-300 hover:bg-ink-850'
          "
        >
          <span class="line-clamp-2 text-[13px] leading-snug">
            {{ session.title || 'Sans titre' }}
          </span>
          <span class="mt-1 flex items-center gap-2 text-[11px] text-ink-500">
            <span>{{ session.turnCount || 0 }} changement{{ (session.turnCount || 0) > 1 ? 's' : '' }}</span>
            <span v-if="session.branch" class="truncate font-mono">{{ session.branch }}</span>
            <span class="ml-auto shrink-0">{{ formatRelative(session.updatedAt) }}</span>
          </span>
        </NuxtLink>
      </div>
    </nav>
  </aside>
</template>
