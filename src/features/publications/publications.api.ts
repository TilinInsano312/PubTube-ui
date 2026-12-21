import { ApiError, apiRequest } from '../../shared/api/http'
import { useSession } from '../session/useSession'
import type { ModuleHealth, PublicationStatus, ScheduleRequest, ScheduleResponse } from './publications.types'

/**
 * Llamadas al Módulo 3. Todas las rutas `/api/publish/*` exigen JWT
 * (ADR-0005): el token lo agrega el cliente HTTP desde la sesión, y ante un
 * 401 se intenta un refresh antes de rendirse.
 */

const { withSession } = useSession()

export function schedulePublication(request: ScheduleRequest): Promise<ScheduleResponse> {
  return withSession(() =>
    apiRequest<ScheduleResponse>('/api/publish/schedule', {
      method: 'POST',
      body: JSON.stringify(request),
    }),
  )
}

export function getPublicationStatus(publishId: string): Promise<PublicationStatus> {
  return withSession(() =>
    apiRequest<PublicationStatus>(`/api/publish/${encodeURIComponent(publishId)}/status`),
  )
}

export function retryPublication(publishId: string): Promise<PublicationStatus> {
  return withSession(() =>
    apiRequest<PublicationStatus>(`/api/publish/${encodeURIComponent(publishId)}/now`, { method: 'POST' }),
  )
}

interface HealthEnvelope {
  status: string
  data: ModuleHealth
}

/** Salud del Módulo 3 tal como la publica el gateway (`/api/publish/health`). */
export async function getModuleHealth(): Promise<ModuleHealth> {
  const response = await withSession(() => apiRequest<HealthEnvelope>('/api/publish/health'))
  if (!response?.data || typeof response.data.schedulerRunning !== 'boolean') {
    throw new Error('La respuesta de salud del Módulo 3 no tiene el formato esperado.')
  }
  return response.data
}

/** Mensaje para la persona a partir de un error del Módulo 3. */
export function publicationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401:
        return 'Tu sesión no es válida o venció. Inicia sesión de nuevo.'
      case 404:
        return 'No existe una publicación con ese ID entre las tuyas.'
      case 409:
      case 422:
        // SCHEDULE_CONFLICT / INVALID_METADATA: el Módulo 3 explica el motivo.
        return error.message
      case 429:
        return 'Demasiadas solicitudes. Espera un momento.'
      default:
        return error.status >= 500 ? 'El Módulo 3 no respondió correctamente. Inténtalo de nuevo.' : error.message
    }
  }
  if (error instanceof TypeError) return 'No se pudo conectar con el Módulo 3. Revisa VITE_API_BASE_URL.'
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}
