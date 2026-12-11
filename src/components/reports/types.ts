export interface JobHeaderContext {
  id: string
  title: string
  contract_name: string | null
  job_number: string | null
  ticket_811_number?: string | null
  ticket_811_url?: string | null
  exchange: string | null
  warehouse_number: string | null
  street_address: string | null
  location: string | null
  job_city: string | null
  job_county: string | null
  job_state: string | null
  assigned_org_id: string | null
}

export interface DailyUnitRow {
  id_code: string
  qty: string
  reel_number: string
  material_description: string
  pg_number: string
  explanation: string
}

export interface DailyEmployeeRow {
  employee_name: string
  start_time: string
  stop_time: string
  signature: string
}

export interface DailyReportRecord {
  id: string
  job_id: string
  org_id: string
  crew_type: string
  contract_name: string | null
  foreman_name: string | null
  work_date: string
  day_of_week: string | null
  crew_number: string | null
  job_number: string | null
  exchange: string | null
  street_address: string | null
  city: string | null
  county: string | null
  state: string | null
  warehouse_number: string | null
  arpa_info: string | null
  unit_rows: DailyUnitRow[]
  employee_rows: DailyEmployeeRow[]
  photo_paths: string[]
  supervisor_signature: string | null
  supervisor_signed_date: string | null
  status: string
  created_at: string
}

export interface DamageReportRecord {
  id: string
  job_id: string
  org_id: string
  crew_type: string
  job_number: string | null
  warehouse_number: string | null
  contract_name: string | null
  street_address: string | null
  city: string | null
  county: string | null
  state: string | null
  report_date: string
  machine_operator: string | null
  locate_date: string | null
  damage_datetime: string | null
  ticket_number: string | null
  locate_company: string | null
  utility_owner: string | null
  utility_damaged: string | null
  utility_size: string | null
  live_or_abandoned: string | null
  locate_accurate: boolean | null
  measurement_off_feet: number | null
  measurement_off_inches: number | null
  locates_painted: boolean
  locates_flagged: boolean
  pictures_taken: boolean
  pictures_count: number
  locate_sketch_attached: boolean
  locate_sketch_on_site: boolean
  hand_dig_24_inches: boolean | null
  line_exposed_by_hand: boolean | null
  damage_by: string | null
  cause_code: string | null
  operator_supervisor: string | null
  what_happened: string | null
  why_it_happened: string | null
  prevention_steps: string | null
  damage_comments: string | null
  photo_paths: string[]
  sketch_paths: string[]
  operator_signature: string | null
  operator_signed_date: string | null
  supervisor_signature: string | null
  supervisor_signed_date: string | null
  manager_signature: string | null
  manager_signed_date: string | null
  ok_to_pay: boolean | null
  ok_to_pay_date: string | null
  dept_code: string | null
  claim_number: string | null
  amount_paid: number | null
  date_closed: string | null
  check_number: string | null
  po_number: string | null
  status: string
  created_at: string
}

export interface GalleryItem {
  path: string
  url: string
  label: string
  category: 'Daily' | 'Damage' | 'Site'
  createdAt?: string
}

export const LOCATE_CAUSE_CODES = [
  { code: 'LO1', label: 'LO1 — Utility not marked' },
  { code: 'LO2', label: 'LO2 — Abandoned utility' },
  { code: 'LO3', label: 'LO3 — Mark off, but utility was not damaged' },
  { code: 'LO4', label: 'LO4 — Locate marks off' },
  { code: 'LO5', label: 'LO5 — Other (Explain)' },
]

export const DIG_CAUSE_CODES = [
  { code: 'D02', label: 'D02 — Out of dig area' },
  { code: 'D03', label: 'D03 — No locate requested' },
  { code: 'D04', label: 'D04 — Expired locate' },
  { code: 'D05', label: 'D05 — Digging prior to locate' },
  { code: 'D06', label: 'D06 — Hit on locate within 24" of mark' },
  { code: 'D07', label: 'D07 — Marks destroyed - drawing incorrect' },
  { code: 'D08', label: 'D08 — Unable to investigate / not notified' },
  { code: 'D09', label: 'D09 — Found all cables marked' },
  { code: 'D10', label: 'D10 — Other (Explain)' },
]

export function getDayOfWeekFromDate(dateStr: string): string {
  if (!dateStr) return ''
  const parsed = new Date(`${dateStr}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toLocaleDateString('en-US', { weekday: 'long' })
}
