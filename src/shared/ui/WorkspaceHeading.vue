<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <header class="workspace-heading">
    <div class="heading">
      <h2>{{ title }}</h2>
      <slot name="status" />
    </div>
    <div v-if="$slots.default" class="actions"><slot /></div>
  </header>
</template>

<style scoped>
.workspace-heading, .heading, .actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.workspace-heading { justify-content: space-between; }
h2 {
  font-size: var(--font-size-heading-1);
  line-height: var(--line-height-heading-1);
  letter-spacing: -0.025em;
  margin: 0;
}

.actions { gap: var(--space-2); }
.actions :deep(.ui-button) { padding-inline: var(--space-3); font-size: var(--font-size-small); }
.actions :deep(.ui-button > span) { display: inline-flex; align-items: center; gap: var(--space-2); }

@media (max-width: 600px) {
  h2 { font-size: var(--font-size-heading-2); }
  .heading { gap: var(--space-2); }
  .actions { width: 100%; }
  .actions :deep(.ui-button) { flex: 1 auto; padding-inline: var(--space-2); }
}
</style>
