<script setup lang="ts">
import type { Component } from 'vue'
defineProps<{ icon: Component; title: string; description: string }>()
</script>

<template>
  <div class="workspace-empty" role="status">
    <span class="mark" aria-hidden="true"><component :is="icon" :size="26" :stroke-width="1.75" /></span>
    <h3>{{ title }}</h3>
    <p>{{ description }}</p>
    <slot />
  </div>
</template>

<style scoped>
.workspace-empty {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: var(--space-2);
  text-align: center;
  padding: var(--space-10) var(--space-5);
  min-height: 244px;
}
.mark {
  display: grid;
  place-items: center;
  width: var(--space-12);
  height: var(--space-12);
  background: var(--color-primary-50);
  color: var(--color-action-primary);
  border-radius: 14px;
  margin-bottom: var(--space-3);
  box-shadow: 0 0 0 6px var(--color-background-canvas);
}
h3 { margin: 0; font-size: var(--font-size-heading-3); }
p { margin: 0; color: var(--color-text-secondary); max-width: 46ch; }
.workspace-empty :deep(button) { margin-top: var(--space-2); }
</style>
