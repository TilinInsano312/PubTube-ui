import { computed, onScopeDispose, ref } from 'vue'
import { publicationHistory } from '../../publications/publication-history'
import { useSession } from '../../session/useSession'
import { correlationUuid, fetchActivityHistory, rememberedReferences } from '../api/activity-history'
import type { ActivityEnvelope } from './activity'

const batchSize = 10

export function useRecentActivity() {
  const { session } = useSession()
  const events = ref<ActivityEnvelope[]>([])
  const loading = ref(false)
  const message = ref('')
  const remaining = ref<string[]>([])
  const hasMore = computed(() => remaining.value.length > 0)
  let request: AbortController | undefined

  async function load(more = false) {
    if (!session.account || loading.value) return
    request = new AbortController()
    const { signal } = request
    loading.value = true
    message.value = ''
    try {
      let references = remaining.value
      if (!more) {
        const saved = rememberedReferences(session.account.id)
        try {
          const publications = await publicationHistory(signal)
          const ids = publications
            .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
            .map(item => item.correlationId.toLowerCase())
            .filter(id => correlationUuid.test(id))
          references = [...new Set([...saved.slice(0, 5), ...ids, ...saved])]
        } catch (error) {
          if (!saved.length || signal.aborted) throw error
          references = saved
          message.value = 'Solo se pudieron consultar las referencias de esta pestaña.'
        }
      }
      const batch = references.slice(0, batchSize)
      const received: ActivityEnvelope[] = []
      let failed = 0
      // Limita las peticiones simultáneas sin bloquear el flujo en directo.
      for (let i = 0; i < batch.length; i += 2) {
        signal.throwIfAborted()
        const results = await Promise.allSettled(batch.slice(i, i + 2)
          .map(id => fetchActivityHistory(id, signal)))
        for (const result of results) {
          if (result.status === 'fulfilled') received.push(...result.value)
          else failed++
        }
      }
      if (signal.aborted) return
      remaining.value = references.slice(batch.length)
      if (failed) message.value = 'No se pudieron consultar todas las referencias. Vuelve a actualizar el historial.'
      else if (batch.length && !received.length) message.value = 'No hay eventos disponibles para las referencias consultadas.'
      if (!failed || received.length) {
        const combined = more || failed ? [...events.value, ...received] : received
        events.value = [...new Map(combined.map(event => [event.id, event])).values()]
      }
    } catch {
      if (!signal.aborted) message.value = 'No se pudo recuperar el historial de publicaciones. Puedes consultar una referencia individual.'
    } finally {
      loading.value = false
    }
  }

  onScopeDispose(() => request?.abort())
  return { events, message, loading, hasMore, load }
}
