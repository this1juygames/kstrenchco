'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import AdminCommandHeader from '@/components/admin/AdminCommandHeader'
import ReportPdfModal from '@/components/reports/ReportPdfModal'
import {
  DailyReportRecord,
  DamageReportRecord,
} from '@/components/reports/types'
import {
  ClipboardList,
  AlertTriangle,
  Search,
  Calendar,
  Building2,
  HardHat,
  Briefcase,
  FileText,
  X,
} from 'lucide-react'

interface JobSummary {
  id: string
  title: string
  job_number: string | null
  ticket_811_number: string | null
  location: string | null
}

interface OrgSummary {
  id: string
  name: string
  company_type: string | null
}

function getLocalDateStr(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function isInHouseReport(
  crewType: string | null | undefined,
  org?: OrgSummary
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

export default function AdminGlobalReportsPage() {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'daily' | 'damage'>('daily')

  const PAGE_SIZE = 50
  const [dailyPage, setDailyPage] = useState(1)
  const [damagePage, setDamagePage] = useState(1)
  const [crewFilter, setCrewFilter] = useState<'ALL' | 'IN_HOUSE' | 'SUB'>('ALL')
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | '7D' | 'DATE'>('ALL')
  const [customDate, setCustomDate] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  const [dailyReports, setDailyReports] = useState<DailyReportRecord[]>([])
  const [damageReports, setDamageReports] = useState<DamageReportRecord[]>([])
  const [jobsById, setJobsById] = useState<Record<string, JobSummary>>({})
  const [orgsById, setOrgsById] = useState<Record<string, OrgSummary>>({})

  const [selectedDaily, setSelectedDaily] = useState<DailyReportRecord | null>(null)
  const [selectedDamage, setSelectedDamage] = useState<DamageReportRecord | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const tabParam = params.get('tab')
    const qParam = params.get('q')
    if (tabParam === 'damage') setActiveTab('damage')
    if (qParam) setSearchQuery(qParam)

    let cancelled = false

    const loadReports = async () => {
      setLoading(true)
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

      const [dailyRes, damageRes, jobsRes, orgsRes] = await Promise.all([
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
        supabase
          .from('jobs')
          .select('id, title, job_number, ticket_811_number, location'),
        supabase.from('organizations').select('id, name, company_type'),
      ])

      if (cancelled) return

      if (dailyRes.error || damageRes.error) {
        setErrorMsg(
          dailyRes.error?.message ||
            damageRes.error?.message ||
            'Could not load field reports.'
        )
      }

      const jMap: Record<string, JobSummary> = {}
      for (const j of (jobsRes.data || []) as JobSummary[]) {
        jMap[j.id] = j
      }

      const oMap: Record<string, OrgSummary> = {}
      for (const o of (orgsRes.data || []) as OrgSummary[]) {
        oMap[o.id] = o
      }

      setJobsById(jMap)
      setOrgsById(oMap)
      setDailyReports((dailyRes.data || []) as DailyReportRecord[])
      setDamageReports((damageRes.data || []) as DamageReportRecord[])
      setLoading(false)
    }

    loadReports()
    return () => {
      cancelled = true
    }
  }, [router])

  const [todayStr, setTodayStr] = useState('')
  const [sevenDaysAgoStr, setSevenDaysAgoStr] = useState('')

  useEffect(() => {
    setTodayStr(getLocalDateStr(0))
    setSevenDaysAgoStr(getLocalDateStr(-6))
  }, [])

  const matchesDate = (dateValue: string | null | undefined) => {
    if (dateFilter === 'ALL') return true
    const clean = (dateValue || '').slice(0, 10)
    if (!clean) return false
    if (dateFilter === 'TODAY') return todayStr ? clean === todayStr : false
    if (dateFilter === '7D') {
      return sevenDaysAgoStr && todayStr
        ? clean >= sevenDaysAgoStr && clean <= todayStr
        : false
    }
    if (dateFilter === 'DATE') return customDate ? clean === customDate : true
    return true
  }

  const filteredDailies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return dailyReports.filter((r) => {
      const org = orgsById[r.org_id]
      const job = jobsById[r.job_id]
      const inHouse = isInHouseReport(r.crew_type, org)

      if (crewFilter === 'IN_HOUSE' && !inHouse) return false
      if (crewFilter === 'SUB' && inHouse) return false
      if (!matchesDate(r.work_date || r.created_at)) return false

      if (!q) return true

      const employeeNames = Array.isArray(r.employee_rows)
        ? r.employee_rows.map((e) => e?.employee_name || '').join(' ')
        : ''

      const haystack = [
        r.foreman_name,
        r.job_number,
        job?.job_number,
        job?.title,
        job?.ticket_811_number,
        org?.name,
        r.crew_number,
        r.crew_type,
        r.contract_name,
        r.street_address,
        r.city,
        r.county,
        r.state,
        r.warehouse_number,
        employeeNames,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return haystack.includes(q)
    })
  }, [
    dailyReports,
    orgsById,
    jobsById,
    crewFilter,
    dateFilter,
    customDate,
    searchQuery,
    todayStr,
    sevenDaysAgoStr,
  ])

  const filteredDamages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return damageReports.filter((r) => {
      const org = orgsById[r.org_id]
      const job = jobsById[r.job_id]
      const inHouse = isInHouseReport(r.crew_type, org)

      if (crewFilter === 'IN_HOUSE' && !inHouse) return false
      if (crewFilter === 'SUB' && inHouse) return false
      if (!matchesDate(r.report_date || r.created_at)) return false

      if (!q) return true

      const haystack = [
        r.machine_operator,
        r.operator_supervisor,
        r.job_number,
        job?.job_number,
        job?.title,
        job?.ticket_811_number,
        r.ticket_number,
        org?.name,
        r.crew_type,
        r.utility_owner,
        r.utility_damaged,
        r.cause_code,
        r.contract_name,
        r.street_address,
        r.city,
        r.county,
        r.state,
        r.claim_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return haystack.includes(q)
    })
  }, [
    damageReports,
    orgsById,
    jobsById,
    crewFilter,
    dateFilter,
    customDate,
    searchQuery,
    todayStr,
    sevenDaysAgoStr,
  ])

  const activeModalJobTitle = (jobId: string, fallbackNum: string | null) => {
    const j = jobsById[jobId]
    if (j?.job_number && j?.title) return `${j.job_number} — ${j.title}`
    if (j?.title) return j.title
    return fallbackNum ? `Job ${String(fallbackNum).trim().replace(/^#+/, '#')}` : 'Field Report'
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      <AdminCommandHeader
        title="Global Daily & Damage Reports"
        subtitle="All submissions from In-House crews and Subcontractors"
      />

      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-5 space-y-4">
        {/* Search & Filters Card */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by crew lead, foreman, operator, job #, 811 ticket, crew #, or company..."
              className="w-full min-h-[46px] pl-10 pr-10 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 absolute right-2.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Tabs: Daily vs Damage */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('daily')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                  activeTab === 'daily'
                    ? 'bg-[#1560BD] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Daily Reports ({filteredDailies.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('damage')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                  activeTab === 'damage'
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Damage Reports ({filteredDamages.length})</span>
              </button>
            </div>

            {/* Crew Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'All Crews' },
                  { id: 'IN_HOUSE', label: 'In-House' },
                  { id: 'SUB', label: 'Subcontractor' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCrewFilter(opt.id)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold border transition ${
                    crewFilter === opt.id
                      ? 'bg-amber-400 border-amber-500 text-slate-950'
                      : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date Filter Row */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <Calendar className="w-3.5 h-3.5 text-slate-400 mr-1" />
            {(
              [
                { id: 'ALL', label: 'All Dates' },
                { id: 'TODAY', label: 'Today' },
                { id: '7D', label: 'Last 7 Days' },
                { id: 'DATE', label: 'Pick Date' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateFilter(opt.id)}
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold border transition ${
                  dateFilter === opt.id
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {dateFilter === 'DATE' && (
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
              />
            )}
          </div>
        </section>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs font-semibold text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Reports List */}
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            Loading field reports...
          </div>
        ) : activeTab === 'daily' ? (
          filteredDailies.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-1">
              <p className="text-sm font-bold text-slate-800">
                No daily reports match your search
              </p>
              <p className="text-xs text-slate-500">
                Try clearing your filters or searching by foreman, job number, or company.
              </p>
            </div>
          ) : (() => {
            const totalPages = Math.max(1, Math.ceil(filteredDailies.length / PAGE_SIZE))
            const safePage = Math.min(dailyPage, totalPages)
            const startIdx = (safePage - 1) * PAGE_SIZE
            const pageItems = filteredDailies.slice(startIdx, startIdx + PAGE_SIZE)

            return (
              <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full table-fixed text-left border-collapse min-w-[1040px]">
                    <thead>
                      <tr className="bg-[#EFF6FF] border-b border-[#BFDBFE] text-xs font-bold uppercase tracking-wider text-slate-700">
                        <th className="w-[11%] py-4 px-5">Date</th>
                        <th className="w-[18%] py-4 px-5">Job / Project</th>
                        <th className="w-[19%] py-4 px-5">Crew Lead &amp; Company</th>
                        <th className="w-[12%] py-4 px-5 text-center">Crew Type</th>
                        <th className="w-[13%] py-4 px-5 text-center">Units / Photos</th>
                        <th className="w-[12%] py-4 px-5 text-center">Status</th>
                        <th className="w-[15%] py-4 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {pageItems.map((r) => {
                        const org = orgsById[r.org_id]
                        const job = jobsById[r.job_id]
                        const inHouse = isInHouseReport(r.crew_type, org)
                        const jobNum = r.job_number || job?.job_number || "—"
                        const unitCount = Array.isArray(r.unit_rows)
                          ? r.unit_rows.filter((u) => u?.id_code || u?.qty).length
                          : 0
                        const photoCount = Array.isArray(r.photo_paths)
                          ? r.photo_paths.length
                          : 0

                        return (
                          <tr
                            key={r.id}
                            className="hover:bg-[#F8FAFC] transition-colors"
                          >
                            <td className="py-5 px-5 align-middle text-sm font-bold text-slate-700 whitespace-nowrap">
                              {r.work_date || r.created_at.slice(0, 10)}
                            </td>
                            <td className="py-5 px-5 align-middle">
                              <div className="text-sm font-extrabold text-slate-900 truncate">
                                Job {String(jobNum || "").trim().replace(/^#+/, "#")}
                              </div>
                              {job?.title && (
                                <div className="text-xs text-slate-500 truncate max-w-[220px]">
                                  {job.title}
                                </div>
                              )}
                            </td>
                            <td className="py-5 px-5 align-middle">
                              <div className="text-sm font-bold text-slate-900 truncate">
                                {r.foreman_name || "Unlisted"}
                              </div>
                              <div className="text-xs text-slate-500 truncate max-w-[220px]">
                                {org?.name || "Unknown Company"}
                              </div>
                            </td>
                            <td className="py-5 px-5 align-middle text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                                  inHouse
                                    ? "bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]"
                                    : "bg-slate-50 text-slate-700 border-slate-200"
                                }`}
                              >
                                {inHouse ? (
                                  <HardHat className="w-3 h-3" />
                                ) : (
                                  <Building2 className="w-3 h-3" />
                                )}
                                {inHouse ? "In-House" : "Subcontractor"}
                              </span>
                            </td>
                            <td className="py-5 px-5 align-middle text-center text-sm text-slate-600 whitespace-nowrap">
                              {unitCount} unit {unitCount === 1 ? "line" : "lines"} • {photoCount} {photoCount === 1 ? "photo" : "photos"}
                            </td>
                            <td className="py-5 px-5 align-middle text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${
                                  r.supervisor_signature
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border-amber-200"
                                }`}
                              >
                                {r.supervisor_signature ? "Signed Off" : "Awaiting Signature"}
                              </span>
                            </td>
                            <td className="py-5 px-5 align-middle text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedDaily(r)}
                                  className="min-h-[38px] px-3.5 rounded-lg bg-[#1560BD] hover:bg-[#104C97] text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>View / Print</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => router.push("/admin/jobs")}
                                  className="min-h-[38px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-slate-700 hover:text-[#1E40AF] text-xs font-bold inline-flex items-center gap-1 transition"
                                >
                                  <Briefcase className="w-3.5 h-3.5" />
                                  <span>Jobs</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar (50 per page) */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50/70">
                  <p className="text-xs text-slate-600">
                    Showing <span className="font-bold text-slate-900">{startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filteredDailies.length)}</span> of <span className="font-bold text-slate-900">{filteredDailies.length}</span> reports
                  </p>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setDailyPage((prev) => Math.max(1, prev - 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-[#EFF6FF] hover:border-[#BFDBFE] disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        Previous
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setDailyPage(pageNum)}
                          className={`min-w-[32px] py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                            pageNum === safePage
                              ? "bg-[#1560BD] text-white"
                              : "bg-white border border-slate-200 text-slate-700 hover:bg-[#EFF6FF] hover:border-[#BFDBFE]"
                          }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setDailyPage((prev) => Math.min(totalPages, prev + 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-[#EFF6FF] hover:border-[#BFDBFE] disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })()
        ) : filteredDamages.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-1">
            <p className="text-sm font-bold text-slate-800">
              No damage reports match your search
            </p>
            <p className="text-xs text-slate-500">
              Try clearing your filters or searching by operator, supervisor, job
              number, or ticket #.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredDamages.map((r) => {
              const org = orgsById[r.org_id]
              const job = jobsById[r.job_id]
              const inHouse = isInHouseReport(r.crew_type, org)
              const jobNum = r.job_number || job?.job_number || '—'
              const photoCount = Array.isArray(r.photo_paths)
                ? r.photo_paths.length
                : 0

              return (
                <article
                  key={r.id}
                  className="bg-white border border-red-200 rounded-xl p-4 shadow-xs flex flex-col justify-between gap-3 hover:border-red-400 transition"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            inHouse
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-amber-50 text-amber-900 border border-amber-300'
                          }`}
                        >
                          {inHouse ? (
                            <HardHat className="w-3 h-3" />
                          ) : (
                            <Building2 className="w-3 h-3" />
                          )}
                          {inHouse ? 'In-House' : 'Subcontractor'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
                          Job {String(jobNum || '').trim().replace(/^#+/, '#')}
                        </span>
                        {r.cause_code && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                            {r.cause_code}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-slate-500">
                        {r.report_date || r.created_at.slice(0, 10)}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900 truncate">
                        {r.utility_damaged || 'Utility Damage'}{' '}
                        {r.utility_owner ? `— ${r.utility_owner}` : ''}
                      </h2>
                      <p className="text-xs text-slate-600 truncate">
                        Lead / Sup: {r.operator_supervisor || '—'} • Operator:{' '}
                        {r.machine_operator || '—'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {org?.name || 'Unknown Company'}
                        {r.ticket_number ? ` • Ticket #${r.ticket_number}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>{photoCount} photo(s)</span>
                      <span
                        className={`font-bold ${
                          r.manager_signature
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {r.manager_signature
                          ? 'Manager Signed'
                          : 'Needs Manager Review'}
                      </span>
                      {r.status && <span>Status: {r.status}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedDamage(r)}
                      className="flex-1 min-h-[38px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>View / Print Damage Report</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push('/admin/jobs')}
                      className="min-h-[38px] px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1 transition"
                    >
                      <Briefcase className="w-3.5 h-3.5" />
                      <span>Jobs</span>
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </main>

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
    </div>
  )
}
