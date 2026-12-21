export interface WorkerPhone {
  label: string
  number: string
}

export type WorkerType = 'TBD' | 'W-2' | '1099'

export type DayStatus =
  | 'Scheduled'
  | 'Weather Delay'
  | 'Completed'
  | 'Cancelled'

export type AttendanceStatus =
  | 'Assigned'
  | 'Out Sick'
  | 'Weather Delay'
  | 'Excused'
  | 'No-Show'

export interface InHouseWorker {
  id: string
  first_name: string | null
  last_name: string | null
  full_name: string
  street_address: string | null
  city: string | null
  state: string | null
  zip: string | null
  phone_numbers: WorkerPhone[]
  email: string | null
  role_title: string | null
  worker_type: WorkerType
  profile_id: string | null
  is_active: boolean
  notes: string | null
  external_payroll_id: string | null
  quickbooks_ref_id: string | null
  created_at?: string
  updated_at?: string
}

export interface InHouseWorkerPayRate {
  id: string
  worker_id: string
  hourly_rate: number | null
  paid_by: string | null
  effective_date: string
  notes: string | null
  updated_by: string | null
  created_at?: string
  updated_at?: string
}

export interface InHouseCrew {
  id: string
  name: string
  description: string | null
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export interface InHouseCrewMember {
  id: string
  crew_id: string
  worker_id: string
  is_foreman: boolean
  crew_role: string | null
  created_at?: string
}

export interface JobCrewDay {
  id: string
  job_id: string
  work_date: string
  source_crew_id: string | null
  day_status: DayStatus
  notes: string | null
  created_at?: string
  updated_at?: string
}

export interface JobCrewDayMember {
  id: string
  job_crew_day_id: string
  worker_id: string
  source_crew_id: string | null
  crew_role: string | null
  is_foreman: boolean
  is_acting_foreman: boolean
  attendance_status: AttendanceStatus
  actual_hours: number | null
  notes: string | null
  created_at?: string
  updated_at?: string
}

export interface JobCrewDayPaySnapshot {
  id: string
  job_crew_day_member_id: string
  hours_snapshot: number | null
  hourly_rate_at_date: number | null
  total_pay: number | null
  locked_by: string | null
  updated_at?: string
}

export interface ProfileOption {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
  job_title: string | null
  role: string | null
  employment_type: string | null
  is_active: boolean | null
  is_super_admin?: boolean | null
  application_status?: string | null
}

export interface JobSummary {
  id: string
  title: string | null
  job_number: string | null
  location: string | null
  job_city: string | null
  job_state: string | null
  status: string | null
}

export const FIELD_ROLES = [
  'Foreman',
  'Bore Lead',
  'HDD Operator',
  'Locator',
  'Excavator / Trencher Operator',
  'Helper / Laborer',
  'CDL Driver',
  'Mechanic',
  'Project Manager',
  'Admin / Office',
] as const

export const WORKER_TYPES: WorkerType[] = ['TBD', 'W-2', '1099']

export const PAID_BY_OPTIONS = [
  'TBD',
  'Kathy / Main Payroll',
  'Kyle',
] as const

export const DAY_STATUSES: DayStatus[] = [
  'Scheduled',
  'Weather Delay',
  'Completed',
  'Cancelled',
]

export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'Assigned',
  'Out Sick',
  'Weather Delay',
  'Excused',
  'No-Show',
]

export const PHONE_LABELS = [
  'Secondary',
  'Home',
  'Work',
  'Emergency Contact',
  'Primary Cell',
  'Other',
] as const

export function splitFullName(fullName: string | null | undefined): {
  first_name: string
  last_name: string
} {
  const clean = (fullName || '').trim().replace(/\s+/g, ' ')
  if (!clean) return { first_name: '', last_name: '' }
  const parts = clean.split(' ')
  if (parts.length === 1) return { first_name: parts[0], last_name: '' }
  return {
    first_name: parts[0],
    last_name: parts.slice(1).join(' '),
  }
}

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function eachDateInRange(start: string, end: string, maxDays = 31): string[] {
  if (!start) return []
  if (!end || end <= start) return [start]
  const [sy, sm, sd] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  const cur = new Date(sy, sm - 1, sd)
  const stop = new Date(ey, em - 1, ed)
  const out: string[] = []
  while (cur <= stop && out.length < maxDays) {
    out.push(getLocalDateString(cur))
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

export function normalizePhoneNumbers(raw: unknown): WorkerPhone[] {
  if (!Array.isArray(raw)) return []
  const cleaned: WorkerPhone[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const number = typeof rec.number === 'string' ? rec.number.trim() : ''
    const label =
      typeof rec.label === 'string' && rec.label.trim()
        ? rec.label.trim()
        : 'Primary Cell'
    if (number) {
      cleaned.push({ label, number })
    }
  }
  return cleaned
}

export function formatWorkerAddress(w: {
  street_address?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
}): string {
  const cityState = [w.city?.trim(), w.state?.trim()].filter(Boolean).join(', ')
  const cityStateZip = [cityState, w.zip?.trim()].filter(Boolean).join(' ')
  return [w.street_address?.trim(), cityStateZip].filter(Boolean).join(', ')
}

export function getLatestHourlyRate(
  rates: InHouseWorkerPayRate[],
  workerId: string
): InHouseWorkerPayRate | null {
  const matches = rates
    .filter((r) => r.worker_id === workerId && r.hourly_rate !== null)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date))
  return matches[0] || null
}

export function getLatestPaidBy(
  rates: InHouseWorkerPayRate[],
  workerId: string
): string | null {
  const matches = rates
    .filter((r) => r.worker_id === workerId && Boolean(r.paid_by?.trim()))
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date))
  return matches[0]?.paid_by?.trim() || null
}

