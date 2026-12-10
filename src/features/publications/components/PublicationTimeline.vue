<script setup lang="ts">
import { computed } from 'vue'
import { isRetrying, type PublicationStatus } from '../publications.types'

const props = defineProps<{ status: PublicationStatus }>()

type StepState = 'done' | 'current' | 'upcoming' | 'error'

interface Step {
  key: string
  label: string
  detail: string
  state: StepState
}

const steps = computed<Step[]>(() => {
  const { state, attempts } = props.status
  const retrying = isRetrying(props.status)
  const scheduled: Step = {
    key: 'scheduled',
    label: 'Programada',
    detail: retrying ? `Reintento en espera (intento ${attempts + 1})` : 'En cola del scheduler',
    state: state === 'pending' ? 'current' : 'done',
  }
  const publishing: Step = {
    key: 'publishing',
    label: 'Publicando',
    detail: 'Subida a YouTube',
    state: state === 'publishing' ? 'current' : state === 'pending' ? 'upcoming' : state === 'cancelled' ? 'upcoming' : 'done',
  }
  const outcome: Step =
    state === 'failed'
      ? { key: 'outcome', label: 'Fallida', detail: 'No se reintenta automáticamente', state: 'error' }
      : state === 'cancelled'
        ? { key: 'outcome', label: 'Cancelada', detail: 'No se publicará', state: 'error' }
        : { key: 'outcome', label: 'Publicada', detail: 'Video aceptado por YouTube', state: state === 'published' ? 'done' : 'upcoming' }
  return [scheduled, publishing, outcome]
})
</script>

<template>
  <ol class="timeline" aria-label="Progreso de la publicación">
    <li v-for="step in steps" :key="step.key" :class="`timeline-step timeline-step--${step.state}`" :aria-current="step.state === 'current' ? 'step' : undefined">
      <span class="timeline-marker" aria-hidden="true"></span>
      <span class="timeline-copy"><strong>{{ step.label }}</strong><small>{{ step.detail }}</small></span>
    </li>
  </ol>
</template>

<style scoped>
.timeline { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0; margin: 0; padding: 0; list-style: none; }
.timeline-step { position: relative; display: grid; align-content: start; justify-items: center; gap: 8px; padding: 0 6px; text-align: center; }
.timeline-step::before { content: ''; position: absolute; top: 9px; left: -50%; width: 100%; height: 2px; background: var(--color-border-default); }
.timeline-step:first-child::before { display: none; }
.timeline-step--done::before,.timeline-step--current::before,.timeline-step--error::before { background: var(--color-action-primary); }
.timeline-marker { position: relative; z-index: 1; width: 20px; height: 20px; border: 2px solid var(--color-border-strong); border-radius: 50%; background: var(--color-background-surface); }
.timeline-step--done .timeline-marker { border-color: var(--color-status-success-solid); background: var(--color-status-success-solid); }
.timeline-step--current .timeline-marker { border-color: var(--color-action-primary); background: var(--color-action-primary-soft); box-shadow: 0 0 0 4px var(--color-action-primary-soft); }
.timeline-step--error .timeline-marker { border-color: var(--color-status-danger-solid); background: var(--color-status-danger-solid); }
.timeline-copy { display: grid; gap: 2px; }
.timeline-copy strong { font-size: var(--font-size-small); }
.timeline-copy small { color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.timeline-step--upcoming .timeline-copy strong { color: var(--color-text-secondary); font-weight: var(--font-weight-medium); }
.timeline-step--error .timeline-copy strong { color: var(--color-status-danger-text); }
@media (prefers-reduced-motion: no-preference) { .timeline-step--current .timeline-marker { animation: pulse 1.6s ease-in-out infinite; } }
@keyframes pulse { 50% { box-shadow: 0 0 0 7px var(--color-action-primary-soft); } }
</style>
