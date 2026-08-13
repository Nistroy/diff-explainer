<script setup lang="ts">
/**
 * Shell: the drawer of discussions is permanent, the page fills the rest.
 * Both panes scroll independently so a long turn never moves the navigation.
 */
</script>

<template>
  <div class="flex h-screen overflow-hidden bg-ink-950 text-ink-100">
    <SessionDrawer />
    <main class="min-w-0 flex-1 overflow-hidden">
      <NuxtPage />
    </main>
  </div>
</template>