export function getEffectiveRateForDate(
  rates: InHouseWorkerPayRate[],
  workerId: string,
  workDate: string
): InHouseWorkerPayRate | null {
  const matches = rates
    .filter(
      (r) =>
        r.worker_id === workerId &&
        r.hourly_rate !== null &&
        r.effective_date <= workDate
    )
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date))
  return matches[0] || null
}

export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `$${Number(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatJobLabel(job: JobSummary | undefined | null): string {
  if (!job) return 'Unknown Job'
  const prefix = job.job_number ? `#${job.job_number} — ` : ''
  return `${prefix}${job.title || 'Untitled Job'}`
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map((cell) => cell.trim())
  }
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

export interface ParsedBulkWorker {
  first_name: string
  last_name: string | null
  full_name: string
  phone_numbers: WorkerPhone[]
  street_address: string | null
  city: string | null
  state: string | null
  zip: string | null
  email: string | null
  role_title: string | null
}

export function parseBulkRosterText(raw: string): ParsedBulkWorker[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return []

  const delimiter = lines[0].includes('\t') ? '\t' : ','
  const firstCells = splitDelimitedLine(lines[0], delimiter)
  const lowerFirst = firstCells.map((c) => c.toLowerCase())

  const looksLikeHeader = lowerFirst.some(
    (h) =>
      h.includes('name') ||
      h.includes('phone') ||
      h.includes('address') ||
      h.includes('street') ||
      h.includes('city') ||
      h.includes('zip')
  )

  const headers = looksLikeHeader ? lowerFirst : []
  const dataLines = looksLikeHeader ? lines.slice(1) : lines

  const results: ParsedBulkWorker[] = []

  for (const line of dataLines) {
    const cells = splitDelimitedLine(line, delimiter)
    if (cells.every((c) => !c)) continue

    if (looksLikeHeader) {
      let firstName = ''
      let lastName = ''
      let fullName = ''
      let street: string | null = null
      let city: string | null = null
      let state: string | null = null
      let zip: string | null = null
      let email: string | null = null
      let roleTitle: string | null = null
      const phones: WorkerPhone[] = []

      headers.forEach((h, idx) => {
        const val = (cells[idx] || '').trim()
        if (!val) return
        if (h.includes('first') && h.includes('name')) {
          firstName = val
        } else if (h.includes('last') && h.includes('name')) {
          lastName = val
        } else if (
          h.includes('name') &&
          !h.includes('company') &&
          !h.includes('emergency')
        ) {
          fullName = fullName ? `${fullName} ${val}` : val
        } else if (
          h.includes('phone') ||
          h.includes('cell') ||
          h.includes('mobile') ||
          h.includes('tel')
        ) {
          const originalLabel = firstCells[idx]?.trim() || `Phone ${phones.length + 1}`
          phones.push({ label: originalLabel, number: val })
        } else if (h.includes('street') || h.includes('address')) {
          street = street ? `${street}, ${val}` : val
        } else if (h.includes('city')) {
          city = val
        } else if (h.includes('state')) {
          state = val.toUpperCase()
        } else if (h.includes('zip') || h.includes('postal')) {
          zip = val
        } else if (h.includes('email')) {
          email = val
        } else if (h.includes('role') || h.includes('title')) {
          roleTitle = val
        }
      })

      if (firstName || lastName) {
        const combined = [firstName, lastName].filter(Boolean).join(' ')
        results.push({
          first_name: firstName || combined,
          last_name: lastName || null,
          full_name: combined,
          phone_numbers: phones,
          street_address: street,
          city,
          state,
          zip,
          email,
          role_title: roleTitle,
        })
      } else if (fullName) {
        const parts = splitFullName(fullName)
        results.push({
          first_name: parts.first_name,
          last_name: parts.last_name || null,
          full_name: fullName,
          phone_numbers: phones,
          street_address: street,
          city,
          state,
          zip,
          email,
          role_title: roleTitle,
        })
      }
    } else {
      const col0 = (cells[0] || '').trim()
      if (!col0) continue
      const col1 = (cells[1] || '').trim()
      const col1LooksLikePhone = /\d{3}/.test(col1)
      if (!col1LooksLikePhone && cells.length <= 2) {
        const combined = [col0, col1].filter(Boolean).join(' ')
        results.push({
          first_name: col0,
          last_name: col1 || null,
          full_name: combined,
          phone_numbers: [],
          street_address: null,
          city: null,
          state: null,
          zip: null,
          email: null,
          role_title: null,
        })
      } else {
        const parts = splitFullName(col0)
        const phones: WorkerPhone[] = []
        if (col1) phones.push({ label: 'Primary Cell', number: col1 })
        if (cells[2]?.trim()) {
          phones.push({ label: 'Secondary', number: cells[2].trim() })
        }
        results.push({
          first_name: parts.first_name,
          last_name: parts.last_name || null,
          full_name: col0,
          phone_numbers: phones,
          street_address: cells[3]?.trim() || null,
          city: cells[4]?.trim() || null,
          state: cells[5]?.trim() ? cells[5].trim().toUpperCase() : null,
          zip: cells[6]?.trim() || null,
          email: null,
          role_title: null,
        })
      }
    }
  }

  return results
}

export const DAY_STATUS_LABELS: Record<DayStatus, string> = {
  Scheduled: 'Active / Assigned',
  'Weather Delay': 'Weather Delay',
  Completed: 'Completed',
  Cancelled: 'Cancelled',
}

export function formatDayStatus(status: string | null | undefined): string {
  if (!status) return 'Active / Assigned'
  return DAY_STATUS_LABELS[status as DayStatus] || status
}
