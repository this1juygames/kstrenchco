'use client'

import PortalMenuDropdown from '@/components/PortalMenuDropdown'

function ReportIntentBanner() {
  const [intent, setIntent] = useState<'daily' | 'damage' | null>(null)

  useEffect(() => {
    const sync = (val: string | null) => {
      if (val === 'daily' || val === 'damage') setIntent(val)
      else setIntent(null)
    }
    sync(new URLSearchParams(window.location.search).get('report'))
    const onMenuNav = (e: Event) => {
      const detail = (e as CustomEvent<{ path?: string; report?: string }>).detail
      if (detail?.path === '/dashboard/jobs') {
        sync(detail.report || null)
      }
    }
    window.addEventListener('kstrench:menu-nav', onMenuNav)
    return () => window.removeEventListener('kstrench:menu-nav', onMenuNav)
  }, [])

  if (!intent) return null

  const isDamage = intent === 'damage'
  return (
    <div
      className={`rounded-xl border p-3.5 text-xs font-bold ${
        isDamage
          ? 'bg-red-50 border-red-200 text-red-800'
          : 'bg-amber-50 border-amber-300 text-amber-950'
      }`}
    >
      {isDamage
        ? 'Select an assigned job below to file a Damage Report.'
        : 'Select an assigned job below to submit a Daily Unit Report (Daily).'}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  Briefcase,
  ArrowLeft,
  MapPin,
  DollarSign,
  Gavel,
  ArrowRight,
  Search,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react'

const styles = {
  pageWrapper: 'min-h-screen bg-slate-50 text-slate-900 pb-16',
  header: 'sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur',
  headerInner: 'max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-2',
  brandGroup: 'flex items-center gap-2.5',
  brandIconBox: 'p-2 bg-blue-600 text-white rounded-lg shrink-0',
  brandTitle: 'font-bold text-slate-900 text-sm sm:text-base leading-tight',
  brandSub: 'text-[11px] text-slate-500',
  navGroup: 'flex items-center gap-2',
  primaryNavBtn:
    'min-h-[42px] px-3.5 py-2 rounded-lg bg-blue-600 active:bg-blue-700 md:hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition',
  secondaryNavBtn:
    'min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white active:bg-slate-100 md:hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition',
  mainContainer: 'max-w-5xl mx-auto px-4 pt-5 space-y-6',
  sectionCard:
    'bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-4',
  sectionHeader: 'flex items-center justify-between gap-2 border-b border-slate-100 pb-3',
  sectionTitle: 'font-bold text-slate-900 text-base flex items-center gap-2',
  countPill:
    'px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700',
  cardGrid: 'grid grid-cols-1 gap-3.5',
  jobCard:
    'border border-slate-200 rounded-xl p-4 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition md:hover:border-blue-300 md:hover:bg-white',
  cardMetaRow: 'flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-1.5',
  statusBadgeGreen:
    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200',
  statusBadgeAmber:
    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200',
  statusBadgeSlate:
    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700',
  workspaceBtn:
    'w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-lg bg-blue-600 active:bg-blue-700 md:hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition shrink-0',
  emptyBox:
    'text-center py-8 px-4 border border-dashed border-slate-300 rounded-xl text-sm text-slate-500 space-y-3',
}

interface AssignedJob {
  id: string
  title: string
  description: string | null
  location: string | null
  job_city: string | null
  job_state: string | null
  estimated_budget: number | null
  status: string
}

interface JobSummary {
  id: string
  title: string
  location: string | null
  job_city: string | null
  job_state: string | null
  status: string
}

interface SubBid {
  id: string
  job_id: string
  bid_amount: number
  notes: string | null
  status: string
  created_at: string
  jobs: JobSummary | JobSummary[] | null
}

export default function SubcontractorJobsPage() {
  const [assignedJobs, setAssignedJobs] = useState<AssignedJob[]>([])
  const [myBids, setMyBids] = useState<SubBid[]>([])
  const [loading, setLoading] = useState(true)
  const [isInHouse, setIsInHouse] = useState(true)

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const loadJobsAndBids = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id, role')
        .eq('id', user.id)
        .maybeSingle()

      if (profile?.role === 'Admin' || profile?.role === 'Internal_Admin') {
        router.push('/admin/jobs')
        return
      }

      const userIsInHouse = profile?.role === 'Field_Crew' || profile?.role === 'In_House' || !profile?.org_id
      setIsInHouse(userIsInHouse)

      if (!userIsInHouse && profile?.org_id) {
        const [jobsRes, bidsRes] = await Promise.all([
          supabase
            .from('jobs')
            .select(
              'id, title, description, location, job_city, job_state, estimated_budget, status'
            )
            .eq('assigned_org_id', profile.org_id)
            .order('created_at', { ascending: false }),
          supabase
            .from('job_bids')
            .select(
              'id, job_id, bid_amount, notes, status, created_at, jobs(id, title, location, job_city, job_state, status)'
            )
            .eq('org_id', profile.org_id)
            .order('created_at', { ascending: false }),
        ])

        if (jobsRes.data) setAssignedJobs(jobsRes.data as AssignedJob[])
        if (bidsRes.data) setMyBids(bidsRes.data as unknown as SubBid[])
      } else {
        const assignedIds = new Set<string>()
        const [{ data: jcaRows }, { data: workerRow }] = await Promise.all([
          supabase
            .from('job_crew_assignments')
            .select('job_id')
            .eq('profile_id', user.id),
          supabase
            .from('in_house_workers')
            .select('id')
            .eq('profile_id', user.id)
            .maybeSingle(),
        ])
        ;(jcaRows || []).forEach((r: { job_id: string }) => {
          if (r.job_id) assignedIds.add(r.job_id)
        })
        if (workerRow?.id) {
          const { data: dayMembers } = await supabase
            .from('job_crew_day_members')
            .select('job_crew_days(job_id)')
            .eq('worker_id', workerRow.id)
            .is('released_at', null)
          ;(dayMembers || []).forEach((row: { job_crew_days?: { job_id?: string } | { job_id?: string }[] | null }) => {
            const jcd = row.job_crew_days
            if (Array.isArray(jcd)) {
              jcd.forEach((d) => d?.job_id && assignedIds.add(d.job_id))
            } else if (jcd?.job_id) {
              assignedIds.add(jcd.job_id)
            }
          })
        }
        if (assignedIds.size > 0) {
          const { data: crewJobs } = await supabase
            .from('jobs')
            .select(
              'id, title, description, location, job_city, job_state, estimated_budget, status'
            )
            .in('id', Array.from(assignedIds))
            .order('created_at', { ascending: false })
          if (crewJobs) setAssignedJobs(crewJobs as AssignedJob[])
        }
      }

      setLoading(false)
    }

    loadJobsAndBids()
  }, [router, supabase])

  const formatLocation = (
    location: string | null,
    city: string | null,
    state: string | null
  ) => {
    if (city && state) return `${city}, ${state}`
    return location || 'Site location TBD'
  }

  return (
    <div className={styles.pageWrapper}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.brandGroup}>
            <div className={styles.brandIconBox}>
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h1 className={styles.brandTitle}>My Jobs &amp; Bids</h1>
              <p className={styles.brandSub}>Active contracts &amp; submitted proposals</p>
            </div>
          </div>

          <div className={styles.navGroup}>
            <button
              onClick={() => router.push('/dashboard')}
              className={`${styles.secondaryNavBtn} hidden sm:flex`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Dashboard</span>
            </button>
            <PortalMenuDropdown variant="light" align="right" />
          </div>
        </div>
      </header>

      <main className={styles.mainContainer}>
        <ReportIntentBanner />
        {/* Section 1: Awarded & Active Jobs */}
        <section className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>Assigned Jobs</span>
            </h2>
            <span className={styles.countPill}>{assignedJobs.length}</span>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500 py-4">Loading assigned jobs...</p>
          ) : assignedJobs.length === 0 ? (
            <div className={styles.emptyBox}>
              <p>You don&apos;t have any awarded jobs assigned yet.</p>
              <button
                onClick={() => router.push('/jobs')}
                className={`${styles.primaryNavBtn} mx-auto`}
              >
                <Search className="w-4 h-4" />
                <span>Find Open Jobs to Bid</span>
              </button>
            </div>
          ) : (
            <div className={styles.cardGrid}>
              {assignedJobs.map((job) => (
                <div key={job.id} className={styles.jobCard}>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900 text-base">
                        {job.title}
                      </h3>
                      <span className={styles.statusBadgeGreen}>{job.status}</span>
                    </div>

                    <div className={styles.cardMetaRow}>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {formatLocation(job.location, job.job_city, job.job_state)}
                      </span>
                      {job.estimated_budget != null && (
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                          {Number(job.estimated_budget).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      const rep = new URLSearchParams(window.location.search).get('report')
                      const query = rep === 'daily' || rep === 'damage' ? `?report=${rep}` : ''
                      router.push(`/dashboard/jobs/${job.id}${query}`)
                    }}
                    className={styles.workspaceBtn}
                  >
                    <span>Open Job Workspace</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 2: Submitted Bids (Subcontractors only) */}
        {!isInHouse && (
        <section className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>
              <Gavel className="w-5 h-5 text-blue-600" />
              <span>Submitted Bids</span>
            </h2>
            <span className={styles.countPill}>{myBids.length}</span>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500 py-4">Loading bids...</p>
          ) : myBids.length === 0 ? (
            <div className={styles.emptyBox}>
              <p>No bids submitted yet.</p>
            </div>
          ) : (
            <div className={styles.cardGrid}>
              {myBids.map((bid) => {
                const jobInfo = Array.isArray(bid.jobs) ? bid.jobs[0] : bid.jobs
                const isAwarded = bid.status === 'Awarded'
                const isClosed =
                  bid.status === 'Not_Selected' || bid.status === 'Rejected'

                return (
                  <div key={bid.id} className={styles.jobCard}>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                          {jobInfo?.title || 'Project Bid'}
                        </h3>
                        {isAwarded ? (
                          <span className={styles.statusBadgeGreen}>
                            <CheckCircle2 className="w-3 h-3" />
                            Awarded
                          </span>
                        ) : isClosed ? (
                          <span className={styles.statusBadgeSlate}>
                            <XCircle className="w-3 h-3" />
                            {bid.status.replace('_', ' ')}
                          </span>
                        ) : (
                          <span className={styles.statusBadgeAmber}>
                            <Clock className="w-3 h-3" />
                            {bid.status}
                          </span>
                        )}
                      </div>

                      <div className={styles.cardMetaRow}>
                        <span className="font-bold text-slate-800">
                          Bid: ${Number(bid.bid_amount).toLocaleString()}
                        </span>
                        {jobInfo && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {formatLocation(
                              jobInfo.location,
                              jobInfo.job_city,
                              jobInfo.job_state
                            )}
                          </span>
                        )}
                      </div>

                      {bid.notes && (
                        <p className="text-xs text-slate-500 pt-1">{bid.notes}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
        )}
      </main>
    </div>
  )
}
