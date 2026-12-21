/** Utilidades de fecha y zona horaria para programar publicaciones. */

export interface WallClock {
  /** `YYYY-MM-DD` */
  date: string
  /** `HH:mm` */
  time: string
}

export const COMMON_TIMEZONES = [
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Lima',
  'America/Bogota',
  'America/Mexico_City',
  'Europe/Madrid',
  'UTC',
]

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export function timezoneOptions(): string[] {
  return [...new Set([browserTimezone(), ...COMMON_TIMEZONES])]
}

/** Fecha y hora de pared de `instant` en la zona `timezone`. */
export function wallClockIn(timezone: string, instant: Date = new Date()): WallClock {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}

/**
 * `scheduleAt` sin offset: el Módulo 3 lo interpreta en `timezone`
 * (contrato de `POST /api/publish/schedule`). Así la hora que eligió la
 * persona no depende de la zona del navegador.
 */
export function toScheduleAt(clock: WallClock): string {
  return `${clock.date}T${clock.time}:00`
}

/** `true` si la hora de pared elegida ya pasó en esa zona. */
export function isPastInZone(clock: WallClock, timezone: string, now: Date = new Date()): boolean {
  const current = wallClockIn(timezone, now)
  return `${clock.date}T${clock.time}` <= `${current.date}T${current.time}`
}

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

/** Muestra un instante ISO en la zona de la publicación. */
export function formatInZone(iso: string, timezone: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const options: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
  try {
    return `${new Intl.DateTimeFormat('es-ES', { ...options, timeZone: timezone }).format(date)} (${timezone})`
  } catch {
    return `${iso} (zona desconocida: ${timezone})`
  }
}
