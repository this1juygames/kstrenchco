'use client'

import AdminCommandHeader from '@/components/admin/AdminCommandHeader'
import QuickCrewJobSwitcher from '@/components/admin/QuickCrewJobSwitcher'
import KathyMasterControlPanel from '@/components/admin/KathyMasterControlPanel'
import InHouseRosterTab from '@/components/admin/InHouseRosterTab'
import StandingCrewsAndScheduleTab from '@/components/admin/StandingCrewsAndScheduleTab'
import DirectDepositPayrollPanel from '@/components/admin/DirectDepositPayrollPanel'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { triggerErrorPopup } from '@/components/ui/FeedbackPopupProvider'
import {
  normalizePhoneNumbers,
  splitFullName,
  type InHouseCrew,
  type InHouseCrewMember,
  type InHouseWorker,
  type InHouseWorkerPayRate,
  type JobCrewDay,
  type JobCrewDayMember,
  type JobCrewDayPaySnapshot,
  type JobSummary,
  type ProfileOption,
  type WorkerType,
} from '@/types/in-house'
import { Briefcase, Landmark, Users } from 'lucide-react'

const styles = {
  page: 'min-h-dvh bg-[rgb(255,255,255)] text-[#1E3A5F] pb-16',
  main: 'max-w-6xl mx-auto px-4 pt-5 space-y-5',
  tabBar:
    'flex flex-wrap items-center gap-2 bg-[rgb(255,255,255)] p-1.5 rounded-2xl border border-slate-200 shadow-[0_6px_22px_rgba(30,58,95,0.06)]',
  tabBase:
    'min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer',
  tabActive: 'bg-[#1560BD] text-white shadow-xs',
  tabIdle: 'text-[#1E3A5F] hover:bg-[#F2F6FA]',
  payrollActive: 'bg-emerald-700 text-white shadow-xs',
  payrollIdle: 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100',
}

