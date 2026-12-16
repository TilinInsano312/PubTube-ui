<script setup lang="ts">
import { ArrowLeft, ShieldCheck } from '@lucide/vue'
import { getActivityDetails, type ProjectedActivity } from '../model/activity'

const props = defineProps<{
  activity: ProjectedActivity
}>()

const emit = defineEmits<{
  back: []
}>()
</script>

<template>
  <section class="activity-detail" aria-labelledby="activity-detail-title">
    <button class="activity-detail__back" type="button" @click="emit('back')">
      <ArrowLeft :size="17" aria-hidden="true" />
      Volver al historial
    </button>

    <header class="activity-detail__header">
      <div>
        <span class="activity-detail__eyebrow">{{ props.activity.label }}</span>
        <h2 id="activity-detail-title">{{ props.activity.summary }}</h2>
        <p>Consulta de solo lectura. Los datos operativos sensibles no se muestran.</p>
      </div>
      <ShieldCheck :size="24" aria-hidden="true" />
    </header>

    <dl class="activity-detail__fields">
      <div v-for="field in getActivityDetails(props.activity)" :key="field.label">
        <dt>{{ field.label }}</dt>
        <dd>{{ field.value }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.activity-detail {
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-default);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
}

.activity-detail__back {
  align-items: center;
  background: transparent;
  border: 0;
  color: var(--color-action-primary);
  cursor: pointer;
  display: inline-flex;
  font-weight: var(--font-weight-semibold);
  gap: var(--space-1);
  padding: 0;
}

.activity-detail__header {
  align-items: flex-start;
  border-bottom: var(--border-width-default) solid var(--color-border-default);
  display: flex;
  gap: var(--space-4);
  justify-content: space-between;
  margin-top: var(--space-6);
  padding-bottom: var(--space-5);
}

.activity-detail__header svg {
  color: var(--color-status-info-text);
  flex: 0 0 auto;
}

.activity-detail__eyebrow {
  color: var(--color-action-primary);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-semibold);
}

.activity-detail h2 {
  font-size: var(--font-size-heading-1);
  line-height: var(--line-height-heading-1);
  margin: var(--space-1) 0;
  overflow-wrap: anywhere;
}

.activity-detail p {
  color: var(--color-text-secondary);
  margin: 0;
}

.activity-detail__fields {
  display: grid;
  gap: 0;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: var(--space-5) 0 0;
}

.activity-detail__fields div {
  border-bottom: var(--border-width-default) solid var(--color-border-default);
  padding: var(--space-3) var(--space-2);
}

.activity-detail__fields dt {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  margin-bottom: var(--space-1);
}

.activity-detail__fields dd {
  margin: 0;
  overflow-wrap: anywhere;
}

@media (max-width: 560px) {
  .activity-detail {
    padding: var(--space-4);
  }

  .activity-detail__fields {
    grid-template-columns: 1fr;
  }
}
</style>
