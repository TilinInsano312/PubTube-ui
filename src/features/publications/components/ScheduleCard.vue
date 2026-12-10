<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AlertCircle, CalendarClock, Check, LogIn, Radar, Timer } from '@lucide/vue'
import { useSession } from '../../session/useSession'
import { publicationErrorMessage, schedulePublication } from '../publications.api'
import { stateInfo, type ScheduleResponse } from '../publications.types'
import { useRecentPublications } from '../recentPublications'
import { browserTimezone, formatInZone, isPastInZone, isValidTimezone, timezoneOptions, toScheduleAt, wallClockIn } from '../time'

const props = withDefaults(defineProps<{
  /** Contenido a programar. Con `editableContentId` la persona lo escribe. */
  contentId: string | null
  editableContentId?: boolean
  /** Motivo por el que todavía no se puede programar (contenido demo, sin cargar…). */
  blockedReason?: string | null
}>(), {
  editableContentId: false,
  blockedReason: null,
})

const emit = defineEmits<{
  scheduled: [publication: ScheduleResponse & { contentId: string }]
  track: [publishId: string]
}>()

const { session, openSessionDialog } = useSession()
const accountId = computed(() => session.account?.id ?? null)
const recent = useRecentPublications(accountId)

const timezone = ref(browserTimezone())
const initial = wallClockIn(timezone.value, new Date(Date.now() + 60 * 60 * 1000))
const date = ref(initial.date)
const time = ref(initial.time)
const typedContentId = ref('')
const submitting = ref(false)
const errorMessage = ref('')
const result = ref<(ScheduleResponse & { contentId: string }) | null>(null)

const zones = timezoneOptions()
const effectiveContentId = computed(() => (props.editableContentId ? typedContentId.value : props.contentId ?? '').trim())
const isAuthenticated = computed(() => session.status === 'authenticated')
const sessionPending = computed(() => session.status === 'unknown' || session.status === 'restoring')
const canSubmit = computed(() =>
  isAuthenticated.value && !props.blockedReason && Boolean(effectiveContentId.value) && Boolean(date.value) && Boolean(time.value) && !submitting.value,
)

watch(() => props.contentId, () => {
  result.value = null
  errorMessage.value = ''
})

function setInMinutes(minutes: number): void {
  const clock = wallClockIn(timezone.value, new Date(Date.now() + minutes * 60 * 1000))
  date.value = clock.date
  time.value = clock.time
}

