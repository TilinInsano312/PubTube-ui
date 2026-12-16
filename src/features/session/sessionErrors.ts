import { ApiError } from '../../shared/api/http'

/** Límites de `POST /api/auth/register` del Módulo 3 (RegisterRequest). */
export const DISPLAY_NAME_MAX_LENGTH = 80
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

/** Traduce los errores de `/api/auth/*` a mensajes para la persona. */
export function sessionErrorMessage(error: unknown, action: 'login' | 'register'): string {
  if (error instanceof ApiError) {
    if (action === 'register' && error.status === 409) return 'Ese correo ya tiene una cuenta. Inicia sesión.'
    if (action === 'login' && error.status === 401) return 'Correo o contraseña incorrectos.'
    if (error.status === 429) return 'Demasiados intentos. Espera un momento y vuelve a probar.'
    if (error.status >= 500) return 'El servicio de cuentas no respondió. Inténtalo de nuevo en unos segundos.'
    return error.message
  }
  if (error instanceof TypeError) return 'No se pudo conectar con el servicio de cuentas. Revisa VITE_API_BASE_URL.'
  return error instanceof Error ? error.message : 'No se pudo completar la operación.'
}

/** Mismo patrón que valida el backend: un solo @ y un punto en el dominio. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim())
}
