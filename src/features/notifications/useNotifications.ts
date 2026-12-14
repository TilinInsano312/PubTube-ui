import { computed, reactive, ref, watch, type InjectionKey } from 'vue'
import { ApiError } from '../../shared/api/http'
import { getAccount } from '../session/session.api'
import { useSession } from '../session/useSession'
import { consume, historyPage, openStream, type Notification } from './api/notifications.api'

export const notificationsKey: InjectionKey<ReturnType<typeof useNotifications>> = Symbol()

function retryDelay(error: unknown, failures: number) {
  const fallback = 1000 * 2 ** failures
  if (!(error instanceof ApiError) || error.status !== 429) return fallback
  const value = String(error.body.retryAfter ?? '')
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now()
  return Math.max(fallback, delay || 0)
}

export function useNotifications() {
  const { session, withSession } = useSession()
  const records = reactive(new Map<string, Notification>())
  const items = computed(() => [...records.values()].sort((a, b) =>
    Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id)))
  const unread = computed(() => items.value.filter(item => !item.read).length)
  const status = ref('')
  const notice = ref('')
  const stopped = ref(false)
  let retry = () => {}

  watch(() => session.account?.id, (user, _, cleanup) => {
    records.clear()
    status.value = notice.value = ''
    stopped.value = false
    if (!user) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: ReturnType<typeof setTimeout>
    let dismissal: ReturnType<typeof setTimeout>
    let cursor = ''
    let synced = false
    let checkSession = false
    let failures = 0
    let reset = false

    cleanup(() => {
      controller.abort()
      clearTimeout(timer)
      clearTimeout(dismissal)
      retry = () => {}
      records.clear()
    })

    function merge(item: Notification, live: boolean) {
      const previous = records.get(item.id)
      records.set(item.id, previous?.read ? { ...item, read: true } : item)
      if (live && !previous && !item.read) {
        notice.value = item.subject
        clearTimeout(dismissal)
        dismissal = setTimeout(() => { notice.value = '' }, 5000)
      }
    }

    const recipient = user
    async function connect() {
      if (signal.aborted) return
      status.value = synced ? 'Reconectando' : 'Cargando'
      try {
        if (checkSession) {
          const account = await withSession(() => getAccount(signal))
          if (signal.aborted) return
          if (account.id !== user) throw new ApiError('Cuenta distinta', 403, {})
          checkSession = false
        }
        if (!synced) {
          for (let offset = 0; ; offset += 100) {
            const page = await withSession(() => historyPage(recipient, offset, signal))
            if (signal.aborted) return
            page.forEach(item => merge(item, false))
            if (page.length < 100) break
          }
          synced = true
        }
        const stream = await withSession(() => openStream(cursor, signal))
        if (signal.aborted) return
        status.value = 'Conectado'
        checkSession = true
        await consume(stream, recipient, item => {
          if (signal.aborted) return
          merge(item, true)
          cursor = item.id
          reset = false
          failures = 0
        }, () => { failures = 0 })
      } catch (error) {
        if (signal.aborted) return
        const code = error instanceof ApiError ? error.status : 0
        if (code === 400 && cursor && !reset) {
          cursor = ''
          synced = false
          reset = true
          return void connect()
        }
        if ([400, 401, 403].includes(code)) {
          status.value = code === 403 ? 'Sin autorización' : code === 401 ? 'Sesión expirada' : 'Solicitud inválida'
          return
        }
        schedule(error)
        return
      }
      if (!signal.aborted) schedule()
    }

    function schedule(error?: unknown) {
      if (failures >= 5) {
        stopped.value = true
        status.value = 'Servicio no disponible'
        return
      }
      status.value = error instanceof ApiError && error.status === 503
        ? 'Servicio no disponible. Reconectando' : 'Reconectando'
      timer = setTimeout(connect, retryDelay(error, failures++))
    }

    retry = () => {
      if (!stopped.value) return
      failures = 0
      stopped.value = false
      void connect()
    }
    void connect()
  }, { immediate: true, flush: 'sync' })

  return { items, unread, status, notice, stopped, retry: () => retry() }
}