async function submit(): Promise<void> {
  if (!canSubmit.value) return
  errorMessage.value = ''
  result.value = null
  if (!isValidTimezone(timezone.value)) {
    errorMessage.value = 'La zona horaria no es válida.'
    return
  }
  const clock = { date: date.value, time: time.value }
  if (isPastInZone(clock, timezone.value)) {
    errorMessage.value = `Esa hora ya pasó en ${timezone.value}. Elige una hora futura.`
    return
  }
  submitting.value = true
  const contentId = effectiveContentId.value
  try {
    const response = await schedulePublication({ contentId, scheduleAt: toScheduleAt(clock), timezone: timezone.value })
    result.value = { ...response, contentId }
    recent.remember({
      publishId: response.publishId,
      contentId,
      scheduleAt: response.scheduleAt,
      timezone: response.timezone,
      createdAt: new Date().toISOString(),
    })
    emit('scheduled', result.value)
  } catch (error) {
    errorMessage.value = publicationErrorMessage(error)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="schedule-card" aria-labelledby="schedule-title">
    <header><CalendarClock :size="20" /><h2 id="schedule-title">Programar publicación</h2></header>
    <p class="schedule-help">El Módulo 3 publicará el video en YouTube a la hora elegida y reintentará solo si el error es transitorio.</p>

    <div v-if="blockedReason" class="schedule-note" role="status"><AlertCircle :size="16" /><span>{{ blockedReason }}</span></div>
    <div v-else-if="sessionPending" class="schedule-note" role="status"><span>Comprobando la sesión…</span></div>
    <div v-else-if="!isAuthenticated" class="schedule-note">
      <LogIn :size="16" />
      <span>Inicia sesión para programar. La publicación quedará asociada a tu cuenta.</span>
      <button class="text-button" type="button" @click="openSessionDialog('login')">Iniciar sesión</button>
    </div>

    <form class="schedule-form" @submit.prevent="submit">
      <label v-if="editableContentId">ID del contenido
        <input v-model="typedContentId" autocomplete="off" maxlength="64" placeholder="contentId del Módulo 1" :disabled="submitting" />
      </label>
      <div class="schedule-row">
        <label>Fecha<input v-model="date" type="date" required :disabled="submitting" /></label>
        <label>Hora<input v-model="time" type="time" required :disabled="submitting" /></label>
      </div>
      <label>Zona horaria
        <select v-model="timezone" :disabled="submitting">
          <option v-for="zone in zones" :key="zone" :value="zone">{{ zone }}</option>
        </select>
      </label>
      <div class="quick-times" aria-label="Atajos de hora">
        <Timer :size="15" aria-hidden="true" />
        <button type="button" :disabled="submitting" @click="setInMinutes(2)">En 2 min</button>
        <button type="button" :disabled="submitting" @click="setInMinutes(60)">En 1 hora</button>
      </div>

      <div v-if="errorMessage" class="schedule-error" role="alert"><AlertCircle :size="16" /><span>{{ errorMessage }}</span></div>

      <button class="schedule-submit" type="submit" :disabled="!canSubmit">{{ submitting ? 'Programando…' : 'Programar publicación' }}</button>
    </form>

    <div v-if="result" class="schedule-success" role="status">
      <Check :size="18" />
      <div>
        <strong>{{ stateInfo(result.state).label }} para {{ formatInZone(result.scheduleAt, result.timezone) }}</strong>
        <small>ID de publicación: <code>{{ result.publishId }}</code></small>
        <button class="text-button" type="button" @click="emit('track', result.publishId)"><Radar :size="15" /> Ver seguimiento</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.schedule-card { display: grid; gap: 12px; padding: 17px; border: 1px solid var(--color-border-default); border-radius: var(--radius-lg); background: var(--color-background-surface); }
.schedule-card header { display: flex; align-items: center; gap: 9px; color: var(--color-action-primary); }
.schedule-card h2 { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-heading-3); }
.schedule-help { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-small); }
.schedule-note { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; border-radius: var(--radius-md); color: var(--color-status-info-text); background: var(--color-status-info-soft); font-size: var(--font-size-small); }
.schedule-form { display: grid; gap: 12px; }
.schedule-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
label { display: grid; gap: 6px; font-size: var(--font-size-small); font-weight: var(--font-weight-medium); }
input, select { width: 100%; min-height: 40px; padding: 8px 10px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-background-surface); }
.quick-times { display: flex; align-items: center; gap: 8px; color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.quick-times button { padding: 4px 10px; border: 1px solid var(--color-border-default); border-radius: var(--radius-full); background: var(--color-background-sunken); color: var(--color-text-primary); cursor: pointer; }
.schedule-error { display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border-radius: var(--radius-md); color: var(--color-status-danger-text); background: var(--color-status-danger-soft); font-size: var(--font-size-small); }
.schedule-submit { min-height: 42px; border: 0; border-radius: var(--radius-md); background: var(--color-action-primary); color: var(--color-action-primary-content); font-weight: var(--font-weight-semibold); cursor: pointer; }
.schedule-submit:hover:not(:disabled) { background: var(--color-action-primary-hover); }
.schedule-submit:disabled { background: var(--color-action-primary-disabled); color: var(--color-action-primary-disabled-content); cursor: not-allowed; }
.schedule-success { display: flex; gap: 10px; padding: 12px; border-radius: var(--radius-md); color: var(--color-status-success-text); background: var(--color-status-success-soft); }
.schedule-success div { display: grid; gap: 4px; }
.schedule-success small { color: var(--color-text-secondary); }
.schedule-success code { font-family: var(--font-family-mono); word-break: break-all; }
.text-button { display: inline-flex; align-items: center; gap: 5px; padding: 0; border: 0; background: transparent; color: var(--color-action-primary); font-weight: var(--font-weight-semibold); cursor: pointer; justify-self: start; }
@media (max-width: 420px) { .schedule-row { grid-template-columns: 1fr; } }
</style>
