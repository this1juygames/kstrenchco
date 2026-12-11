'use client'

import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import StateSelectDropdown from '@/components/ui/StateSelectDropdown'
import SearchableAssignModal, { AssignableOrg } from '@/components/admin/SearchableAssignModal'
import {
  ShieldCheck,
  MapPin,
  Wrench,
  Users,
  DollarSign,
  MessageSquare,
  Gavel,
  Search,
  UserCheck,
  Sparkles,
  PlusCircle,
  Lock,
  FileText,
  Calendar,
  Clock,
} from 'lucide-react'

const styles = {
  pageWrapper: 'min-h-screen bg-slate-50 text-slate-900 pb-16',
  header: 'sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 shadow-xs',
  headerInner: 'max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-2',
  brandGroup: 'flex items-center gap-2.5',
  brandBadge: 'p-2 bg-blue-600 rounded-lg text-white shadow-xs shrink-0',
  brandTitle: 'font-bold text-slate-900 text-base leading-tight',
  brandSub: 'text-[11px] text-slate-500',
  navGroup: 'flex items-center gap-2',
  primaryBtn:
    'min-h-[44px] px-3.5 py-2 rounded-lg bg-blue-600 active:bg-blue-700 md:hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition',
  secondaryBtn:
    'min-h-[44px] px-3 py-2 rounded-lg bg-white border border-slate-300 active:bg-slate-100 md:hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition',
  yellowBadgeBtn:
    'min-h-[44px] px-3 py-2 rounded-lg bg-amber-400 active:bg-amber-500 md:hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-xs transition',
  heroBanner: 'bg-blue-700 text-white border-b-4 border-amber-400',
  heroInner: 'max-w-5xl mx-auto px-4 py-6 sm:py-8 flex flex-col gap-3',
  heroPill:
    'self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-400 text-slate-950',
  heroTitle: 'text-xl sm:text-2xl font-extrabold tracking-tight',
  heroSub: 'text-xs sm:text-sm text-blue-100 max-w-2xl leading-relaxed',
  mainContainer: 'max-w-5xl mx-auto px-4 pt-5 space-y-5',
  filterBar:
    'bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-3',
  searchInputWrap: 'relative sm:col-span-2',
  searchInput:
    'w-full min-h-[46px] pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white',
  selectInput:
    'w-full min-h-[46px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-600 focus:bg-white',
  inputField:
    'w-full min-h-[46px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white',
  jobList: 'flex flex-col gap-4',
  jobCard:
    'bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs flex flex-col gap-4 transition md:hover:border-blue-300',
  matchBadge:
    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300',
  stateBadge:
    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200',
  tagChip:
    'px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 shrink-0',
  equipChip:
    'px-2.5 py-1 rounded-md text-xs font-medium bg-blue-50/80 text-blue-800 border border-blue-200 shrink-0',
  cardFooter:
    'pt-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
  bidBtn:
    'w-full sm:w-auto min-h-[46px] px-5 py-2.5 rounded-lg bg-blue-600 active:bg-blue-700 md:hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-xs transition',
  lockedBidBtn:
    'w-full sm:w-auto min-h-[46px] px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-semibold text-xs flex items-center justify-center gap-2 transition hover:bg-amber-100',
  contactBtn:
    'w-full sm:w-auto min-h-[46px] px-4 py-2.5 rounded-lg bg-white border border-slate-300 active:bg-slate-100 md:hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center gap-2 transition',
}

const TRADE_FILTERS = [
  'Directional Boring / HDD',
  'Open-Cut Trenching',
  'Utility / Conduit Installation',
  'Fiber / Low-Voltage Splicing & Pulling',
  'Excavation & Site Grading',
  'Storm Drain & Water Main',
  'Concrete & Asphalt Restoration',
  'Vacuum Potholing & Hydro-Excavation',
  'Hauling & Dump Services',
  'Rock Trenching & Sawing',
  'Flagging / Traffic Control',
]

interface JobListing {
  id: string
  title: string
  description: string
  location: string
  job_city: string
  job_state: string
  required_specialties: string[]
  required_equipment: string[]
  min_crews_needed: number
  estimated_budget: number
}

