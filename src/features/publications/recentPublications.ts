import { computed, ref, watch, type Ref } from 'vue'

/**
 * Publicaciones programadas desde este navegador.
 *
 * El Módulo 3 todavía no tiene un endpoint para listar las publicaciones de
 * un usuario (solo `GET /api/publish/{id}/status`). Para no obligar a copiar
 * cada `publishId`, la UI recuerda los que programó, por cuenta. Es una
 * comodidad local: no reemplaza a un listado del backend y no se comparte
 * entre equipos ni navegadores.
 */

export interface RecentPublication {
  publishId: string
  contentId: string
  scheduleAt: string
  timezone: string
  createdAt: string
}

const MAX_ITEMS = 20
const items = ref<RecentPublication[]>([])
let loadedFor: string | null = null

function storageKey(accountId: string): string {
  return `pubtube.module3.recent.${accountId}`
}

function read(accountId: string): RecentPublication[] {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey(accountId))
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((item): item is RecentPublication => typeof item?.publishId === 'string') : []
  } catch {
    return []
  }
}

function write(accountId: string, value: RecentPublication[]): void {
  try {
    globalThis.localStorage?.setItem(storageKey(accountId), JSON.stringify(value))
  } catch {
    // Sin almacenamiento (modo privado, cuota): la lista vive solo en memoria.
  }
}

export function useRecentPublications(accountId: Readonly<Ref<string | null>>) {
  function ensureLoaded(): void {
    const id = accountId.value
    if (id === loadedFor) return
    loadedFor = id
    items.value = id ? read(id) : []
  }

  function remember(entry: RecentPublication): void {
    ensureLoaded()
    const id = accountId.value
    if (!id) return
    items.value = [entry, ...items.value.filter((item) => item.publishId !== entry.publishId)].slice(0, MAX_ITEMS)
    write(id, items.value)
  }

  function forget(publishId: string): void {
    ensureLoaded()
    const id = accountId.value
    if (!id) return
    items.value = items.value.filter((item) => item.publishId !== publishId)
    write(id, items.value)
  }

  watch(accountId, ensureLoaded, { immediate: true })

  const list = computed<RecentPublication[]>(() => (accountId.value ? items.value : []))

  return { list, remember, forget }
}

/** Solo para pruebas. */
export function resetRecentPublicationsForTests(): void {
  items.value = []
  loadedFor = null
}
