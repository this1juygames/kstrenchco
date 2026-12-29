'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  AlertTriangle,
  Calendar,
  Camera,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FolderOpen,
  Home,
  List,
  MapPin,
  PlusCircle,
  Receipt,
  ShieldCheck,
  User,
  X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import PortalMenuDropdown from '@/components/PortalMenuDropdown'
import ApplicationStatusCard from '@/components/auth/ApplicationStatusCard'
import ComplianceVault from '@/components/compliance/ComplianceVault'
import MyProfileAndDirectDeposit from '@/components/profile/MyProfileAndDirectDeposit'
import { getSubmittedComplianceSummary } from '@/lib/compliance/submission-status'
import {
  triggerErrorPopup,
  triggerSuccessPopup,
} from '@/components/ui/FeedbackPopupProvider'

// Centralized style tokens aligned with /admin/jobs & Option 3 Command Hub (zero amber/yellow)
const styles = {
  pageWrapper: 'min-h-screen bg-[#F8FAFC] text-[#0F172A] pb-24 md:pb-16',
  header: 'sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur',
  headerInner: 'max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3',
  brandGroup: 'flex items-center gap-2.5 min-w-0',
  brandIconBox: 'p-2 bg-[#1560BD] text-white rounded-xl shrink-0',
  brandTitle: 'font-extrabold text-[#0F172A] text-sm sm:text-base leading-tight tracking-tight',
  brandBadge:
    'hidden sm:inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600',
  desktopNav: 'hidden md:flex items-center gap-1',
  desktopNavActive:
    'min-h-[40px] px-3 rounded-lg text-xs font-bold text-[#1560BD] border-b-2 border-[#1560BD] inline-flex items-center gap-1.5',
  desktopNavIdle:
    'min-h-[40px] px-3 rounded-lg text-xs font-semibold text-slate-600 hover:text-[#1560BD] hover:bg-slate-50 inline-flex items-center gap-1.5 transition',
  avatarCircle:
    'w-9 h-9 rounded-full bg-slate-100 border border-[#FCA5A5] text-[#0F172A] text-xs font-extrabold inline-flex items-center justify-center shrink-0',
  mainContainer: 'max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6',
  heroCard:
    'w-full rounded-2xl bg-[#1560BD] hover:bg-[#10468C] active:bg-[#0C356B] border border-[#FCA5A5] p-5 sm:p-6 text-white shadow-sm flex items-center justify-between gap-4 transition text-left',
  heroArrow:
    'w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white text-[#1560BD] inline-flex items-center justify-center shrink-0 shadow-xs',
  pillRow: 'flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1',
  shortcutPill:
    'min-h-[40px] px-3.5 rounded-full bg-white hover:bg-blue-50 border border-[#FCA5A5] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition',
  sectionLabel:
    'text-[11px] font-extrabold uppercase tracking-wider text-slate-500',
  jobCard:
    'bg-white border border-[#FCA5A5] hover:border-[#1560BD] rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3 transition',
  statusInProgress:
    'inline-flex items-center rounded-full bg-[#4F46E5] px-2.5 py-0.5 text-[11px] font-bold text-white shrink-0',
  statusOpen:
    'inline-flex items-center rounded-full bg-sky-100 border border-sky-200 px-2.5 py-0.5 text-[11px] font-bold text-[#1560BD] shrink-0',
  accountCard:
    'bg-white border border-[#FCA5A5] rounded-2xl p-4 sm:p-5 shadow-xs space-y-3',
  drawerRow:
    'w-full bg-white border border-[#FCA5A5] hover:bg-slate-50 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 text-left transition',
  outlineBtn:
    'w-full min-h-[42px] px-4 rounded-xl border border-[#FCA5A5] bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition',
  bottomNav:
    'md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-2 py-1.5 grid grid-cols-4 gap-1',
  bottomTabActive:
    'min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold text-[#1560BD]',
  bottomTabIdle:
    'min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-500',
  sectionCard:
    'bg-white border border-[#FCA5A5] border-t-4 border-t-[#1560BD] rounded-2xl p-4 sm:p-6 shadow-xs space-y-4',
  uploadBtn:
    'cursor-pointer min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1560BD] active:bg-[#0C356B] md:hover:bg-[#10468C] border border-[#FCA5A5] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition',
  input:
    'w-full min-h-[44px] px-3.5 py-2 bg-[#F8FAFC] border border-slate-300 rounded-xl text-sm text-[#0F172A] focus:outline-none focus:border-[#1560BD] focus:bg-white',
}

