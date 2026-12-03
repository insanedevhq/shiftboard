import { TZDate } from '@date-fns/tz'
import { addDays, format, startOfWeek } from 'date-fns'

/** Wall-clock "2026-12-03T07:00" (from <input type="datetime-local">) in the team's zone -> UTC ISO. */
export function localInputToIso(value: string, tz: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (!m) throw new Error('Invalid date')
  const [, y, mo, d, h, mi] = m.map(Number)
  return new Date(new TZDate(y, mo - 1, d, h, mi, tz).getTime()).toISOString()
}

/** UTC ISO -> value for <input type="datetime-local"> in the team's zone. */
export function isoToLocalInput(iso: string, tz: string): string {
  return format(new TZDate(new Date(iso), tz), "yyyy-MM-dd'T'HH:mm")
}

export function fmt(iso: string, tz: string, pattern: string): string {
  return format(new TZDate(new Date(iso), tz), pattern)
}

/** Monday 00:00 of the week containing `day` (yyyy-MM-dd) or today, in the team's zone. */
export function weekOf(tz: string, day?: string | null) {
  let base: TZDate = TZDate.tz(tz)
  const m = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null
  if (m) base = new TZDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, tz)
  const start = startOfWeek(base, { weekStartsOn: 1 })
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  return {
    start: new Date(start.getTime()).toISOString(),
    end: new Date(addDays(start, 7).getTime()).toISOString(),
    days: days.map((d) => ({ key: format(d, 'yyyy-MM-dd'), label: format(d, 'EEE'), date: format(d, 'd MMM') })),
    prev: format(addDays(start, -7), 'yyyy-MM-dd'),
    next: format(addDays(start, 7), 'yyyy-MM-dd'),
    title: `${format(start, 'd MMM')} – ${format(addDays(start, 6), 'd MMM yyyy')}`,
    today: format(TZDate.tz(tz), 'yyyy-MM-dd'),
    now: Date.now(),
  }
}

export function dayKey(iso: string, tz: string) {
  return fmt(iso, tz, 'yyyy-MM-dd')
}

export function hours(startIso: string, endIso: string) {
  return (new Date(endIso).getTime() - new Date(startIso).getTime()) / 3_600_000
}