export default function AdminInHouseTeamPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])

  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'roster' | 'dispatch' | 'payroll'>('roster')
  const [canViewPayroll, setCanViewPayroll] = useState(false)
  const [switcherRefreshKey, setSwitcherRefreshKey] = useState(0)
  const [scheduleWorkerId, setScheduleWorkerId] = useState<string | null>(null)

  const [workers, setWorkers] = useState<InHouseWorker[]>([])
  const [payRates, setPayRates] = useState<InHouseWorkerPayRate[]>([])
  const [crews, setCrews] = useState<InHouseCrew[]>([])
  const [crewMembers, setCrewMembers] = useState<InHouseCrewMember[]>([])
  const [crewDays, setCrewDays] = useState<JobCrewDay[]>([])
  const [crewDayMembers, setCrewDayMembers] = useState<JobCrewDayMember[]>([])
  const [paySnapshots, setPaySnapshots] = useState<JobCrewDayPaySnapshot[]>([])
  const [profiles, setProfiles] = useState<ProfileOption[]>([])
  const [jobs, setJobs] = useState<JobSummary[]>([])

  useEffect(() => {
    const applyTab = (tabParam: string | null) => {
      if (tabParam === 'roster' || tabParam === 'dispatch') {
        setActiveTab(tabParam)
      } else if (tabParam === 'payroll' && canViewPayroll) {
        setActiveTab('payroll')
      }
    }
    applyTab(new URLSearchParams(window.location.search).get('tab'))
    const onMenuNav = (e: Event) => {
      const detail = (e as CustomEvent<{ path?: string; tab?: string }>).detail
      if (detail?.path === '/admin/in-house') {
        applyTab(detail.tab || 'roster')
      }
    }
    window.addEventListener('kstrench:menu-nav', onMenuNav)
    return () => window.removeEventListener('kstrench:menu-nav', onMenuNav)
  }, [canViewPayroll])

  const loadData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    const [{ data: myProf }, payrollRpc, kathyRpc] = await Promise.all([
      supabase
        .from('profiles')
        .select('role, can_view_payroll')
        .eq('id', user.id)
        .maybeSingle(),
      supabase.rpc('is_payroll_authorized'),
      supabase.rpc('is_kathy_super_admin'),
    ])

    if (myProf?.role !== 'Admin' && myProf?.role !== 'Internal_Admin') {
      router.push('/dashboard')
      return
    }

    const authorizedForPayroll = Boolean(
      payrollRpc.data || kathyRpc.data || myProf?.can_view_payroll
    )
    setCanViewPayroll(authorizedForPayroll)

    const [
      workersRes,
      crewsRes,
      crewMembersRes,
      crewDaysRes,
      crewDayMembersRes,
      profilesRes,
      jobsRes,
    ] = await Promise.all([
      supabase.from('in_house_workers').select('*').order('full_name', { ascending: true }),
      supabase.from('in_house_crews').select('*').order('name', { ascending: true }),
      supabase.from('in_house_crew_members').select('*'),
      supabase.from('job_crew_days').select('*').order('work_date', { ascending: false }),
      supabase.from('job_crew_day_members').select('*'),
      supabase
        .from('profiles')
        .select(
          'id, full_name, email, phone, job_title, role, employment_type, is_active, is_super_admin, application_status'
        )
        .order('full_name', { ascending: true }),
      supabase
        .from('jobs')
        .select('id, title, job_number, location, job_city, job_state, status')
        .order('created_at', { ascending: false }),
    ])

    if (workersRes.error) {
      triggerErrorPopup(
        `Could not load in-house roster (${workersRes.error.message}). Make sure the Step 1 Supabase migration has been run.`,
        'Roster Load Error'
      )
    }

    const cleanedWorkers: InHouseWorker[] = (workersRes.data || []).map((row) => {
      const split = splitFullName(row.full_name)
      return {
        ...(row as InHouseWorker),
        first_name: row.first_name ?? (split.first_name || null),
        last_name: row.last_name ?? (split.last_name || null),
        worker_type: (['TBD', 'W-2', '1099'].includes(row.worker_type)
          ? row.worker_type
          : 'TBD') as WorkerType,
        phone_numbers: normalizePhoneNumbers(row.phone_numbers),
      }
    })

    setWorkers(cleanedWorkers)
    setCrews((crewsRes.data || []) as InHouseCrew[])
    setCrewMembers((crewMembersRes.data || []) as InHouseCrewMember[])
    setCrewDays((crewDaysRes.data || []) as JobCrewDay[])
    setCrewDayMembers((crewDayMembersRes.data || []) as JobCrewDayMember[])
    setProfiles((profilesRes.data || []) as ProfileOption[])
    setJobs((jobsRes.data || []) as JobSummary[])

    if (authorizedForPayroll) {
      const [ratesRes, snapsRes] = await Promise.all([
        supabase
          .from('in_house_worker_pay_rates')
          .select('*')
          .order('effective_date', { ascending: false }),
        supabase.from('job_crew_day_pay_snapshots').select('*'),
      ])
      setPayRates((ratesRes.data || []) as InHouseWorkerPayRate[])
      setPaySnapshots((snapsRes.data || []) as JobCrewDayPaySnapshot[])
    } else {
      setPayRates([])
      setPaySnapshots([])
    }

    setLoading(false)
  }, [router, supabase])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleRefreshAll = useCallback(async () => {
    await loadData()
    setSwitcherRefreshKey((k) => k + 1)
  }, [loadData])

  return (
    <div className={styles.page}>
      <AdminCommandHeader
        title="In-House Crews & Assign Jobs"
        subtitle="Track, search & assign in-house crews • Admin only • Kathy & Kyle pay vault"
      />

      <main className={styles.main}>
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          {/* Left Sidebar: Quick Move + Workforce Summary */}
          <aside className="w-full lg:w-72 shrink-0 space-y-4">
            <QuickCrewJobSwitcher
              refreshKey={switcherRefreshKey}
              onChanged={loadData}
            />
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900">Workforce Summary</h3>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#1560BD]" />
                    Active Workers
                  </span>
                  <span className="font-extrabold text-slate-900">
                    {workers.filter((w) => w.is_active).length}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#1560BD]" />
                    Standing Crews
                  </span>
                  <span className="font-extrabold text-slate-900">{crews.length}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-600">Assigned to Crew</span>
                  <span className="font-extrabold text-[#1560BD]">{crewMembers.length}</span>
                </div>
              </div>
            </div>
          </aside>

          {/* Right Main Workspace */}
          <div className="flex-1 min-w-0 w-full space-y-4">
            <KathyMasterControlPanel />

        <div className={styles.tabBar}>
          <button
            type="button"
            onClick={() => setActiveTab('roster')}
            className={`${styles.tabBase} ${
              activeTab === 'roster' ? styles.tabActive : styles.tabIdle
            }`}
          >
            <Users className="w-4 h-4" />
            <span>
              In-House Roster ({workers.filter((w) => w.is_active).length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('dispatch')}
            className={`${styles.tabBase} ${
              activeTab === 'dispatch' ? styles.tabActive : styles.tabIdle
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>
              Crews &amp; Assign Jobs ({crews.length})
            </span>
          </button>

          {canViewPayroll && (
            <button
              type="button"
              onClick={() => setActiveTab('payroll')}
              className={`${styles.tabBase} ${
                activeTab === 'payroll' ? styles.payrollActive : styles.payrollIdle
              }`}
            >
              <Landmark className="w-4 h-4" />
              <span>Direct Deposit Vault (Kathy &amp; Kyle)</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs font-semibold text-[#1E3A5F] bg-[rgb(255,255,255)] rounded-2xl border border-slate-200 shadow-[0_6px_22px_rgba(30,58,95,0.06)]">
            Loading K.S. Trenchco In-House Team...
          </div>
        ) : activeTab === 'roster' ? (
          <InHouseRosterTab
            workers={workers}
            payRates={payRates}
            crews={crews}
            crewMembers={crewMembers}
            profiles={profiles}
            canViewPayroll={canViewPayroll}
            onRefresh={handleRefreshAll}
            onOpenScheduleForWorker={(workerId) => {
              setScheduleWorkerId(workerId)
              setActiveTab('dispatch')
            }}
          />
        ) : activeTab === 'dispatch' ? (
          <StandingCrewsAndScheduleTab
            workers={workers}
            payRates={payRates}
            crews={crews}
            crewMembers={crewMembers}
            jobs={jobs}
            crewDays={crewDays}
            crewDayMembers={crewDayMembers}
            paySnapshots={paySnapshots}
            canViewPayroll={canViewPayroll}
            initialWorkerId={scheduleWorkerId}
            onClearInitialWorker={() => setScheduleWorkerId(null)}
            onRefresh={handleRefreshAll}
          />
        ) : (
          <DirectDepositPayrollPanel />
        )}
                </div>
        </div>
      </main>
    </div>
  )
}
