<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RefreshCw } from '@lucide/vue'
import StatusBadge from '../../../shared/ui/StatusBadge.vue'
import { useSession } from '../../session/useSession'
import { getModuleHealth, publicationErrorMessage } from '../publications.api'
import type { ModuleHealth } from '../publications.types'

const emit = defineEmits<{ loaded: [health: ModuleHealth | null] }>()

const { session } = useSession()
const health = ref<ModuleHealth | null>(null)
const errorMessage = ref('')
const loading = ref(false)

const isAuthenticated = computed(() => session.status === 'authenticated')
const modeLabel = computed(() => (health.value?.publisherMode === 'youtube' ? 'YouTube real' : health.value?.publisherMode === 'mock' ? 'Simulado' : health.value?.publisherMode ?? ''))

async function load(): Promise<void> {
  if (!isAuthenticated.value || loading.value) return
  loading.value = true
  try {
    health.value = await getModuleHealth()
    errorMessage.value = ''
  } catch (error) {
    health.value = null
    errorMessage.value = publicationErrorMessage(error)
  } finally {
    loading.value = false
    emit('loaded', health.value)
  }
}

onMounted(load)
watch(isAuthenticated, (value) => { if (value) void load() })
defineExpose({ load })
</script>

<template>
  <section class="health-bar" aria-label="Estado del Módulo 3">
    <strong>Servicio de publicación</strong>
    <template v-if="health">
      <StatusBadge :tone="health.publisherMode === 'youtube' ? 'success' : 'info'" :label="`Publicador: ${modeLabel}`" />
      <StatusBadge :tone="health.schedulerRunning ? 'success' : 'danger'" :label="health.schedulerRunning ? 'Programador activo' : 'Programador detenido'" />
      <span class="health-jobs">{{ health.pendingJobs }} {{ health.pendingJobs === 1 ? 'publicación en cola' : 'publicaciones en cola' }}</span>
    </template>
    <span v-else-if="!isAuthenticated" class="health-muted">Inicia sesión para ver el estado del módulo.</span>
    <span v-else-if="errorMessage" class="health-error">No disponible: {{ errorMessage }}</span>
    <span v-else class="health-muted">Consultando…</span>
    <button class="health-refresh" type="button" aria-label="Actualizar estado del módulo" :disabled="loading || !isAuthenticated" @click="load"><RefreshCw :size="15" /></button>
  </section>
</template>

<style scoped>
.health-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 14px; border: 1px solid var(--color-border-default); border-radius: var(--radius-lg); background: var(--color-background-surface); font-size: var(--font-size-small); }
.health-jobs,.health-muted { color: var(--color-text-secondary); }
.health-error { color: var(--color-status-danger-text); }
.health-refresh { display: grid; place-items: center; width: 30px; height: 30px; margin-left: auto; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: transparent; color: var(--color-text-secondary); cursor: pointer; }
.health-refresh:disabled { opacity: .5; cursor: not-allowed; }
</style>
