<script setup lang="ts">
import { SHORTCUTS } from '~~/lib/shortcuts.ts'

/**
 * The keyboard map, rendered from the same list the dispatcher reads — a
 * binding cannot be documented here without existing, nor exist without
 * showing up here.
 */
defineEmits<{ close: [] }>()

const groups = computed(() => {
  const byGroup = new Map<string, typeof SHORTCUTS>()
  for (const shortcut of SHORTCUTS) {
    const list = byGroup.get(shortcut.group) ?? []
    list.push(shortcut)
    byGroup.set(shortcut.group, list)
  }
  return [...byGroup.entries()]
})

/** Escape is spelled out; a lone glyph would be unreadable. */
const KEY_LABEL: Record<string, string> = { Escape: 'Échap' }
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-labelledby="shortcut-help-title"
    @click.self="$emit('close')"
  >
    <div class="surface w-full max-w-lg overflow-hidden rounded-xl shadow-2xl">
      <header class="flex items-center justify-between border-b border-ink-800 px-5 py-3">
        <h2 id="shortcut-help-title" class="text-[13.5px] font-semibold text-ink-100">
          Raccourcis clavier
        </h2>
        <button
          type="button"
          class="rounded-md px-2 py-1 text-[12px] text-ink-400 transition-colors hover:text-ink-100"
          @click="$emit('close')"
        >
          Fermer
        </button>
      </header>

      <div class="max-h-[70vh] overflow-y-auto px-5 py-4">
        <section v-for="[group, items] in groups" :key="group" class="mb-4 last:mb-0">
          <h3 class="mb-2 text-[10.5px] font-semibold uppercase tracking-wide text-ink-500">
            {{ group }}
          </h3>
          <dl class="space-y-1.5">
            <div v-for="item in items" :key="item.action" class="flex items-baseline gap-3">
              <dt class="shrink-0">
                <kbd
                  class="inline-block min-w-6 rounded border border-ink-700 bg-ink-850 px-1.5 py-0.5 text-center font-mono text-[11px] text-ink-100"
                >{{ KEY_LABEL[item.keys[0]!] ?? item.keys[0] }}</kbd>
              </dt>
              <dd class="text-[13px] leading-relaxed text-ink-300">{{ item.label }}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  </div>
</template>
