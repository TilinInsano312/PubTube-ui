import { apiRequest } from '../../shared/api/http'

/**
 * Cuentas y sesiones de usuario del Módulo 3 (issue #11, ADR-0009).
 * Contrato: docs/contratos/rest.md y docs/gateway-auth-usuarios.md del
 * repositorio DPMod3-2026.
 */

export type AccountRole = 'user' | 'admin' | string

export interface Account {
  id: string
  email: string
  displayName: string
  role: AccountRole
  createdAt: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  expires_in: number
}

interface AccountEnvelope {
  status: string
  data: Account
}

export interface RegisterPayload {
  displayName: string
  email: string
  password: string
}

export interface LoginPayload {
  email: string
  password: string
  remember: boolean
}

/** `refresh` y `logout` exigen esta cabecera contra CSRF (cualquier valor). */
const CSRF_HEADER = { 'X-CSRF-Protection': '1' }

export async function registerAccount(payload: RegisterPayload): Promise<Account> {
  const response = await apiRequest<AccountEnvelope>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return response.data
}

export function login(payload: LoginPayload): Promise<TokenResponse> {
  return apiRequest<TokenResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
    // La respuesta deja la cookie HttpOnly `pubtube_refresh`.
    credentials: 'include',
  })
}

export function refreshSession(): Promise<TokenResponse> {
  return apiRequest<TokenResponse>('/api/auth/refresh', {
    method: 'POST',
    headers: CSRF_HEADER,
    credentials: 'include',
  })
}

export async function logout(): Promise<void> {
  await apiRequest<void>('/api/auth/logout', {
    method: 'POST',
    headers: CSRF_HEADER,
    credentials: 'include',
  })
}

export async function getAccount(signal?: AbortSignal): Promise<Account> {
  const response = await apiRequest<AccountEnvelope>('/api/auth/me', { signal })
  return response.data
}
