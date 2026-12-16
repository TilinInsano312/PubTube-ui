export interface ApiErrorBody {
  statusCode?: number
  error?: string
  /** Sobre de error del Módulo 3: `{ status: "error", code, message }`. */
  code?: string
  message?: string | string[]
  existingContentId?: string
  [key: string]: unknown
}

type AccessTokenProvider = () => string | null

let accessTokenProvider: AccessTokenProvider | null = null

/**
 * Registra de dónde sale el JWT de la sesión. Cuando hay token, cada
 * petición lleva `Authorization: Bearer`, salvo que la llamada ya traiga
 * su propio encabezado. El token vive en memoria (ADR-0009 del Módulo 3).
 */
export function setAccessTokenProvider(provider: AccessTokenProvider | null): void {
  accessTokenProvider = provider
}

export class ApiError extends Error {
  readonly status: number
  readonly body: ApiErrorBody

  constructor(
    message: string,
    status: number,
    body: ApiErrorBody,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }

  get code(): string | undefined {
    return this.body.error ?? this.body.code
  }
}

function correlationId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `ui-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function backendUrl(path: string): string {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim()
  if (baseUrl === '/') {
    if (!path.startsWith('/api/') || path.includes('\\')) throw new Error('Ruta de API inválida.')
    return path
  }
  if (!baseUrl) {
    throw new Error('Configura VITE_API_BASE_URL para conectar con la API de PubTube.')
  }

  return `${baseUrl.replace(/\/+$/, '')}${path}`
}

export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('x-correlation-id', correlationId())
  if (init.body && !(init.body instanceof FormData) && !headers.has('content-type')) {
    headers.set('content-type', 'application/json')
  }
  const accessToken = accessTokenProvider?.()
  if (accessToken && !headers.has('authorization')) {
    headers.set('authorization', `Bearer ${accessToken}`)
  }

  return fetch(backendUrl(path), { ...init, headers })
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, init)
  const text = await response.text()
  let body: unknown = undefined

  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      body = { message: text }
    }
  }

  if (!response.ok) {
    const errorBody = (body && typeof body === 'object' ? body : {}) as ApiErrorBody
    const message = Array.isArray(errorBody.message)
      ? errorBody.message.join(' ')
      : errorBody.message || `La API respondió con estado ${response.status}.`
    throw new ApiError(message, response.status, errorBody)
  }

  return body as T
}
