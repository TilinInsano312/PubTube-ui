import { onScopeDispose, ref } from 'vue'
import { ApiError } from '../../shared/api/http'
import { getPublicationStatus, publicationErrorMessage } from './publications.api'
import { isFinalState, isRetrying, type PublicationStatus } from './publications.types'

/**
 * Seguimiento de una publicación con consultas periódicas a
 * `GET /api/publish/{id}/status`.
 *
 * El Módulo 3 no ofrece WebSocket ni SSE: el estado solo se conoce
 * consultando. Se consulta rápido cuando el cambio es inminente, lento cuando
 * la hora programada está lejos o se espera un reintento con backoff, y se
 * deja de consultar en un estado final (`published`, `failed`).
 */

export interface PollingOptions {
  /** Intervalo cuando el cambio de estado es inminente. */
  fastMs?: number
  /** Intervalo cuando falta para la hora programada o hay un reintento en espera. */
  slowMs?: number
  /** Desde cuánto antes de la hora programada se pasa al intervalo rápido. */
  imminentMs?: number
}

export function nextPollDelay(status: PublicationStatus, now: number, options: Required<PollingOptions>): number | null {
  if (isFinalState(status.state)) return null
  if (status.state === 'publishing') return options.fastMs
  if (isRetrying(status)) return options.slowMs
  const remaining = Date.parse(status.scheduleAt) - now
  return Number.isFinite(remaining) && remaining > options.imminentMs ? options.slowMs : options.fastMs
}

export function usePublicationStatus(options: PollingOptions = {}) {
  const settings: Required<PollingOptions> = {
    fastMs: options.fastMs ?? 3_000,
    slowMs: options.slowMs ?? 30_000,
    imminentMs: options.imminentMs ?? 120_000,
  }

  const status = ref<PublicationStatus | null>(null)
  const loading = ref(false)
  const errorMessage = ref('')
  const lastUpdated = ref<Date | null>(null)
  const polling = ref(false)

  let currentId: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function stop(): void {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    polling.value = false
  }

  function scheduleNext(delay: number | null): void {
    stop()
    if (delay === null || currentId === null) return
    polling.value = true
    timer = setTimeout(() => {
      timer = undefined
      void fetchOnce()
    }, delay)
  }

  async function fetchOnce(): Promise<void> {
    const id = currentId
    if (id === null) return
    loading.value = true
    try {
      const result = await getPublicationStatus(id)
      if (id !== currentId) return
      status.value = result
      errorMessage.value = ''
      lastUpdated.value = new Date()
      scheduleNext(nextPollDelay(result, Date.now(), settings))
    } catch (error) {
      if (id !== currentId) return
      errorMessage.value = publicationErrorMessage(error)
      // 401 y 404 no se arreglan solos: se deja de consultar.
      const permanent = error instanceof ApiError && (error.status === 401 || error.status === 404)
      if (permanent) status.value = null
      scheduleNext(permanent ? null : settings.slowMs)
    } finally {
      if (id === currentId) loading.value = false
    }
  }

  async function track(publishId: string): Promise<void> {
    stop()
    currentId = publishId.trim() || null
    status.value = null
    errorMessage.value = ''
    lastUpdated.value = null
    await fetchOnce()
  }

  async function refresh(): Promise<void> {
    stop()
    await fetchOnce()
  }

  function clear(): void {
    stop()
    currentId = null
    status.value = null
    errorMessage.value = ''
    lastUpdated.value = null
  }

  onScopeDispose(clear)

  return { status, loading, errorMessage, lastUpdated, polling, track, refresh, clear }
}
