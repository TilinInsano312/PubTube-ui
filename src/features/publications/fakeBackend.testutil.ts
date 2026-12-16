import { vi } from 'vitest'

/** Respuesta mínima que usa `apiRequest`. */
export interface FakeResponse {
  status: number
  body?: unknown
}

export interface RecordedCall {
  method: string
  path: string
  headers: Headers
  body: unknown
  credentials?: RequestCredentials
}

type Handler = (call: RecordedCall) => FakeResponse | Promise<FakeResponse>

/**
 * `fetch` falso que enruta por `MÉTODO /ruta`. Cada entrada puede ser una
 * respuesta fija, una lista (se consume en orden) o una función.
 */
export function installFakeBackend(routes: Record<string, FakeResponse | FakeResponse[] | Handler>) {
  const calls: RecordedCall[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const method = (init.method ?? 'GET').toUpperCase()
    const call: RecordedCall = {
      method,
      path: url.pathname,
      headers: new Headers(init.headers),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
      credentials: init.credentials,
    }
    calls.push(call)
    const route = routes[`${method} ${url.pathname}`]
    let response: FakeResponse
    if (!route) response = { status: 404, body: { status: 'error', code: 'NOT_FOUND', message: `Sin ruta ${method} ${url.pathname}` } }
    else if (typeof route === 'function') response = await route(call)
    else if (Array.isArray(route)) response = route.length > 1 ? route.shift()! : route[0]
    else response = route
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      text: async () => (response.body === undefined ? '' : JSON.stringify(response.body)),
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:5173')
  return { calls, fetchMock }
}

export const ACCOUNT = {
  id: '6a1f8a64-5c2a-4f39-9a55-7f0c2d1b9e10',
  email: 'ana@example.com',
  displayName: 'Ana Pérez',
  role: 'user',
  createdAt: '2026-12-01T12:00:00Z',
}

export function tokenResponse(token: string): FakeResponse {
  return { status: 200, body: { access_token: token, token_type: 'bearer', expires_in: 1800 } }
}

export const ACCOUNT_RESPONSE: FakeResponse = { status: 200, body: { status: 'ok', data: ACCOUNT } }
