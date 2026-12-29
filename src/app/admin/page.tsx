'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AdminCommandHeader from '@/components/admin/AdminCommandHeader'
import SearchableAssignModal, {
  AssignableOrg,
} from '@/components/admin/SearchableAssignModal'
import ReportPdfModal from '@/components/reports/ReportPdfModal'
import ApplicationsReviewPanel, {
  ApplicationProfile,
} from '@/components/admin/ApplicationsReviewPanel'
import {
  DailyReportRecord,
  DamageReportRecord,
} from '@/components/reports/types'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import {
  Search,
  X,
  ArrowRight,
  Users,
  Briefcase,
  ClipboardList,
  AlertTriangle,
  Receipt,
  CheckCircle2,
  UserPlus,
  FileText,
  HardHat,
  Building2,
  UserCheck,
} from 'lucide-react'

type ActivePanel =
  | 'jobs'
  | 'subs'
  | 'reports'
  | 'pending_invoices'
  | 'paid_invoices'
  | 'apps'

interface OrgRow extends AssignableOrg {
  primary_phone?: string | null
  contact_email?: string | null
  status?: string | null
  city?: string | null
  state?: string | null
}

interface JobRow {
  id: string
  title: string
  job_number: string | null
  ticket_811_number?: string | null
  location: string | null
  job_city?: string | null
  job_state?: string | null
  status?: string | null
  assigned_org_id: string | null
  created_at?: string | null
}

interface BidRow {
  id: string
  job_id: string
  org_id?: string | null
  status?: string | null
  amount?: number | null
  bid_amount?: number | null
  created_at?: string | null
}

interface InvoiceRow {
  id: string
  job_id: string | null
  org_id: string | null
  invoice_number?: string | null
  amount?: number | null
  status?: string | null
  created_at?: string | null
}

function isInHouseReport(
  crewType: string | null | undefined,
  org?: OrgRow
): boolean {
  if (org?.company_type === 'In_House') return true
  const ct = (crewType || '').toLowerCase()
  return (
    ct.includes('in-house') ||
    ct.includes('in_house') ||
    ct.includes('in house') ||
    ct.includes('w2') ||
    ct.includes('w-2')
  )
}

