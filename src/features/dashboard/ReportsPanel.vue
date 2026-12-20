<script setup lang="ts">
import { onActivated, reactive, ref, watch } from 'vue'
import { createSchedule, deleteSchedule, downloadRun, listRuns, listSchedules, runSchedule, updateSchedule } from '../../api/reports.api'
import type { ReportRun, ReportSchedule, ScheduleDraft } from '../../api/reports.api'
import { useSession } from '../session/useSession'

const { session } = useSession()
const schedules = ref<ReportSchedule[]>([])
const runs = ref<ReportRun[]>([])
const busy = ref(false)
const message = ref('')
const editing = ref<string | null>(null)
const draft = reactive<ScheduleDraft>({ name: '', frequency: 'daily', local_time: '09:00:00',
  timezone: 'America/Santiago', day_of_week: 0, day_of_month: 1, period_definition: 'previous_day',
  filters: {}, enabled: true, email_delivery_enabled: false })

async function refresh() {
  const ownerId = session.account?.id
  if (!ownerId) return
  busy.value = true
  message.value = ''
  try {
    const [newSchedules, newRuns] = await Promise.all([listSchedules(), listRuns()])
    if (session.account?.id !== ownerId) return
    schedules.value = newSchedules
    runs.value = newRuns
  } catch (error) { message.value = error instanceof Error ? error.message : 'No se pudieron cargar los informes.' }
  finally { busy.value = false }
}

function edit(schedule: ReportSchedule) {
  editing.value = schedule.id
  Object.assign(draft, { name: schedule.name, frequency: schedule.frequency, local_time: schedule.local_time,
    timezone: schedule.timezone, day_of_week: schedule.day_of_week, day_of_month: schedule.day_of_month,
    period_definition: schedule.period_definition, filters: schedule.filters, enabled: schedule.enabled,
    email_delivery_enabled: schedule.email_delivery_enabled })
}

async function save() {
  busy.value = true
  try {
    if (editing.value) await updateSchedule(editing.value, { ...draft })
    else await createSchedule({ ...draft })
    editing.value = null
    draft.name = ''
    await refresh()
  } catch (error) { message.value = error instanceof Error ? error.message : 'No se pudo guardar.' }
  finally { busy.value = false }
}

async function action(work: () => Promise<unknown>) {
  busy.value = true
  try { await work(); await refresh() }
  catch (error) { message.value = error instanceof Error ? error.message : 'No se pudo completar la acción.' }
  finally { busy.value = false }
}

watch(() => session.account?.id, () => {
  schedules.value = []
  runs.value = []
  if (session.account) void refresh()
})
onActivated(() => { if (session.account) void refresh() })
</script>

<template>
  <section class="reports-panel" aria-label="Informes programados">
    <h2>Informes programados</h2>
    <p v-if="message" role="alert">{{ message }}</p>
    <form class="reports-form" @submit.prevent="save">
      <label>Nombre <input v-model="draft.name" required maxlength="120" /></label>
      <label>Frecuencia <select v-model="draft.frequency"><option value="daily">Diaria</option><option value="weekly">Semanal</option><option value="monthly">Mensual</option></select></label>
      <label>Hora <input v-model="draft.local_time" type="time" required /></label>
      <label>Zona horaria <input v-model="draft.timezone" required /></label>
      <label v-if="draft.frequency === 'weekly'">Día de semana <select v-model.number="draft.day_of_week"><option v-for="(day, index) in ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo']" :key="day" :value="index">{{ day }}</option></select></label>
      <label v-if="draft.frequency === 'monthly'">Día del mes <input v-model.number="draft.day_of_month" type="number" min="1" max="31" required /></label>
      <label>Período <select v-model="draft.period_definition"><option value="previous_day">Día anterior</option><option value="previous_week">Semana anterior</option><option value="previous_month">Mes anterior</option></select></label>
      <label>Estado <select v-model="draft.filters.state"><option :value="undefined">Todos</option><option value="scheduled">Programadas</option><option value="published">Exitosas</option><option value="failed">Fallidas</option></select></label>
      <label><input v-model="draft.email_delivery_enabled" type="checkbox" /> Solicitar correo cuando exista un destinatario autorizado</label>
      <button type="submit" :disabled="busy">{{ editing ? 'Guardar cambios' : 'Crear programación' }}</button>
      <button v-if="editing" type="button" @click="editing = null">Cancelar</button>
    </form>
    <div v-for="schedule in schedules" :key="schedule.id" class="reports-row">
      <strong>{{ schedule.name }}</strong> · {{ schedule.frequency }} · Próxima: {{ schedule.next_run_at ?? 'Inactiva' }}
      <div class="reports-actions">
        <button :disabled="busy" @click="edit(schedule)">Editar</button>
        <button :disabled="busy" @click="action(() => updateSchedule(schedule.id, { enabled: !schedule.enabled }))">{{ schedule.enabled ? 'Desactivar' : 'Activar' }}</button>
        <button :disabled="busy" @click="action(() => runSchedule(schedule.id))">Ejecutar ahora</button>
        <button :disabled="busy" @click="action(() => deleteSchedule(schedule.id))">Eliminar</button>
      </div>
    </div>
    <h3>Historial</h3>
    <div v-for="run in runs" :key="run.id" class="reports-row">
      {{ run.created_at }} · PDF: {{ run.generation_status }} · Correo: {{ run.delivery_status }}
      <span v-if="run.last_error_code"> · {{ run.last_error_code }}</span>
      <button v-if="run.generation_status === 'generated'" :disabled="busy" @click="action(() => downloadRun(run.id))">Descargar</button>
    </div>
    <p v-if="!busy && !schedules.length">Aún no hay programaciones.</p>
  </section>
</template>

<style scoped>
.reports-panel { display: grid; gap: 1rem; padding: 1rem; border: 1px solid var(--color-border-default, #cbd5e1); border-radius: .75rem; }
.reports-form { display: flex; flex-wrap: wrap; gap: 1rem; align-items: end; }
.reports-form label { display: grid; gap: .25rem; min-width: 140px; }
.reports-form input, .reports-form select { padding: .5rem; border: 1px solid #94a3b8; border-radius: .4rem; }
.reports-row { border-top: 1px solid #cbd5e1; padding-top: .75rem; }
.reports-actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .4rem; }
button { cursor: pointer; padding: .5rem .8rem; border: 1px solid #64748b; border-radius: .4rem; background: #fff; color: #172554; }
button:disabled { cursor: wait; opacity: .5; }
</style>