export default function PublicJobBoardPage() {
  const [jobs, setJobs] = useState<JobListing[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedState, setSelectedState] = useState('ALL')
  const [selectedTrade, setSelectedTrade] = useState('ALL')
  const [userId, setUserId] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [orgId, setOrgId] = useState<string | null>(null)
  const [orgStates, setOrgStates] = useState<string[]>([])
  const [orgSpecialties, setOrgSpecialties] = useState<string[]>([])
  const [orgCompliant, setOrgCompliant] = useState(false)
  const [onboardingDone, setOnboardingDone] = useState(false)
  const [allOrgs, setAllOrgs] = useState<AssignableOrg[]>([])
  const [adminAssignJob, setAdminAssignJob] = useState<JobListing | null>(null)

  const [activeDrawer, setActiveDrawer] = useState<{
    job: JobListing
    tab: 'bid' | 'contact'
  } | null>(null)

  const [bidAmount, setBidAmount] = useState('')
  const [proposedStart, setProposedStart] = useState('')
  const [estimatedDays, setEstimatedDays] = useState('')
  const [noteText, setNoteText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [actionMessage, setActionMessage] = useState<string | null>(null)

  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const fetchBoardData = async () => {
      const { data: openJobs } = await supabase
        .from('jobs')
        .select('*')
        .in('status', ['Open', 'Open_For_Bids'])
        .order('created_at', { ascending: false })

      if (openJobs) setJobs(openJobs as JobListing[])

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (user) {
        setUserId(user.id)
        const { data: profile } = await supabase
          .from('profiles')
          .select('role, org_id')
          .eq('id', user.id)
          .single()

        if (profile) {
          setUserRole(profile.role)
          if (profile.role === 'Admin' || profile.role === 'Internal_Admin') {
            const { data: orgList } = await supabase
              .from('organizations')
              .select('*')
              .order('name', { ascending: true })
            if (orgList) setAllOrgs(orgList as AssignableOrg[])
          }
          setOrgId(profile.org_id)
          const { data: org } = await supabase
            .from('organizations')
            .select('operating_states, specialties, is_compliant, onboarding_completed')
            .eq('id', profile.org_id)
            .single()

          if (org) {
            setOrgStates(org.operating_states || [])
            setOrgSpecialties(org.specialties || [])
            setOrgCompliant(Boolean(org.is_compliant))
            setOnboardingDone(Boolean(org.onboarding_completed))
          }
        }
      }
    }

    fetchBoardData()
  }, [supabase])

  const isAdmin = userRole === 'Admin' || userRole === 'Internal_Admin'
  const canPlaceBid = Boolean(userId && (orgCompliant || isAdmin))

  const handleOpenDrawer = (job: JobListing, tab: 'bid' | 'contact') => {
    setActionMessage(null)
    if (!userId) {
      router.push(`/login?mode=signup&next=/jobs&action=${tab}&jobId=${job.id}`)
      return
    }

    if (!onboardingDone && !isAdmin) {
      router.push('/onboarding')
      return
    }

    setActiveDrawer({ job, tab })
  }

  const handleSubmitDrawer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeDrawer || !userId || !orgId) return

    if (activeDrawer.tab === 'bid' && !canPlaceBid) {
      setActionMessage(
        'Compliance Gatekeeper: Complete and get approval for your W-9, COI, Trade License, and NDA before placing a binding bid.'
      )
      return
    }

    setSubmitting(true)
    setActionMessage(null)

    if (activeDrawer.tab === 'bid') {
      const scheduleParts = [
        proposedStart ? `Proposed Start: ${proposedStart}` : null,
        estimatedDays ? `Est. Duration: ${estimatedDays} day(s)` : null,
      ].filter(Boolean)

      const formattedNotes =
        scheduleParts.length > 0
          ? `[${scheduleParts.join(' • ')}] ${noteText.trim()}`
          : noteText.trim()

      const { error } = await supabase.from('job_bids').insert({
        job_id: activeDrawer.job.id,
        org_id: orgId,
        bid_amount: Number(bidAmount),
        notes: formattedNotes,
        status: 'Submitted',
      })

      setSubmitting(false)
      if (error) {
        triggerErrorPopup(`Error saving bid: ${error.message}`, "Bid Failed")
        return
      }
    } else {
      const { error } = await supabase.from('job_messages').insert({
        job_id: activeDrawer.job.id,
        sender_id: userId,
        message_type: 'RFI',
        content: noteText.trim(),
      })

      setSubmitting(false)
      if (error) {
        triggerErrorPopup(`Error sending message: ${error.message}`, "Message Failed")
        return
      }
    }

    const wasBid = activeDrawer.tab === 'bid'
    const formattedAmount = Number(bidAmount).toLocaleString()
    setActiveDrawer(null)
    setBidAmount('')
    setProposedStart('')
    setEstimatedDays('')
    setNoteText('')
    setActionMessage(null)
    if (wasBid) {
      triggerSuccessPopup(`Bid of ${formattedAmount} submitted to K.S. Trenchco!`, "Bid Submitted")
    } else {
      triggerSuccessPopup("Question sent directly to Kyle, Kathy, and Will!", "RFI Sent")
    }
  }

  const filteredJobs = jobs.filter((j) => {
    const matchesState = selectedState === 'ALL' || j.job_state === selectedState
    const matchesTrade =
      selectedTrade === 'ALL' || j.required_specialties?.includes(selectedTrade)
    const matchesText =
      j.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      j.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      j.location?.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesState && matchesTrade && matchesText
  })

  return (
    <div className={styles.pageWrapper}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.brandGroup}>
            <div className={styles.brandBadge}>
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className={styles.brandTitle}>K.S. Trenchco</h1>
              <p className={styles.brandSub}>Nationwide Subcontractor Network</p>
            </div>
          </div>

          <div className={styles.navGroup}>
            {!userId ? (
              <>
                <button
                  onClick={() => router.push('/login?mode=signin')}
                  className={styles.secondaryBtn}
                >
                  Sign In
                </button>
                <button
                  onClick={() => router.push('/login?mode=signup')}
                  className={styles.primaryBtn}
                >
                  Register as Sub
                </button>
              </>
            ) : (
              <>
                {isAdmin && (
                  <>
                    <button
                      onClick={() => router.push('/admin/jobs')}
                      className={styles.yellowBadgeBtn}
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Admin Dispatch</span>
                    </button>
                    <button
                      onClick={() => router.push('/admin/subcontractors')}
                      className={styles.secondaryBtn}
                    >
                      <Users className="w-4 h-4 text-blue-600" />
                      <span>Crew &amp; Sub Database</span>
                    </button>
                  </>
                )}
                <button
                  onClick={() => router.push('/onboarding')}
                  className={styles.secondaryBtn}
                >
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  <span className="hidden sm:inline">Qualification Profile</span>
                </button>
                <button
                  onClick={() => router.push('/dashboard')}
                  className={styles.primaryBtn}
                >
                  Compliance Vault
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <section className={styles.heroBanner}>
        <div className={styles.heroInner}>
          <span className={styles.heroPill}>
            <Sparkles className="w-3.5 h-3.5" /> Public Job Feed • Browse Freely
          </span>
          <h2 className={styles.heroTitle}>
            Open Utility, Boring &amp; Excavation Contracts
          </h2>
          <p className={styles.heroSub}>
            Browse active K.S. Trenchco projects across the United States. Create a qualified subcontractor profile in under 5 minutes to inspect scopes, ask RFIs, and place bids.
          </p>
        </div>
      </section>

      <main className={styles.mainContainer}>
        {userId && !isAdmin && !orgCompliant && (
          <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs sm:text-sm font-extrabold text-amber-950">
                  Compliance Gatekeeper Active • Bidding Locked
                </p>
                <p className="text-xs text-amber-900 mt-0.5">
                  You can inspect open job scopes and ask questions freely. Complete your W-9, COI, Trade License, and NDA in the Compliance Vault to unlock bidding.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shrink-0 transition"
            >
              Complete Compliance →
            </button>
          </div>
        )}

        <div className={styles.filterBar}>
          <div className={styles.searchInputWrap}>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by trade, equipment, or city..."
              className={styles.searchInput}
            />
          </div>

          <select
            value={selectedTrade}
            onChange={(e) => setSelectedTrade(e.target.value)}
            className={styles.selectInput}
          >
            <option value="ALL">All Trade Specialties</option>
            {TRADE_FILTERS.map((trade) => (
              <option key={trade} value={trade}>
                {trade}
              </option>
            ))}
          </select>

          <StateSelectDropdown
            value={selectedState}
            onChange={setSelectedState}
            includeAllOption
            allOptionLabel="ALL States"
          />
        </div>

        <div className={styles.jobList}>
          {filteredJobs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No open jobs match your current filters.
            </div>
          ) : (
            filteredJobs.map((job) => {
              const isStateMatch =
                orgStates.includes('ALL') || orgStates.includes(job.job_state)
              const isTradeMatch =
                orgSpecialties.length > 0 &&
                job.required_specialties?.some((sp) => orgSpecialties.includes(sp))

              return (
                <article key={job.id} className={styles.jobCard}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={styles.stateBadge}>
                        <MapPin className="w-3.5 h-3.5" />
                        {job.location || `${job.job_city}, ${job.job_state}`}
                      </span>
                      {userId && (isStateMatch || isTradeMatch) && (
                        <span className={styles.matchBadge}>
                          ★ Matches Your Profile
                        </span>
                      )}
                    </div>

                    <span className="text-sm font-extrabold text-blue-700 flex items-center">
                      <DollarSign className="w-4 h-4 text-amber-500" />
                      Est. ${Number(job.estimated_budget || 0).toLocaleString()}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {job.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                      {job.description}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {job.required_specialties?.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        {job.required_specialties.map((spec) => (
                          <span key={spec} className={styles.tagChip}>
                            {spec}
                          </span>
                        ))}
                      </div>
                    )}

                    {job.required_equipment?.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        <Wrench className="w-3.5 h-3.5 text-blue-600 shrink-0 mr-1" />
                        {job.required_equipment.map((eq) => (
                          <span key={eq} className={styles.equipChip}>
                            {eq}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className={styles.cardFooter}>
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                      <Users className="w-4 h-4 text-blue-600" />
                      <span>Min. {job.min_crews_needed || 1} Crew(s) Required</span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <button
                        onClick={() => handleOpenDrawer(job, 'contact')}
                        className={styles.contactBtn}
                      >
                        <FileText className="w-4 h-4 text-blue-600" />
                        <span>View Scope &amp; Ask RFI</span>
                      </button>

                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => setAdminAssignJob(job)}
                          className={styles.yellowBadgeBtn}
                        >
                          <Users className="w-4 h-4" />
                          <span>Assign Crew / Sub</span>
                        </button>
                      ) : userId && !canPlaceBid ? (
                        <button
                          type="button"
                          onClick={() => handleOpenDrawer(job, 'bid')}
                          className={styles.lockedBidBtn}
                        >
                          <Lock className="w-4 h-4 text-amber-700" />
                          <span>Verify Docs to Bid</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleOpenDrawer(job, 'bid')}
                          className={styles.bidBtn}
                        >
                          <Gavel className="w-4 h-4 text-amber-300" />
                          <span>Place a Bid</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })
          )}
        </div>
      </main>

      {adminAssignJob && (
        <SearchableAssignModal
          jobId={adminAssignJob.id}
          jobTitle={adminAssignJob.title}
          jobState={adminAssignJob.job_state}
          currentAssignedOrgId={null}
          orgs={allOrgs}
          onClose={() => setAdminAssignJob(null)}
          onAssigned={async () => {
            const { data: openJobs } = await supabase
              .from('jobs')
              .select('*')
              .in('status', ['Open', 'Open_For_Bids'])
              .order('created_at', { ascending: false })
            if (openJobs) setJobs(openJobs as JobListing[])
          }}
        />
      )}

      {/* Slide-Over Scope Preview & Bid Drawer */}
      {activeDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-5 sm:p-6 shadow-2xl flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                    Scope of Work &amp; Proposal Drawer
                  </span>
                  <h4 className="text-lg font-extrabold text-slate-900 mt-0.5">
                    {activeDrawer.job.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeDrawer.job.location ||
                      `${activeDrawer.job.job_city}, ${activeDrawer.job.job_state}`}{' '}
                    • Est. Budget: $
                    {Number(activeDrawer.job.estimated_budget || 0).toLocaleString()}
                  </p>
                </div>
                <button
                  onClick={() => setActiveDrawer(null)}
                  className="min-h-[40px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
                >
                  Close ✕
                </button>
              </div>

              {/* Scope Details Card */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs">
                <div>
                  <span className="font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Project Scope Summary
                  </span>
                  <p className="text-slate-800 leading-relaxed text-sm">
                    {activeDrawer.job.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
                  <div>
                    <span className="text-slate-500 block">Min. Workforce</span>
                    <strong className="text-slate-900">
                      {activeDrawer.job.min_crews_needed || 1} Crew(s)
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Required Fleet</span>
                    <strong className="text-slate-900">
                      {activeDrawer.job.required_equipment?.join(', ') || 'Standard'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setActionMessage(null)
                    setActiveDrawer({ ...activeDrawer, tab: 'bid' })
                  }}
                  className={`min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    activeDrawer.tab === 'bid'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Gavel className="w-3.5 h-3.5" />
                  <span>Submit Bid</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionMessage(null)
                    setActiveDrawer({ ...activeDrawer, tab: 'contact' })
                  }}
                  className={`min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    activeDrawer.tab === 'contact'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Ask Pre-Bid RFI</span>
                </button>
              </div>

              {activeDrawer.tab === 'bid' && !canPlaceBid ? (
                <div className="rounded-xl bg-red-50 border border-red-200 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-sm font-extrabold text-red-900">
                        Compliance Verification Required Before Bidding
                      </h5>
                      <p className="text-xs text-red-800 mt-1 leading-relaxed">
                        K.S. Trenchco requires an approved W-9, General Liability COI, Contractor License, and countersigned NDA before accepting bids.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push('/dashboard')}
                    className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition"
                  >
                    Go to Compliance Vault to Complete Setup →
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitDrawer} className="space-y-4">
                  {activeDrawer.tab === 'bid' && (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Total Bid Price (USD)
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          value={bidAmount}
                          onChange={(e) => setBidAmount(e.target.value)}
                          placeholder="e.g. 46500"
                          className={styles.inputField}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                            <Calendar className="w-3.5 h-3.5 text-blue-600" />
                            <span>Proposed Start Date</span>
                          </label>
                          <input
                            type="date"
                            required
                            value={proposedStart}
                            onChange={(e) => setProposedStart(e.target.value)}
                            className={styles.inputField}
                          />
                        </div>

                        <div>
                          <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                            <Clock className="w-3.5 h-3.5 text-blue-600" />
                            <span>Estimated Days</span>
                          </label>
                          <input
                            type="number"
                            required
                            min={1}
                            value={estimatedDays}
                            onChange={(e) => setEstimatedDays(e.target.value)}
                            placeholder="e.g. 14"
                            className={styles.inputField}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {activeDrawer.tab === 'bid'
                        ? 'Crew Availability & Scope Notes'
                        : 'Your Question for Kyle, Kathy & Will'}
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder={
                        activeDrawer.tab === 'bid'
                          ? 'We have 2 HDD rigs ready to mobilize on the proposed start date...'
                          : 'Are utility locates already completed along the Hwy 21 bore path?'
                      }
                      className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className={styles.bidBtn + ' w-full'}
                  >
                    {submitting
                      ? 'Submitting...'
                      : activeDrawer.tab === 'bid'
                      ? 'Submit Binding Bid'
                      : 'Send RFI Question'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