export default function AdminDashboardPage() {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [activePanel, setActivePanel] = useState<ActivePanel>('jobs')
  const [appBucket, setAppBucket] = useState<'ALL' | 'IN_HOUSE' | 'SUB'>('ALL')

  const [globalSearch, setGlobalSearch] = useState('')
  const [canViewPayroll, setCanViewPayroll] = useState(false)

  useEffect(() => {
    let cancelled = false
    const loadPayrollGate = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const [{ data: prof }, { data: kathyRpc }, { data: payAllow }] = await Promise.all([
        supabase.from("profiles").select("is_super_admin, can_view_payroll").eq("id", user.id).maybeSingle(),
        supabase.rpc("is_kathy_super_admin"),
        supabase.rpc("is_payroll_authorized").then(({ data }) => ({ data: Boolean(data) })),
      ])
      if (cancelled) return
      setCanViewPayroll(Boolean(kathyRpc || prof?.is_super_admin || prof?.can_view_payroll || payAllow))
    }
    loadPayrollGate()
    return () => { cancelled = true }
  }, [])
  const [reportTab, setReportTab] = useState<'daily' | 'damage'>('daily')
  const [reportQuery, setReportQuery] = useState('')

  const [profiles, setProfiles] = useState<ApplicationProfile[]>([])
  const [orgs, setOrgs] = useState<OrgRow[]>([])
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [bids, setBids] = useState<BidRow[]>([])
  const [invoices, setInvoices] = useState<InvoiceRow[]>([])
  const [dailyReports, setDailyReports] = useState<DailyReportRecord[]>([])
  const [damageReports, setDamageReports] = useState<DamageReportRecord[]>([])

  const [assignJob, setAssignJob] = useState<JobRow | null>(null)
  const [selectedDaily, setSelectedDaily] =
    useState<DailyReportRecord | null>(null)
  const [selectedDamage, setSelectedDamage] =
    useState<DamageReportRecord | null>(null)

  const [markingReviewId, setMarkingReviewId] = useState<string | null>(null)

  const unreviewedDailies = useMemo(
    () => dailyReports.filter((r) => !(r as DailyReportRecord & { reviewed_at?: string | null }).reviewed_at),
    [dailyReports]
  )
  const unreviewedDamages = useMemo(
    () => damageReports.filter((r) => !(r as DamageReportRecord & { reviewed_at?: string | null }).reviewed_at),
    [damageReports]
  )

  const handleMarkReportReviewed = async (
    table: 'daily_reports' | 'damage_reports',
    id: string
  ) => {
    setMarkingReviewId(id)
    const nowIso = new Date().toISOString()
    const supabase = createClient()
    const { error } = await supabase
      .from(table)
      .update({ reviewed_at: nowIso })
      .eq('id', id)
    if (!error) {
      if (table === 'daily_reports') {
        setDailyReports((prev) =>
          prev.map((r) => (r.id === id ? ({ ...r, reviewed_at: nowIso } as DailyReportRecord) : r))
        )
      } else {
        setDamageReports((prev) =>
          prev.map((r) => (r.id === id ? ({ ...r, reviewed_at: nowIso } as DamageReportRecord) : r))
        )
      }
    }
    setMarkingReviewId(null)
  }
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setErrorMsg(null)
    const supabase = createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    const { data: myProf } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    if (myProf?.role !== 'Admin' && myProf?.role !== 'Internal_Admin') {
      router.push('/dashboard')
      return
    }

    const [
      profilesRes,
      orgsRes,
      jobsRes,
      bidsRes,
      invoicesRes,
      dailyRes,
      damageRes,
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase.from('organizations').select('*').order('name', { ascending: true }),
      supabase
        .from('jobs')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('job_bids')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('invoices')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('daily_reports')
        .select('*')
        .order('work_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('damage_reports')
        .select('*')
        .order('report_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ])

    const firstErr =
      profilesRes.error ||
      orgsRes.error ||
      jobsRes.error ||
      bidsRes.error ||
      invoicesRes.error ||
      dailyRes.error ||
      damageRes.error

    if (firstErr) {
      setErrorMsg(firstErr.message)
    }

    setProfiles((profilesRes.data || []) as ApplicationProfile[])
    setOrgs((orgsRes.data || []) as OrgRow[])
    setJobs((jobsRes.data || []) as JobRow[])
    setBids((bidsRes.data || []) as BidRow[])
    setInvoices((invoicesRes.data || []) as InvoiceRow[])
    setDailyReports((dailyRes.data || []) as DailyReportRecord[])
    setDamageReports((damageRes.data || []) as DamageReportRecord[])
    setLoading(false)
  }, [router])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const orgsById = useMemo(() => {
    const map: Record<string, OrgRow> = {}
    for (const o of orgs) map[o.id] = o
    return map
  }, [orgs])

  const jobsById = useMemo(() => {
    const map: Record<string, JobRow> = {}
    for (const j of jobs) map[j.id] = j
    return map
  }, [jobs])

  const subOrgs = useMemo(
    () => orgs.filter((o) => o.company_type === 'Subcontractor'),
    [orgs]
  )
  const approvedSubCount = useMemo(
    () => subOrgs.filter((o) => o.is_compliant).length,
    [subOrgs]
  )

  const pendingInvoices = useMemo(
    () => invoices.filter((i) => i.status !== 'Paid'),
    [invoices]
  )
  const paidInvoices = useMemo(
    () => invoices.filter((i) => i.status === 'Paid'),
    [invoices]
  )
  const pendingInvoiceTotal = useMemo(
    () => pendingInvoices.reduce((s, i) => s + Number(i.amount || 0), 0),
    [pendingInvoices]
  )
  const paidInvoiceTotal = useMemo(
    () => paidInvoices.reduce((s, i) => s + Number(i.amount || 0), 0),
    [paidInvoices]
  )

  const pendingInHouseApps = useMemo(
    () =>
      profiles.filter(
        (p) =>
          p.role !== 'Admin' &&
          p.role !== 'Internal_Admin' &&
          p.application_status === 'pending' &&
          p.employment_type === 'In_House'
      ),
    [profiles]
  )

  const pendingSubApps = useMemo(
    () =>
      profiles.filter(
        (p) =>
          p.role !== 'Admin' &&
          p.role !== 'Internal_Admin' &&
          p.application_status === 'pending' &&
          p.employment_type !== 'In_House'
      ),
    [profiles]
  )

  const bidsByJobId = useMemo(() => {
    const map: Record<string, number> = {}
    for (const b of bids) {
      map[b.job_id] = (map[b.job_id] || 0) + 1
    }
    return map
  }, [bids])

  const latestDailyByJobId = useMemo(() => {
    const map: Record<string, string> = {}
    for (const d of dailyReports) {
      const dateStr = (d.work_date || d.created_at || '').slice(0, 10)
      if (!dateStr) continue
      if (!map[d.job_id] || dateStr > map[d.job_id]) {
        map[d.job_id] = dateStr
      }
    }
    return map
  }, [dailyReports])

  const handleApplicationsUpdated = async () => {
    await loadDashboard()
    window.dispatchEvent(new Event('kstrench:apps-updated'))
  }

  const handleMarkInvoicePaid = async (inv: InvoiceRow) => {
    const supabase = createClient()
    setMarkingPaidId(inv.id)
    const { data: updated, error } = await supabase
      .from('invoices')
      .update({ status: 'Paid' })
      .eq('id', inv.id)
      .select('id')
      .maybeSingle()
    setMarkingPaidId(null)

    if (error || !updated) {
      triggerErrorPopup(
        error?.message || 'Could not update invoice status.',
        'Invoice Update Failed'
      )
      return
    }

    triggerSuccessPopup(
      `Invoice ${inv.invoice_number || inv.id.slice(0, 6)} marked as Paid.`,
      'Invoice Paid'
    )
    await loadDashboard()
  }

  const trimmedGlobal = globalSearch.trim().toLowerCase()

  const searchResults = useMemo(() => {
    if (!trimmedGlobal) return null

    const matchedJobs = jobs.filter((j) => {
      const assigned = j.assigned_org_id ? orgsById[j.assigned_org_id] : null
      return [
        j.job_number,
        j.title,
        j.ticket_811_number,
        j.location,
        j.job_city,
        j.job_state,
        j.status,
        assigned?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(trimmedGlobal)
    })

    const matchedDailies = dailyReports.filter((r) => {
      const org = orgsById[r.org_id]
      const job = jobsById[r.job_id]
      const crewNames = Array.isArray(r.employee_rows)
        ? r.employee_rows.map((e) => e?.employee_name || '').join(' ')
        : ''
      return [
        r.foreman_name,
        r.job_number,
        job?.job_number,
        job?.title,
        r.crew_number,
        org?.name,
        crewNames,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(trimmedGlobal)
    })

    const matchedDamages = damageReports.filter((r) => {
      const org = orgsById[r.org_id]
      const job = jobsById[r.job_id]
      return [
        r.machine_operator,
        r.operator_supervisor,
        r.job_number,
        job?.job_number,
        job?.title,
        r.ticket_number,
        r.utility_owner,
        r.utility_damaged,
        r.cause_code,
        org?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(trimmedGlobal)
    })

    const matchedSubs = subOrgs.filter((o) =>
      [o.name, o.contact_email, o.primary_phone, o.base_city, o.base_state]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(trimmedGlobal)
    )

    const matchedUsers = profiles.filter((p) =>
      [
        p.full_name,
        p.email,
        p.phone,
        p.employment_type,
        p.worker_classification,
        p.application_status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(trimmedGlobal)
    )

    const matchedInvoices = invoices.filter((inv) => {
      const org = inv.org_id ? orgsById[inv.org_id] : null
      const job = inv.job_id ? jobsById[inv.job_id] : null
      return [
        inv.invoice_number,
        inv.status,
        org?.name,
        job?.job_number,
        job?.title,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(trimmedGlobal)
    })

    const total =
      matchedJobs.length +
      matchedDailies.length +
      matchedDamages.length +
      matchedSubs.length +
      matchedUsers.length +
      matchedInvoices.length

    return {
      total,
      matchedJobs,
      matchedDailies,
      matchedDamages,
      matchedSubs,
      matchedUsers,
      matchedInvoices,
    }
  }, [
    trimmedGlobal,
    jobs,
    dailyReports,
    damageReports,
    subOrgs,
    profiles,
    invoices,
    orgsById,
    jobsById,
  ])

  const panelDailies = useMemo(() => {
    const q = reportQuery.trim().toLowerCase()
    if (!q) return dailyReports.slice(0, 12)
    return dailyReports.filter((r) => {
      const org = orgsById[r.org_id]
      const job = jobsById[r.job_id]
      return [
        r.foreman_name,
        r.job_number,
        job?.job_number,
        job?.title,
        r.crew_number,
        org?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [dailyReports, reportQuery, orgsById, jobsById])

  const panelDamages = useMemo(() => {
    const q = reportQuery.trim().toLowerCase()
    if (!q) return damageReports.slice(0, 12)
    return damageReports.filter((r) => {
      const org = orgsById[r.org_id]
      const job = jobsById[r.job_id]
      return [
        r.machine_operator,
        r.operator_supervisor,
        r.job_number,
        job?.job_number,
        job?.title,
        r.ticket_number,
        r.utility_owner,
        r.utility_damaged,
        r.cause_code,
        org?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [damageReports, reportQuery, orgsById, jobsById])

  const activeModalJobTitle = (jobId: string, fallbackNum: string | null) => {
    const j = jobsById[jobId]
    if (j?.job_number && j?.title) return `${j.job_number} — ${j.title}`
    if (j?.title) return j.title
    return fallbackNum ? `Job ${String(fallbackNum).trim().replace(/^#+/, '#')}` : 'Field Report'
  }

  const totalPendingApps = pendingInHouseApps.length + pendingSubApps.length

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-slate-50 text-slate-900 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-16">
      <AdminCommandHeader
        title="Overview"
        subtitle="Search everything, review applications, and open quick views"
      />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-5 space-y-4">
        {/* 1. GLOBAL SEARCH BAR */}
        <section className="relative z-20">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search everything: job #, crew lead, operator, user, company, 811 ticket, or invoice..."
              className="w-full min-h-[50px] pl-11 pr-11 rounded-2xl bg-white border-2 border-slate-200 shadow-xs text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                aria-label="Clear search"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 absolute right-3 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Search Results Panel (only shows while typing) */}
          {searchResults && (
            <div className="mt-2 rounded-2xl bg-white border border-slate-300 shadow-xl p-4 space-y-4 max-h-[65vh] overflow-y-auto">
              {searchResults.total === 0 ? (
                <p className="text-sm text-slate-500 text-center py-4">
                  No matches found for &ldquo;{globalSearch}&rdquo;.
                </p>
              ) : (
                <>
                  {searchResults.matchedJobs.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Jobs ({searchResults.matchedJobs.length})
                      </p>
                      {searchResults.matchedJobs.slice(0, 5).map((j) => (
                        <div
                          key={j.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-slate-900 truncate">
                              {j.job_number ? `${String(j.job_number).trim().replace(/^#+/, '#')} — ` : ''}
                              {j.title}
                            </p>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {j.assigned_org_id
                                ? orgsById[j.assigned_org_id]?.name || 'Assigned'
                                : 'Unassigned'}
                              {j.ticket_811_number
                                ? ` • 811: ${j.ticket_811_number}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setAssignJob(j)
                                setGlobalSearch('')
                              }}
                              className="min-h-[30px] px-2.5 rounded-lg bg-[#1560BD] hover:bg-[#114e9a] text-white text-[11px] font-extrabold"
                            >
                              Assign
                            </button>
                            <button
                              type="button"
                              onClick={() => router.push('/admin/jobs')}
                              className="min-h-[30px] px-2.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-bold"
                            >
                              Jobs →
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedDailies.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Daily Reports ({searchResults.matchedDailies.length})
                      </p>
                      {searchResults.matchedDailies.slice(0, 5).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setSelectedDaily(r)
                            setGlobalSearch('')
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 rounded-xl bg-slate-50 hover:bg-slate-50 border border-slate-200 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              Job {String(r.job_number || jobsById[r.job_id]?.job_number || '—').trim().replace(/^#+/, '#')} • Lead:{' '}
                              {r.foreman_name || 'Unlisted'}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {orgsById[r.org_id]?.name || 'Company'} •{' '}
                              {r.work_date || r.created_at.slice(0, 10)}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-blue-700 shrink-0">
                            View →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedDamages.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-red-600">
                        Damage Reports ({searchResults.matchedDamages.length})
                      </p>
                      {searchResults.matchedDamages.slice(0, 5).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setSelectedDamage(r)
                            setGlobalSearch('')
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 rounded-xl bg-red-50/50 hover:bg-red-50 border border-red-200 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              Job {String(r.job_number || jobsById[r.job_id]?.job_number || '—').trim().replace(/^#+/, '#')} •{' '}
                              {r.utility_damaged || 'Damage Report'}
                            </p>
                            <p className="text-[11px] text-slate-600 truncate">
                              Sup: {r.operator_supervisor || '—'} • Op:{' '}
                              {r.machine_operator || '—'} •{' '}
                              {r.report_date || r.created_at.slice(0, 10)}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-red-700 shrink-0">
                            View →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedSubs.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Companies ({searchResults.matchedSubs.length})
                      </p>
                      {searchResults.matchedSubs.slice(0, 5).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => router.push('/admin/subcontractors')}
                          className="w-full text-left flex items-center justify-between gap-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              {o.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {o.contact_email || o.primary_phone || '—'}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-blue-700 shrink-0">
                            Directory →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedUsers.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Users &amp; Applications ({searchResults.matchedUsers.length})
                      </p>
                      {searchResults.matchedUsers.slice(0, 5).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            if (
                              p.application_status === 'pending' ||
                              p.application_status === 'contacted'
                            ) {
                              setAppBucket(
                                p.employment_type === 'In_House'
                                  ? 'IN_HOUSE'
                                  : 'SUB'
                              )
                              setActivePanel('apps')
                            } else if (p.employment_type === 'In_House') {
                              router.push('/admin/in-house')
                            } else {
                              router.push('/admin/subcontractors')
                            }
                            setGlobalSearch('')
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              {p.full_name || p.email || 'User'}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {p.email || '—'} •{' '}
                              {p.employment_type === 'In_House'
                                ? 'In-House'
                                : 'Subcontractor'}{' '}
                              • {p.application_status || 'approved'}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-blue-700 shrink-0">
                            Open →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedInvoices.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Invoices ({searchResults.matchedInvoices.length})
                      </p>
                      {searchResults.matchedInvoices.slice(0, 5).map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => {
                            setActivePanel(
                              inv.status === 'Paid'
                                ? 'paid_invoices'
                                : 'pending_invoices'
                            )
                            setGlobalSearch('')
                          }}
                          className="w-full text-left flex items-center justify-between gap-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              Invoice #{inv.invoice_number || inv.id.slice(0, 6)} — $
                              {Number(inv.amount || 0).toLocaleString()}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {(inv.org_id && orgsById[inv.org_id]?.name) || '—'} •{' '}
                              {inv.status || 'Pending'}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-blue-700 shrink-0">
                            View →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </section>

        {/* OPTION 1: QUICK-ACTION COMMAND STRIP */}
        <section className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.push("/admin/jobs?new=1")}
            className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#1560BD] hover:bg-[#114e9a] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition touch-manipulation shrink-0"
          >
            <Briefcase className="w-4 h-4" />
            + Post New Job
          </button>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 -mx-3 px-3 sm:mx-0 sm:px-0">
            <button
              type="button"
              onClick={() => router.push("/admin/in-house")}
              className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition touch-manipulation shrink-0"
            >
              <Users className="w-3.5 h-3.5 text-[#1560BD]" />
              In-House Roster
            </button>

            <button
              type="button"
              onClick={() => setActivePanel("subs")}
              className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition touch-manipulation shrink-0"
            >
              <FileText className="w-3.5 h-3.5 text-[#4F46E5]" />
              Pending Docs ({Math.max(subOrgs.length - approvedSubCount, 0) + totalPendingApps})
            </button>

            {canViewPayroll && (
              <button
                type="button"
                onClick={() => setActivePanel("pending_invoices")}
                className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition touch-manipulation shrink-0"
              >
                <Receipt className="w-3.5 h-3.5 text-[#1560BD]" />
                Invoices Queue
              </button>
            )}

            <button
              type="button"
              onClick={() => setActivePanel("reports")}
              className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition touch-manipulation shrink-0"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#1560BD]" />
              Daily Reports
            </button>
          </div>
        </section>

        {/* 2. CONDITIONAL NEW APPLICATIONS ALERT STRIP */}
        {!loading && totalPendingApps > 0 && (
          <section className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-50 border border-blue-200 px-4 py-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900 mr-1">
              <UserPlus className="w-4 h-4 text-[#1560BD]" />
              New Applications:
            </span>
            {pendingInHouseApps.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAppBucket('IN_HOUSE')
                  setActivePanel('apps')
                }}
                className="min-h-[36px] px-3 rounded-full bg-slate-950 hover:bg-slate-800 text-blue-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <span>In-House Applications ({pendingInHouseApps.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {pendingSubApps.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAppBucket('SUB')
                  setActivePanel('apps')
                }}
                className="min-h-[36px] px-3 rounded-full bg-[#1560BD] hover:bg-[#114e9a] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
              >
                <span>Subcontractor Applications ({pendingSubApps.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </section>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs font-semibold text-red-700">
            {errorMsg}
          </div>
        )}

        {/* 3. FIVE CLICKABLE SUMMARY CARDS */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setActivePanel('subs')}
            className={`text-left rounded-xl p-4 border shadow-xs flex flex-col justify-between gap-1 transition ${
              activePanel === 'subs'
                ? 'bg-white text-slate-900 border-slate-200 border-t-4 border-t-[#1560BD] shadow-sm ring-1 ring-[#1560BD]/20'
                : 'bg-white border-slate-200 hover:border-[#1560BD]'
            }`}
          >
            <span
              className={`text-[11px] font-bold uppercase ${
                activePanel === 'subs' ? 'text-[#1560BD]' : 'text-slate-500'
              }`}
            >
              Registered Subcontractors
            </span>
            <span className="text-xl font-extrabold">
              {subOrgs.length} Companies
            </span>
            <span
              className={`text-[11px] font-semibold ${
                'text-emerald-700'
              }`}
            >
              {approvedSubCount} Approved
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel('jobs')}
            className={`text-left rounded-xl p-4 border shadow-xs flex flex-col justify-between gap-1 transition ${
              activePanel === 'jobs'
                ? 'bg-white text-slate-900 border-slate-200 border-t-4 border-t-[#1560BD] shadow-sm ring-1 ring-[#1560BD]/20'
                : 'bg-white border-slate-200 hover:border-[#1560BD]'
            }`}
          >
            <span
              className={`text-[11px] font-bold uppercase ${
                activePanel === 'jobs' ? 'text-[#1560BD]' : 'text-slate-500'
              }`}
            >
              Active Jobs &amp; Bids
            </span>
            <span
              className={`text-xl font-extrabold ${
                'text-slate-900'
              }`}
            >
              {jobs.length} Open Jobs
            </span>
            <span
              className={`text-[11px] font-semibold ${
                'text-slate-600'
              }`}
            >
              {bids.length} Total Bids Submitted
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel('reports')}
            className={`text-left rounded-xl p-4 border shadow-xs flex flex-col justify-between gap-1 transition ${
              activePanel === 'reports'
                ? 'bg-white text-slate-900 border-slate-200 border-t-4 border-t-[#1560BD] shadow-sm ring-1 ring-[#1560BD]/20'
                : 'bg-white border-slate-200 hover:border-[#1560BD]'
            }`}
          >
            <span
              className={`text-[11px] font-bold uppercase ${
                activePanel === 'reports' ? 'text-[#1560BD]' : 'text-slate-500'
              }`}
            >
              Field Reports
            </span>
            <span className="text-xl font-extrabold">
              {unreviewedDailies.length + unreviewedDamages.length} Unreviewed
            </span>
            <span
              className={`text-[11px] font-semibold ${
                activePanel === 'reports' ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {dailyReports.length} Dailies • {damageReports.length} Damage
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel('pending_invoices')}
            className={`text-left rounded-xl p-4 border shadow-xs flex flex-col justify-between gap-1 transition ${
              activePanel === 'pending_invoices'
                ? 'bg-white text-slate-900 border-slate-200 border-t-4 border-t-[#1560BD] shadow-sm ring-1 ring-[#1560BD]/20'
                : 'bg-slate-50/50 border-blue-200 hover:border-[#1560BD]'
            }`}
          >
            <span
              className={`text-[11px] font-bold uppercase ${
                activePanel === 'pending_invoices'
                  ? 'text-blue-300'
                  : 'text-slate-900'
              }`}
            >
              Pending Invoices Queue
            </span>
            <span
              className={`text-xl font-extrabold ${
                activePanel === 'pending_invoices'
                  ? 'text-blue-200'
                  : 'text-slate-900'
              }`}
            >
              ${pendingInvoiceTotal.toLocaleString()}
            </span>
            <span
              className={`text-[11px] font-semibold ${
                activePanel === 'pending_invoices'
                  ? 'text-slate-300'
                  : 'text-[#1560BD]'
              }`}
            >
              {pendingInvoices.length} Invoice(s) Awaiting Action
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel('paid_invoices')}
            className={`col-span-2 md:col-span-1 text-left rounded-xl p-4 border shadow-xs flex flex-col justify-between gap-1 transition ${
              activePanel === 'paid_invoices'
                ? 'bg-white text-slate-900 border-slate-200 border-t-4 border-t-[#1560BD] shadow-sm ring-1 ring-[#1560BD]/20'
                : 'bg-white border-slate-200 hover:border-[#1560BD]'
            }`}
          >
            <span
              className={`text-[11px] font-bold uppercase ${
                activePanel === 'paid_invoices'
                  ? 'text-blue-300'
                  : 'text-slate-500'
              }`}
            >
              Total Invoices Paid Out
            </span>
            <span
              className={`text-xl font-extrabold ${
                activePanel === 'paid_invoices'
                  ? 'text-emerald-300'
                  : 'text-emerald-700'
              }`}
            >
              ${paidInvoiceTotal.toLocaleString()}
            </span>
            <span
              className={`text-[11px] font-semibold ${
                activePanel === 'paid_invoices'
                  ? 'text-slate-300'
                  : 'text-slate-500'
              }`}
            >
              {paidInvoices.length} Completed Payouts
            </span>
          </button>
        </section>

        {/* OPTION 1: 2-COLUMN COMMAND HUB WORKSPACE */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* LEFT: NEEDS ATTENTION */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#1560BD]" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Needs Attention • Review Required
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActivePanel("subs")}
                className="text-xs font-bold text-[#1560BD] hover:underline"
              >
                View All →
              </button>
            </div>

            <div className="space-y-2.5">
              {subOrgs
                .filter((o) => String(o.status || "").toLowerCase() !== "approved")
                .slice(0, 4)
                .map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {o.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {[o.city, o.state].filter(Boolean).join(", ") || "Pending review"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#4F46E5]">
                        Pending Docs
                      </span>
                      <button
                        type="button"
                        onClick={() => router.push("/admin/subcontractors")}
                        className="min-h-[36px] px-3.5 rounded-lg bg-[#1560BD] hover:bg-[#114e9a] text-white text-xs font-bold transition touch-manipulation"
                      >
                        Review
                      </button>
                    </div>
                  </div>
                ))}

              {subOrgs.filter((o) => String(o.status || "").toLowerCase() !== "approved").length === 0 && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 text-xs font-semibold text-slate-600 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  All subcontractors are currently approved.
                </div>
              )}

              {canViewPayroll && (
                <div className="rounded-xl bg-blue-50/70 border border-blue-100 px-3.5 py-2.5 text-xs font-semibold text-slate-700 flex items-center gap-2">
                  <Receipt className="w-3.5 h-3.5 text-[#1560BD] shrink-0" />
                  <span>
                    {invoices.filter((inv) => String(inv.status || "").toLowerCase() === "pending").length === 0
                      ? "No pending invoices awaiting action."
                      : `${invoices.filter((inv) => String(inv.status || "").toLowerCase() === "pending").length} invoice(s) awaiting review.`}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: ACTIVE JOBS & SUBCONTRACTORS */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-[#1560BD]" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Active Jobs &amp; Subcontractors
                </h2>
              </div>
              <button
                type="button"
                onClick={() => router.push("/admin/jobs")}
                className="text-xs font-bold text-[#1560BD] hover:underline"
              >
                View All Active Jobs →
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {[...jobs].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()).slice(0, 2).map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => router.push(`/admin/jobs?jobId=${j.id}`)}
                  className="w-full text-left flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50 rounded-lg px-1.5 -mx-1.5 transition touch-manipulation"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {j.job_number ? `${String(j.job_number).trim().replace(/^#+/, "#")} - ` : ""}
                      {j.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {j.assigned_org_id ? orgsById[j.assigned_org_id]?.name || "Assigned" : "Unassigned"}
                      {j.location ? ` • ${j.location}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-bold text-slate-600">
                    {j.status || "Active"}
                  </span>
                </button>
              ))}
              {jobs.length === 0 && (
                <p className="py-3 text-xs text-slate-500">
                  No active jobs posted yet.
                </p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Approved Subcontractors
              </p>
              {subOrgs
                .filter((o) => String(o.status || "").toLowerCase() === "approved")
                .slice(0, 2)
                .map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2"
                  >
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {o.name}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
                      Approved
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </section>

        {/* 4. SINGLE SWAP-IN DETAIL PANEL */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          {loading ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Loading dashboard...
            </div>
          ) : activePanel === 'apps' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#1560BD]" />
                  <span>Applications Review</span>
                </h2>
              </div>
              <ApplicationsReviewPanel
                profiles={profiles}
                bucket={appBucket}
                onBucketChange={setAppBucket}
                onUpdated={handleApplicationsUpdated}
                onNavigateToDirectory={(track) =>
                  router.push(
                    track === 'In_House'
                      ? '/admin/in-house'
                      : '/admin/subcontractors'
                  )
                }
              />
            </div>
          ) : activePanel === 'subs' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1560BD]" />
                  <span>Registered Subcontractors ({subOrgs.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => router.push('/admin/subcontractors')}
                  className="text-xs font-extrabold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                >
                  <span>View Full Page</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {subOrgs.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No subcontractor companies registered yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {subOrgs.map((o) => (
                    <div
                      key={o.id}
                      onClick={() => router.push('/admin/subcontractors')}
                      className="cursor-pointer rounded-xl border border-slate-200 hover:border-[#1560BD] bg-slate-50/60 p-3.5 flex items-center justify-between gap-3 transition"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-900 truncate">
                          {o.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {o.base_city && o.base_state
                            ? `${o.base_city}, ${o.base_state}`
                            : o.contact_email || '—'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                          o.is_compliant
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-blue-50 text-slate-900 border border-blue-200'
                        }`}
                      >
                        {o.is_compliant ? 'Approved' : 'Pending Docs'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activePanel === 'jobs' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#1560BD]" />
                  <span>Active Jobs &amp; Bids ({jobs.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => router.push('/admin/jobs')}
                  className="text-xs font-extrabold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                >
                  <span>View Full Page</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {jobs.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No jobs posted yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {jobs.map((j) => {
                    const assigned = j.assigned_org_id
                      ? orgsById[j.assigned_org_id]
                      : null
                    const bidCount = bidsByJobId[j.id] || 0
                    const lastDaily = latestDailyByJobId[j.id]
                    return (
                      <div
                        key={j.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {j.job_number && (
                              <span className="px-2 py-0.5 rounded-full bg-slate-900 text-blue-200 text-[10px] font-extrabold">
                                #{j.job_number}
                              </span>
                            )}
                            <p className="text-sm font-extrabold text-slate-900 truncate">
                              {j.title}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 mt-1">
                            <span
                              className={
                                assigned
                                  ? 'font-bold text-slate-800'
                                  : 'font-bold text-[#1560BD]'
                              }
                            >
                              {assigned ? assigned.name : 'Unassigned'}
                            </span>
                            <span>{bidCount} bid(s)</span>
                            <span>
                              {lastDaily
                                ? `Latest daily: ${lastDaily}`
                                : 'No dailies yet'}
                            </span>
                            {j.ticket_811_number && (
                              <span>811: {j.ticket_811_number}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setAssignJob(j)}
                            className="min-h-[36px] px-3 rounded-lg bg-[#1560BD] hover:bg-[#114e9a] text-white text-xs font-extrabold transition"
                          >
                            {assigned ? 'Reassign' : 'Assign'}
                          </button>
                          <button
                            type="button"
                            onClick={() => router.push('/admin/jobs')}
                            className="min-h-[36px] px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : activePanel === 'reports' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#1560BD]" />
                  <span>Global Daily &amp; Damage Reports</span>
                </h2>
                <button
                  type="button"
                  onClick={() => router.push('/admin/reports')}
                  className="text-xs font-extrabold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                >
                  <span>Open Full Reports Page</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 gap-1">
                  <button
                    type="button"
                    onClick={() => setReportTab('daily')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-extrabold flex items-center gap-1.5 ${
                      reportTab === 'daily'
                        ? 'bg-slate-950 text-blue-200'
                        : 'text-slate-600'
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>Dailies ({dailyReports.filter((r) => !(r as DailyReportRecord & { reviewed_at?: string | null }).reviewed_at).length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTab('damage')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-extrabold flex items-center gap-1.5 ${
                      reportTab === 'damage'
                        ? 'bg-red-600 text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Damage ({damageReports.filter((r) => !(r as DamageReportRecord & { reviewed_at?: string | null }).reviewed_at).length})</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={reportQuery}
                  onChange={(e) => setReportQuery(e.target.value)}
                  placeholder="Filter by crew lead, job #, ticket #, or company..."
                  className="flex-1 min-w-[200px] min-h-[38px] px-3 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1560BD] focus:bg-white"
                />
              </div>

              {reportTab === 'daily' ? (
                panelDailies.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    No matching daily reports.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {panelDailies.filter((r) => !(r as DailyReportRecord & { reviewed_at?: string | null }).reviewed_at).map((r) => {
                      const org = orgsById[r.org_id]
                      const job = jobsById[r.job_id]
                      const inHouse = isInHouseReport(r.crew_type, org)
                      return (
                        <div
                          key={r.id}
                          className="rounded-xl border border-slate-200 hover:border-[#1560BD] bg-slate-50/70 p-4 sm:p-5 flex items-center justify-between gap-3 transition"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedDaily(r)}
                            className="flex-1 min-w-0 text-left flex items-center justify-between gap-3"
                          >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                                  inHouse
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-slate-50 text-slate-900 border border-blue-200'
                                }`}
                              >
                                {inHouse ? (
                                  <HardHat className="w-2.5 h-2.5" />
                                ) : (
                                  <Building2 className="w-2.5 h-2.5" />
                                )}
                                {inHouse ? 'In-House' : 'Sub'}
                              </span>
                              <span className="text-[11px] font-bold text-slate-700">
                                Job {String(r.job_number || job?.job_number || '—').trim().replace(/^#+/, '#')}
                              </span>
                            </div>
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              Lead: {r.foreman_name || 'Unlisted'}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {org?.name || 'Company'} •{' '}
                              {r.work_date || r.created_at.slice(0, 10)}
                            </p>
                          </div>
                          <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                          </button>
                          <button
                            type="button"
                            title="Mark Reviewed (move to Global Reports)"
                            aria-label="Mark daily report reviewed"
                            disabled={markingReviewId === r.id}
                            onClick={() => handleMarkReportReviewed('daily_reports', r.id)}
                            className="shrink-0 w-9 h-9 rounded-full border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-600 flex items-center justify-center transition disabled:opacity-40"
                          >
                            <CheckCircle2 className="w-5 h-5" />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )
              ) : panelDamages.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No matching damage reports.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {panelDamages.filter((r) => !(r as DamageReportRecord & { reviewed_at?: string | null }).reviewed_at).map((r) => {
                    const org = orgsById[r.org_id]
                    const job = jobsById[r.job_id]
                    const inHouse = isInHouseReport(r.crew_type, org)
                    return (
                      <div
                        key={r.id}
                        className="rounded-xl border border-red-200 hover:border-red-400 bg-red-50/50 p-4 sm:p-5 flex items-center justify-between gap-3 transition"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedDamage(r)}
                          className="flex-1 min-w-0 text-left flex items-center justify-between gap-3"
                        >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                                inHouse
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : 'bg-slate-50 text-slate-900 border border-blue-200'
                              }`}
                            >
                              {inHouse ? 'In-House' : 'Sub'}
                            </span>
                            <span className="text-[11px] font-bold text-red-700">
                              Job {String(r.job_number || job?.job_number || '—').trim().replace(/^#+/, '#')}
                            </span>
                          </div>
                          <p className="text-xs font-extrabold text-slate-900 truncate">
                            {r.utility_damaged || 'Damage Report'}{' '}
                            {r.cause_code ? `(${r.cause_code})` : ''}
                          </p>
                          <p className="text-[11px] text-slate-600 truncate">
                            Sup: {r.operator_supervisor || '—'} • Op:{' '}
                            {r.machine_operator || '—'} •{' '}
                            {r.report_date || r.created_at.slice(0, 10)}
                          </p>
                        </div>
                        <FileText className="w-4 h-4 text-red-400 shrink-0" />
                        </button>
                        <button
                          type="button"
                          title="Mark Reviewed (move to Global Reports)"
                          aria-label="Mark damage report reviewed"
                          disabled={markingReviewId === r.id}
                          onClick={() => handleMarkReportReviewed('damage_reports', r.id)}
                          className="shrink-0 w-9 h-9 rounded-full border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-600 flex items-center justify-center transition disabled:opacity-40"
                        >
                          <CheckCircle2 className="w-5 h-5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : activePanel === 'pending_invoices' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#1560BD]" />
                  <span>Pending Invoices Queue ({pendingInvoices.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => router.push('/admin/subcontractors')}
                  className="text-xs font-extrabold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                >
                  <span>View Full Page</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {pendingInvoices.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No pending invoices right now.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingInvoices.map((inv) => {
                    const org = inv.org_id ? orgsById[inv.org_id] : null
                    const job = inv.job_id ? jobsById[inv.job_id] : null
                    return (
                      <div
                        key={inv.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-900">
                            Invoice #{inv.invoice_number || inv.id.slice(0, 6)} — $
                            {Number(inv.amount || 0).toLocaleString()}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {org?.name || 'Unknown Company'}
                            {job?.title ? ` • ${job.title}` : ''} • Status:{' '}
                            {inv.status || 'Pending'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={markingPaidId === inv.id}
                          onClick={() => handleMarkInvoicePaid(inv)}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {markingPaidId === inv.id ? 'Saving...' : 'Mark Paid'}
                          </span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  <span>Total Invoices Paid Out ({paidInvoices.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => router.push('/admin/subcontractors')}
                  className="text-xs font-extrabold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
                >
                  <span>View Full Page</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {paidInvoices.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No completed payouts yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {paidInvoices.map((inv) => {
                    const org = inv.org_id ? orgsById[inv.org_id] : null
                    const job = inv.job_id ? jobsById[inv.job_id] : null
                    return (
                      <div
                        key={inv.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-900">
                            Invoice #{inv.invoice_number || inv.id.slice(0, 6)} — $
                            {Number(inv.amount || 0).toLocaleString()}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {org?.name || 'Unknown Company'}
                            {job?.title ? ` • ${job.title}` : ''}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold uppercase">
                          Paid
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {assignJob && (
        <SearchableAssignModal
          jobId={assignJob.id}
          jobTitle={assignJob.title}
          jobNumber={assignJob.job_number}
          jobState={assignJob.job_state}
          currentAssignedOrgId={assignJob.assigned_org_id}
          orgs={orgs}
          onClose={() => setAssignJob(null)}
          onAssigned={async (assignedOrgName) => {
            triggerSuccessPopup(
              assignedOrgName
                ? `${assignJob.title} assigned to ${assignedOrgName}.`
                : `Assignment updated for ${assignJob.title}.`,
              'Job Assigned'
            )
            setAssignJob(null)
            await loadDashboard()
          }}
        />
      )}

      {selectedDaily && (
        <ReportPdfModal
          dailyReport={selectedDaily}
          jobTitle={activeModalJobTitle(
            selectedDaily.job_id,
            selectedDaily.job_number
          )}
          companyName={orgsById[selectedDaily.org_id]?.name}
          onClose={() => setSelectedDaily(null)}
        />
      )}

      {selectedDamage && (
        <ReportPdfModal
          damageReport={selectedDamage}
          jobTitle={activeModalJobTitle(
            selectedDamage.job_id,
            selectedDamage.job_number
          )}
          companyName={orgsById[selectedDamage.org_id]?.name}
          onClose={() => setSelectedDamage(null)}
        />
      )}

      {/* MOBILE BOTTOM NAVIGATION BAR (iOS & Android safe-area friendly) */}
      <nav
        aria-label="Admin Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold text-[#1560BD] touch-manipulation"
          >
            <Building2 className="w-5 h-5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePanel("jobs")}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold touch-manipulation ${activePanel === "jobs" ? "text-[#1560BD]" : "text-slate-500"}`}
          >
            <Briefcase className="w-5 h-5" />
            <span>Jobs</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePanel("subs")}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold touch-manipulation ${activePanel === "subs" ? "text-[#1560BD]" : "text-slate-500"}`}
          >
            <Users className="w-5 h-5" />
            <span>Subs</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePanel("reports")}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold touch-manipulation ${activePanel === "reports" ? "text-[#1560BD]" : "text-slate-500"}`}
          >
            <ClipboardList className="w-5 h-5" />
            <span>Reports</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/admin/in-house")}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold text-slate-500 touch-manipulation"
          >
            <HardHat className="w-5 h-5" />
            <span>Crew</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
