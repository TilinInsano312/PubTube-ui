import { reactive, readonly } from 'vue'
import { ApiError, setAccessTokenProvider } from '../../shared/api/http'
import {
  getAccount,
  login,
  logout,
  refreshSession,
  registerAccount,
  type Account,
  type LoginPayload,
  type RegisterPayload,
} from './session.api'

/**
 * Sesión de usuario compartida por toda la UI.
 *
 * - El `access_token` vive solo en memoria, nunca en localStorage
 *   (docs/gateway-auth-usuarios.md del Módulo 3).
 * - Al cargar la app y ante un 401 se intenta `POST /api/auth/refresh` con la
 *   cookie HttpOnly. Hay un único refresh en curso a la vez: dos refresh
 *   simultáneos con la misma cookie se toman como robo y cierran la sesión.
 */

export type SessionStatus = 'unknown' | 'restoring' | 'anonymous' | 'authenticated'
export type SessionDialogMode = 'login' | 'register'

interface SessionState {
  status: SessionStatus
  account: Account | null
  dialogOpen: boolean
  dialogMode: SessionDialogMode
}

const state = reactive<SessionState>({
  status: 'unknown',
  account: null,
  dialogOpen: false,
  dialogMode: 'login',
})

let accessToken: string | null = null
let refreshInFlight: Promise<boolean> | null = null

setAccessTokenProvider(() => accessToken)

let generation = 0

function clearSession(): void {
  generation++
  refreshInFlight = null
  accessToken = null
  state.account = null
  state.status = 'anonymous'
}

/** Pide un token nuevo con la cookie. Comparte la promesa si ya hay uno en curso. */
function refreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight
  const current = generation
  refreshInFlight = refreshSession()
    .then((tokens) => {
      if (current !== generation) return false
      accessToken = tokens.access_token
      return true
    })
    .catch(() => {
      if (current === generation) clearSession()
      return false
    })
    .finally(() => {
      if (current === generation) refreshInFlight = null
    })
  return refreshInFlight
}

async function loadAccount(): Promise<void> {
  const current = generation
  const account = await getAccount()
  if (current !== generation) return
  state.account = account
  state.status = 'authenticated'
}

/** Recupera la sesión al abrir la app, si la cookie sigue vigente. */
async function restoreSession(): Promise<void> {
  if (state.status !== 'unknown') return
  const current = generation
  state.status = 'restoring'
  const refreshed = await refreshAccessToken()
  if (!refreshed) return
  try {
    await loadAccount()
  } catch {
    if (current === generation) clearSession()
  }
}

async function signIn(payload: LoginPayload): Promise<void> {
  clearSession()
  const current = generation
  const tokens = await login(payload)
  if (current !== generation) return
  accessToken = tokens.access_token
  try {
    await loadAccount()
  } catch (error) {
    if (current === generation) clearSession()
    throw error
  }
  state.dialogOpen = false
}

async function signUp(payload: RegisterPayload, remember = false): Promise<void> {
  await registerAccount(payload)
  await signIn({ email: payload.email, password: payload.password, remember })
}

async function signOut(): Promise<void> {
  try {
    const pending = logout()
    clearSession()
    await pending
  } catch {
    // Si la cookie ya no servía, igual se descarta la sesión local.
  }
}

/**
 * Ejecuta una llamada protegida. Ante un 401 con sesión abierta intenta un
 * refresh y repite la llamada una sola vez.
 */
async function withSession<T>(call: () => Promise<T>): Promise<T> {
  const current = generation
  try {
    return await call()
  } catch (error) {
    const expired = error instanceof ApiError && error.status === 401 && accessToken !== null
    if (!expired || current !== generation) throw error
    const refreshed = await refreshAccessToken()
    if (!refreshed || current !== generation) throw error
    return call()
  }
}

function openSessionDialog(mode: SessionDialogMode = 'login'): void {
  state.dialogMode = mode
  state.dialogOpen = true
}

function closeSessionDialog(): void {
  state.dialogOpen = false
}

export function useSession() {
  return {
    session: readonly(state),
    restoreSession,
    signIn,
    signUp,
    signOut,
    withSession,
    openSessionDialog,
    closeSessionDialog,
  }
}

/** Solo para pruebas: deja el módulo como recién cargado. */
export function resetSessionForTests(): void {
  clearSession()
  state.status = 'unknown'
  state.account = null
  state.dialogOpen = false
  state.dialogMode = 'login'
}