interface AssignedJob {
  id: string
  title: string
  job_number?: string | null
  location: string
  estimated_budget: number
  status: string
}

interface SubInvoice {
  id: string
  job_id: string
  invoice_number: string
  amount: number
  status: string
  pdf_path: string | null
  created_at: string
}

function getInitials(name: string | null, email: string | null): string {
  const source = (name || email || 'KW').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export default function DashboardPage() {
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [orgId, setOrgId] = useState<string | null>(null)
  const [orgName, setOrgName] = useState<string | null>(null)
  const [isInHouse, setIsInHouse] = useState(false)
  const [isCompliant, setIsCompliant] = useState(false)
  const [loading, setLoading] = useState(true)
  const [applicationStatus, setApplicationStatus] = useState<
    'pending' | 'contacted' | 'approved' | 'denied'
  >('approved')
  const [applicantName, setApplicantName] = useState<string | null>(null)
  const [jobTitle, setJobTitle] = useState<string | null>(null)
  const [phone, setPhone] = useState<string | null>(null)
  const [requiresCompliance, setRequiresCompliance] = useState(false)
  const [missingComplianceDocs, setMissingComplianceDocs] = useState<string[]>([])

  // Assigned Jobs, Packet Counts & Invoices State
  const [myJobs, setMyJobs] = useState<AssignedJob[]>([])
  const [primaryFolderCount, setPrimaryFolderCount] = useState<number>(0)
  const [depositLast4, setDepositLast4] = useState<string | null>(null)
  const [depositVerified, setDepositVerified] = useState<boolean>(false)
  const [accountDrawer, setAccountDrawer] = useState<'none' | 'profile' | 'deposit'>('none')

  const [myInvoices, setMyInvoices] = useState<SubInvoice[]>([])
  const [selectedJobId, setSelectedJobId] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [invoiceAmount, setInvoiceAmount] = useState('')
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null)
  const [submittingInv, setSubmittingInv] = useState(false)

  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])

  const loadPortalData = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }
    setUserEmail(user.email ?? 'Subcontractor')

    const { data: profile } = await supabase
      .from('profiles')
      .select(
        'org_id, role, employment_type, requires_compliance, full_name, job_title, phone, application_status'
      )
      .eq('id', user.id)
      .maybeSingle()

    const profileIsInHouse = profile?.employment_type === 'In_House'
    setIsInHouse(profileIsInHouse)
    setApplicantName(profile?.full_name || null)
    setJobTitle(profile?.job_title || null)
    setPhone(profile?.phone || null)

    if (profile?.role === 'Admin' || profile?.role === 'Internal_Admin') {
      router.push('/admin')
      return
    }

    const rawAppStatus = (profile?.application_status || 'approved').toLowerCase()
    const normalizedAppStatus: 'pending' | 'contacted' | 'approved' | 'denied' =
      rawAppStatus === 'pending' ||
      rawAppStatus === 'contacted' ||
      rawAppStatus === 'denied'
        ? rawAppStatus
        : 'approved'
    setApplicationStatus(normalizedAppStatus)

    const profileRequiresCompliance =
      typeof profile?.requires_compliance === 'boolean'
        ? profile.requires_compliance
        : profile?.employment_type === 'Subcontractor'
    setRequiresCompliance(profileRequiresCompliance)
    setOrgId(profile?.org_id || null)

    if (normalizedAppStatus !== 'approved') {
      if (normalizedAppStatus !== 'denied' && profileRequiresCompliance) {
        if (profile?.org_id) {
          const { data: pendingDocs } = await supabase
            .from('compliance_docs')
            .select('doc_type, status')
            .eq('org_id', profile.org_id)
          const summary = getSubmittedComplianceSummary(pendingDocs || [])
          setMissingComplianceDocs(summary.missingKeys)
        } else {
          setMissingComplianceDocs(['W-9', 'COI', 'License', 'NDA'])
        }
      }
      setLoading(false)
      return
    }

    // Load Direct Deposit summary status (masked last 4 only — no full numbers on dashboard)
    const { data: ddRow } = await supabase
      .from('direct_deposit_accounts')
      .select('account_last4, payroll_verified')
      .eq('user_id', user.id)
      .maybeSingle()
    if (ddRow) {
      setDepositLast4(ddRow.account_last4 || null)
      setDepositVerified(Boolean(ddRow.payroll_verified))
    }

    if (profile?.org_id) {
      const { data: orgData } = await supabase
        .from('organizations')
        .select('name')
        .eq('id', profile.org_id)
        .maybeSingle()
      if (orgData?.name) setOrgName(orgData.name)

      if (!profileIsInHouse) {
        const { data: docs } = await supabase
          .from('compliance_docs')
          .select('doc_type, status')
          .eq('org_id', profile.org_id)
        const approvedCount = (docs || []).filter((d) => d.status === 'Approved').length
        setIsCompliant(approvedCount >= 4)

        const { data: invs } = await supabase
          .from('invoices')
          .select('*')
          .eq('org_id', profile.org_id)
          .order('created_at', { ascending: false })
        setMyInvoices((invs || []) as SubInvoice[])
      }
    }

    // Load jobs assigned to this user/org
    let jobsQuery = supabase
      .from('jobs')
      .select('id, title, job_number, location, estimated_budget, status')
      .order('created_at', { ascending: false })

    if (!profileIsInHouse && profile?.org_id) {
      jobsQuery = jobsQuery.eq('assigned_org_id', profile.org_id)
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
        jobsQuery = jobsQuery.in('id', Array.from(assignedIds))
      } else {
        jobsQuery = jobsQuery.in('id', ['00000000-0000-0000-0000-000000000000'])
      }
    }

    const { data: jobsData } = await jobsQuery.limit(10)
    const loadedJobs = (jobsData || []) as AssignedJob[]
    setMyJobs(loadedJobs)
    if (loadedJobs.length > 0 && !selectedJobId) {
      setSelectedJobId(loadedJobs[0].id)
    }

    // Load shared folder sheet count for the primary active job
    if (loadedJobs.length > 0) {
      const { count: folderCount } = await supabase
        .from('job_packet_shares')
        .select('id', { count: 'exact', head: true })
        .eq('job_id', loadedJobs[0].id)
      setPrimaryFolderCount(typeof folderCount === 'number' ? folderCount : 0)
    }

    setLoading(false)
  }

  useEffect(() => {
    void loadPortalData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedJobId || !orgId) return
    setSubmittingInv(true)

    let uploadedPdfPath: string | null = null
    if (invoiceFile) {
      const ext = invoiceFile.name.split('.').pop()?.toLowerCase() || 'pdf'
      const path = `${orgId}/invoices/${invoiceNumber}-${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage
        .from('compliance-files')
        .upload(path, invoiceFile, { upsert: true })

      if (!upErr) uploadedPdfPath = path
    }

    const autoStatus = isCompliant ? 'Submitted' : 'Held_Compliance'
    const { error } = await supabase.from('invoices').insert({
      job_id: selectedJobId,
      org_id: orgId,
      invoice_number: invoiceNumber,
      amount: Number(invoiceAmount),
      pdf_path: uploadedPdfPath,
      status: autoStatus,
    })

    if (error) {
      triggerErrorPopup(`Error submitting invoice: ${error.message}`, 'Invoice Failed')
    } else {
      const submittedNum = invoiceNumber
      setInvoiceNumber('')
      setInvoiceAmount('')
      setInvoiceFile(null)
      await loadPortalData()
      if (isCompliant) {
        triggerSuccessPopup(
          `Invoice #${submittedNum} submitted to K.S. Trenchco for payout review!`,
          'Invoice Submitted'
        )
      } else {
        triggerErrorPopup(
          `Invoice #${submittedNum} recorded, but placed on Hold until your W-9, COI, License & NDA are verified.`,
          'Compliance Hold'
        )
      }
    }
    setSubmittingInv(false)
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#F8FAFC] flex items-center justify-center text-[#1E3A5F] text-sm font-semibold">
        Loading K.S. Trenchco Portal...
      </div>
    )
  }

  if (applicationStatus !== 'approved') {
    return (
      <ApplicationStatusCard
        status={applicationStatus}
        applicantName={applicantName}
        userEmail={userEmail}
        requiresCompliance={requiresCompliance}
        hasOrg={Boolean(orgId)}
        missingDocs={missingComplianceDocs}
        onCheckStatus={() => {
          setLoading(true)
          void loadPortalData()
        }}
        onSignOut={handleSignOut}
      />
    )
  }

  const primaryJob = myJobs[0] || null
  const initials = getInitials(applicantName, userEmail)
  const firstName = (applicantName || 'Crew').trim().split(/\s+/)[0]

  const primaryDailyHref = primaryJob ? `/dashboard/jobs/${primaryJob.id}` : '/dashboard/jobs'
  const primaryFolderHref = primaryJob
    ? `/dashboard/jobs/${primaryJob.id}?report=folder`
    : '/dashboard/jobs'
  const primaryPhotosHref = primaryJob
    ? `/dashboard/jobs/${primaryJob.id}?report=overview`
    : '/dashboard/jobs'
  const primaryDamageHref = primaryJob
    ? `/dashboard/jobs/${primaryJob.id}?report=damage`
    : '/dashboard/jobs'
  const primaryMapsHref = primaryJob?.location
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(primaryJob.location)}`
    : null

  return (
    <div className={styles.pageWrapper}>
      {/* UNIFIED HEADER (MOBILE MINIMAL + DESKTOP/TABLET MENU WITH ICONS) */}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/dashboard" className={styles.brandGroup}>
            <div className={styles.brandIconBox}>
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className={styles.brandTitle}>K.S. Trenchco</span>
              <span className={styles.brandBadge}>
                {isInHouse ? 'In-House Crew' : 'Subcontractor'}
              </span>
            </div>
          </Link>

          <nav className={styles.desktopNav} aria-label="Primary navigation">
            <Link href="/dashboard" className={styles.desktopNavActive}>
              <Home className="w-4 h-4" />
              <span>Dashboard</span>
            </Link>
            <Link href="/dashboard/jobs" className={styles.desktopNavIdle}>
              <List className="w-4 h-4" />
              <span>Jobs &amp; Crew</span>
            </Link>
            <Link href={primaryFolderHref} className={styles.desktopNavIdle}>
              <FolderOpen className="w-4 h-4" />
              <span>Job Folder</span>
            </Link>
            <button
              type="button"
              onClick={() => setAccountDrawer('profile')}
              className={styles.desktopNavIdle}
            >
              <User className="w-4 h-4" />
              <span>Profile</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAccountDrawer('profile')}
              className={styles.avatarCircle}
              aria-label="Open profile"
            >
              {initials}
            </button>
            <div className="hidden md:block"><PortalMenuDropdown variant="light" align="right" /></div>
          </div>
        </div>
      </header>

      <main className={styles.mainContainer}>
        {/* GREETING */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
              {getGreeting()}, {firstName}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5">
              {jobTitle || (isInHouse ? 'Field Crew' : orgName || 'Subcontractor')}
              {isInHouse ? ' • In-House Staff' : orgName ? ` • ${orgName}` : ''}
            </p>
          </div>
        </div>

        {/* OPTION 3: QUICK-LAUNCH COMMAND HUB */}
        {isInHouse ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: HERO DAILY + SHORTCUTS + ASSIGNED JOBS */}
            <div className="lg:col-span-8 space-y-5">
              {/* 1) Big Royal Blue Primary Daily Report CTA */}
              <Link href={primaryDailyHref} className={styles.heroCard}>
                <div className="space-y-1.5 min-w-0">
                  <div className="inline-flex items-center gap-2">
                    <ClipboardCheck className="w-6 h-6 shrink-0" />
                    <span className="text-lg sm:text-xl font-extrabold tracking-tight">
                      Submit Daily Report
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-sky-100 font-medium truncate">
                    {primaryJob
                      ? `${primaryJob.job_number ? `Job #${String(primaryJob.job_number).replace(/^#+/, '')}` : primaryJob.title} • Tap to start today's sheet`
                      : 'Browse active jobs to start today’s sheet'}
                  </p>
                </div>
                <span className={styles.heroArrow}>
                  <ArrowRight className="w-5 h-5" />
                </span>
              </Link>

              {/* 2) Compact Horizontal Shortcut Pills */}
              <div className={styles.pillRow}>
                <Link href={primaryFolderHref} className={styles.shortcutPill}>
                  <FolderOpen className="w-4 h-4 text-[#1560BD]" />
                  <span>Folder</span>
                  {primaryFolderCount > 0 && (
                    <span className="inline-flex items-center justify-center rounded-full bg-[#4F46E5] text-white px-1.5 py-0.5 text-[10px] font-extrabold leading-none">
                      {primaryFolderCount}
                    </span>
                  )}
                </Link>

                {primaryMapsHref ? (
                  <a
                    href={primaryMapsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.shortcutPill}
                  >
                    <MapPin className="w-4 h-4 text-[#1560BD]" />
                    <span>Maps</span>
                  </a>
                ) : (
                  <Link href="/dashboard/jobs" className={styles.shortcutPill}>
                    <MapPin className="w-4 h-4 text-[#1560BD]" />
                    <span>Maps</span>
                  </Link>
                )}

                <Link href={primaryPhotosHref} className={styles.shortcutPill}>
                  <Camera className="w-4 h-4 text-[#1560BD]" />
                  <span>Photos</span>
                </Link>

                <Link href={primaryDamageHref} className={styles.shortcutPill}>
                  <AlertTriangle className="w-4 h-4 text-[#1560BD]" />
                  <span>Damage</span>
                </Link>
              </div>

              {/* 3) My Assigned Jobs */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className={styles.sectionLabel}>
                    My Assigned Jobs ({myJobs.length})
                  </h2>
                  <Link
                    href="/dashboard/jobs"
                    className="text-xs font-bold text-[#1560BD] hover:underline"
                  >
                    View all
                  </Link>
                </div>

                {myJobs.length === 0 ? (
                  <div className="bg-white border border-dashed border-[#FCA5A5] rounded-2xl p-6 text-center space-y-2">
                    <p className="text-sm font-bold text-[#0F172A]">
                      No jobs assigned yet
                    </p>
                    <p className="text-xs text-slate-500">
                      When dispatch assigns you or your crew to a job, it will appear right here.
                    </p>
                    <Link
                      href="/dashboard/jobs"
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#1560BD] text-white text-xs font-bold mt-1"
                    >
                      <span>Browse Active Jobs</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {myJobs.slice(0, 4).map((job) => {
                      const isInProg = (job.status || '').toLowerCase().includes('progress')
                      const jobLabel = job.job_number
                        ? `Job #${String(job.job_number).replace(/^#+/, '')} — ${job.title}`
                        : job.title
                      return (
                        <Link
                          key={job.id}
                          href={`/dashboard/jobs/${job.id}`}
                          className={styles.jobCard}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-extrabold text-[#0F172A] truncate">
                              {jobLabel}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {job.location || 'Site location pending'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={
                                isInProg ? styles.statusInProgress : styles.statusOpen
                              }
                            >
                              {job.status || 'Open'}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                )}
              </section>

              {/* MOBILE ACCOUNT DRAWER ROWS */}
              <section className="lg:hidden space-y-2.5 pt-1">
                <h2 className={styles.sectionLabel}>Account</h2>
                <button
                  type="button"
                  onClick={() => setAccountDrawer('profile')}
                  className={styles.drawerRow}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <User className="w-5 h-5 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A]">
                        My Profile &amp; Role
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {jobTitle || 'Crew Member'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setAccountDrawer('deposit')}
                  className={styles.drawerRow}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CreditCard className="w-5 h-5 text-[#1560BD] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A]">
                        Direct Deposit
                      </p>
                      <p className="text-xs text-slate-500">
                        {depositLast4 ? `Ending in ••••${depositLast4}` : 'Not added yet'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {depositLast4 && (
                      <span className="inline-flex items-center rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        {depositVerified ? 'Verified' : 'On File'}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              </section>
            </div>

            {/* RIGHT COLUMN (DESKTOP): ACCOUNT & PAYROLL SUMMARY CARDS */}
            <aside className="hidden lg:block lg:col-span-4 space-y-4">
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                Account &amp; Payroll
              </h2>

              <div className={styles.accountCard}>
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A]">
                    My Profile &amp; Role
                  </h3>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <p>
                      <span className="font-bold text-slate-800">Name:</span>{' '}
                      {applicantName || '—'}
                    </p>
                    <p>
                      <span className="font-bold text-slate-800">Mobile:</span>{' '}
                      {phone || '—'}
                    </p>
                    <p>
                      <span className="font-bold text-slate-800">Title:</span>{' '}
                      {jobTitle || 'Crew Member'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAccountDrawer('profile')}
                  className={styles.outlineBtn}
                >
                  Edit Profile
                </button>
              </div>

              <div className={styles.accountCard}>
                <div className="space-y-1.5">
                  <h3 className="text-sm font-extrabold text-[#0F172A]">
                    Direct Deposit (Payroll)
                  </h3>
                  <div className="flex items-center gap-2">
                    {depositLast4 ? (
                      <span className="inline-flex items-center rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        {depositVerified ? 'Verified • On File' : 'On File'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-[#4F46E5]">
                        Action Needed
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    {depositLast4
                      ? `Ending in ••••${depositLast4}`
                      : 'Add your bank details securely.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAccountDrawer('deposit')}
                  className={styles.outlineBtn}
                >
                  {depositLast4 ? 'View Details' : 'Set Up Direct Deposit'}
                </button>
              </div>
            </aside>
          </div>
        ) : (
          /* SUBCONTRACTOR DASHBOARD (UNCHANGED FLOW, ZERO AMBER) */
          <div className="space-y-6">
            <div id="account" className="scroll-mt-24">
              <MyProfileAndDirectDeposit
                isInHouse={isInHouse}
                orgId={orgId}
                orgName={orgName}
              />
            </div>

            {orgId && (
              <div id="compliance" className="scroll-mt-24">
                <ComplianceVault orgId={orgId} />
              </div>
            )}

            <section id="invoices" className={`${styles.sectionCard} scroll-mt-24`}>
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[#1560BD]" />
                  Project Invoicing &amp; Payout Status
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Submit progress draws or final invoices for jobs awarded to your company.
                </p>
              </div>

              {myJobs.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs text-slate-600">
                  No active jobs are assigned to your profile yet. Once K.S. Trenchco awards your bid or assigns a project, you can submit invoices right here.
                </div>
              ) : (
                <form
                  onSubmit={handleSubmitInvoice}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1"
                >
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Assigned Project
                    </label>
                    <select
                      value={selectedJobId}
                      onChange={(e) => setSelectedJobId(e.target.value)}
                      className={styles.input}
                    >
                      {myJobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Invoice # (or Draw #)
                    </label>
                    <input
                      type="text"
                      required
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      placeholder="e.g. INV-1042"
                      className={styles.input}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Amount (USD)
                    </label>
                    <input
                      type="number"
                      required
                      value={invoiceAmount}
                      onChange={(e) => setInvoiceAmount(e.target.value)}
                      placeholder="e.g. 18500"
                      className={styles.input}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Invoice PDF / Photo
                    </label>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-slate-600 file:mr-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-[#1560BD]"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <button
                      type="submit"
                      disabled={submittingInv}
                      className={`${styles.uploadBtn} w-full sm:w-auto`}
                    >
                      <PlusCircle className="w-4 h-4 text-white" />
                      <span>
                        {submittingInv
                          ? 'Uploading Invoice...'
                          : 'Submit Invoice to K.S. Trenchco'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {myInvoices.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Your Submitted Invoices
                  </h4>
                  {myInvoices.map((inv) => {
                    const jobMatch = myJobs.find((j) => j.id === inv.job_id)
                    return (
                      <div
                        key={inv.id}
                        className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-extrabold text-[#0F172A]">
                            Invoice #{inv.invoice_number}
                          </span>
                          <span className="text-slate-500 ml-2">
                            — {jobMatch?.title || 'Assigned Project'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-extrabold text-[#1560BD]">
                            ${Number(inv.amount).toLocaleString()}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              inv.status === 'Paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : inv.status === 'Held_Compliance'
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-indigo-50 text-[#4F46E5] border border-indigo-200'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* ACCOUNT / DIRECT DEPOSIT DRAWER MODAL */}
      {accountDrawer !== 'none' && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setAccountDrawer('none')}
        >
          <div
            className="w-full sm:max-w-3xl max-h-[90dvh] overflow-y-auto bg-[#F8FAFC] rounded-t-3xl sm:rounded-2xl border border-[#FCA5A5] shadow-xl p-4 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                {accountDrawer === 'deposit'
                  ? 'Direct Deposit (Payroll)'
                  : 'My Profile & Role'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setAccountDrawer('none')
                  void loadPortalData()
                }}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#FCA5A5] bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-700"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <MyProfileAndDirectDeposit
              isInHouse={isInHouse}
              orgId={orgId}
              orgName={orgName}
              sectionMode={accountDrawer}
            />
          </div>
        </div>
      )}

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className={styles.bottomNav} aria-label="Mobile navigation">
        <Link href="/dashboard" className={styles.bottomTabActive}>
          <Calendar className="w-5 h-5" />
          <span>Today</span>
        </Link>
        <Link href="/dashboard/jobs" className={styles.bottomTabIdle}>
          <List className="w-5 h-5" />
          <span>Jobs</span>
        </Link>
        <Link href={primaryFolderHref} className={styles.bottomTabIdle}>
          <FolderOpen className="w-5 h-5" />
          <span>Job Folder</span>
        </Link>
        <button
          type="button"
          onClick={() => setAccountDrawer('profile')}
          className={styles.bottomTabIdle}
        >
          <User className="w-5 h-5" />
          <span>Profile</span>
        </button>
      </nav>
    </div>
  )
}
