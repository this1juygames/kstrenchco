'use client'

import AdminCommandHeader from '@/components/admin/AdminCommandHeader'
import { OUT_OF_TOWN_WAIVER_TEXT, resolve811Link } from '@/lib/legal/out-of-town-waiver'
import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import MultiSelectDropdown from '@/components/ui/MultiSelectDropdown'
import StateSelectDropdown from '@/components/ui/StateSelectDropdown'
import ReportPdfModal from '@/components/reports/ReportPdfModal'
import SearchableAssignModal from '@/components/admin/SearchableAssignModal'
import { DailyReportRecord, DamageReportRecord } from '@/components/reports/types'
import {
  ShieldCheck,
  PlusCircle,
  Users,
  Briefcase,
  MapPin,
  DollarSign,
  Gavel,
  MessageSquare,
  Award,
  LogOut,
  CheckCircle2,
  FileSpreadsheet,
  AlertTriangle,
  FileText,
  Camera,
  BellRing,
} from 'lucide-react'

const styles = {
  pageWrapper: 'min-h-screen bg-slate-50 text-slate-900 pb-16',
  header: 'bg-white border-b border-slate-200 sticky top-0 z-20',
  headerInner: 'max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-2',
  primaryBtn:
    'min-h-[42px] px-4 py-2 rounded-lg bg-blue-600 active:bg-blue-700 md:hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition',
  secondaryBtn:
    'min-h-[42px] px-3.5 py-2 rounded-lg bg-white border border-slate-300 active:bg-slate-100 md:hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition',
  container: 'max-w-6xl mx-auto px-4 pt-6 space-y-6',
  selectInput:
    'w-full min-h-[46px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-600 focus:bg-white',
  textInput:
    'w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white',
  jobCard:
    'bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-4 transition md:hover:border-blue-300',
  statusBadge:
    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-950 border border-amber-300',
}

const SPECIALTY_LIST = [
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

const EQUIPMENT_LIST = [
  'Directional Drill / Boring Rig (HDD)',
  'Mini Excavator',
  'Full-Size Track Excavator',
  'Ride-On Trencher / Plow',
  'Rock Wheel / Chain Trencher',
  'Vacuum Excavator / Potholing Rig',
  'Skid Steer / Compact Track Loader',
  'Dump Truck (Single / Tandem Axle)',
  'Backhoe Loader',
  'Fiber Reel Trailer & Puller',
  'Fluid Mixing System & Mud Vac',
]

interface JobRecord {
  id: string
  title: string
  description: string
  contract_name: string | null
  job_number: string | null
  exchange: string | null
  warehouse_number: string | null
  street_address: string | null
  location: string
  job_city: string
  job_county: string | null
  job_state: string
  required_specialties: string[]
  required_equipment: string[]
  min_crews_needed: number
  estimated_budget: number
  status: string
  assigned_org_id: string | null
  ticket_811_number?: string | null
  ticket_811_url?: string | null
}

interface CrewOrSubOrg {
  specialties?: string[] | null
  id: string
  name: string
  company_type: string
  base_city: string
  base_state: string
  operating_states: string[]
  willing_to_travel: boolean
  equipment_owned: string[]
  equipment_leased: string[]
  crew_count: number
  min_project_value: number
  max_project_value: number
  availability_status: string
  is_compliant: boolean
}

interface BidRecord {
  id: string
  job_id: string
  org_id: string
  bid_amount: number
  notes: string
  status: string
}

interface MessageRecord {
  id: string
  job_id: string
  sender_id: string | null
  message_type: string
  content: string
  created_at: string
}

export default function AdminJobsPage() {
  const [jobs, setJobs] = useState<JobRecord[]>([])
  const [orgs, setOrgs] = useState<CrewOrSubOrg[]>([])
  const [bids, setBids] = useState<BidRecord[]>([])
  const [messages, setMessages] = useState<MessageRecord[]>([])
  const [dailyReports, setDailyReports] = useState<DailyReportRecord[]>([])
  const [damageReports, setDamageReports] = useState<DamageReportRecord[]>([])
  const [jobWaivers, setJobWaivers] = useState<
    {
      id: string
      job_id: string
      org_id: string
      status: 'Pending' | 'Signed'
      signer_name: string | null
      signed_at: string | null
      sent_at: string
    }[]
  >([])
  const [sendingWaiverJobId, setSendingWaiverJobId] = useState<string | null>(null)
  const [jobPhotoMap, setJobPhotoMap] = useState<Record<string, { url: string; label: string }[]>>({})
  const [expandedPhotoJobs, setExpandedPhotoJobs] = useState<Record<string, boolean>>({})

  const [stateFilter, setStateFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showPostModal, setShowPostModal] = useState(false)
  const [assignModalJob, setAssignModalJob] = useState<JobRecord | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const notifyFeedback = (msg: string | null) => {
    setFeedback(msg)
    if (!msg) return
    const clean = msg.replace(/^[✓⚠️]\s*/, "")
    if (msg.startsWith("⚠️") || msg.toLowerCase().includes("error")) {
      triggerErrorPopup(clean, "Dispatch Error")
    } else {
      triggerSuccessPopup(clean, "Saved")
    }
  }
  const [realtimeAlert, setRealtimeAlert] = useState<string | null>(null)

  // PDF Modal & Damage Claims Editor State
  const [pdfDaily, setPdfDaily] = useState<DailyReportRecord | null>(null)
  const [pdfDamage, setPdfDamage] = useState<DamageReportRecord | null>(null)
  const [pdfJobTitle, setPdfJobTitle] = useState('')
  const [pdfCompanyName, setPdfCompanyName] = useState('')
  const [editingClaimReport, setEditingClaimReport] = useState<DamageReportRecord | null>(null)
  const [mgrSig, setMgrSig] = useState('')
  const [okToPay, setOkToPay] = useState(false)
  const [deptCode, setDeptCode] = useState('')
  const [claimNumber, setClaimNumber] = useState('')
  const [amountPaid, setAmountPaid] = useState('')
  const [checkNumber, setCheckNumber] = useState('')
  const [poNumber, setPoNumber] = useState('')
  const [dateClosed, setDateClosed] = useState('')

  // New Job Modal Fields (includes auto-fill headers for Daily & Damage Reports)
  const [jobTitle, setJobTitle] = useState('')
  const [contractName, setContractName] = useState('Comporium')
  const [jobNumber, setJobNumber] = useState('')
  const [ticket811Number, setTicket811Number] = useState('')
  const [ticket811Url, setTicket811Url] = useState('')
  const [exchange, setExchange] = useState('')
  const [warehouseNumber, setWarehouseNumber] = useState('')
  const [streetAddress, setStreetAddress] = useState('')
  const [jobCity, setJobCity] = useState('')
  const [jobCounty, setJobCounty] = useState('')
  const [jobState, setJobState] = useState('SC')
  const [jobDesc, setJobDesc] = useState('')
  const [jobBudget, setJobBudget] = useState(45000)
  const [jobCrews, setJobCrews] = useState(1)
  const [assignedOrgOnCreate, setAssignedOrgOnCreate] = useState('')
  const [jobSpecialties, setJobSpecialties] = useState<string[]>([
    'Directional Boring / HDD',
  ])
  const [jobEquipment, setJobEquipment] = useState<string[]>([
    'Directional Drill / Boring Rig (HDD)',
  ])

  const router = useRouter()
  const supabase = createClient()

  const loadJobsData = useCallback(async () => {
    const [jobsRes, orgsRes, bidsRes, msgsRes, dailyRes, damageRes, waiversRes] = await Promise.all([
      supabase.from('jobs').select('*').order('created_at', { ascending: false }),
      supabase
        .from('organizations')
        .select('*')
        .order('name', { ascending: true }),
      supabase.from('job_bids').select('*').order('created_at', { ascending: false }),
      supabase.from('job_messages').select('*').order('created_at', { ascending: false }),
      supabase.from('daily_reports').select('*').order('created_at', { ascending: false }),
      supabase.from('damage_reports').select('*').order('created_at', { ascending: false }),
      supabase.from('job_waivers').select('*').order('sent_at', { ascending: false }),
    ])

    if (jobsRes.data) setJobs(jobsRes.data as JobRecord[])
    if (orgsRes.data) setOrgs(orgsRes.data as CrewOrSubOrg[])
    if (waiversRes.data) setJobWaivers(waiversRes.data as typeof jobWaivers)
    if (bidsRes.data) setBids(bidsRes.data as BidRecord[])
    if (msgsRes.data) setMessages(msgsRes.data as MessageRecord[])
    if (dailyRes.data) setDailyReports(dailyRes.data as DailyReportRecord[])
    if (damageRes.data) setDamageReports(damageRes.data as DamageReportRecord[])
  }, [supabase])

  useEffect(() => {
    loadJobsData()

    // Real-time automatic Admin sync when field crews or subs submit Daily or Damage Reports
    const channel = supabase
      .channel('admin-field-reports-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_reports' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setRealtimeAlert('⚡ Live Update: A new Daily Unit Report was just submitted from the field!')
          }
          loadJobsData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'damage_reports' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setRealtimeAlert(
              '🚨 Live Alert: A new Construction Utility Damage Report with photos was just submitted!'
            )
          }
          loadJobsData()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [loadJobsData, supabase])

  const loadJobSpecificGallery = async (job: JobRecord) => {
    const isOpen = Boolean(expandedPhotoJobs[job.id])
    if (isOpen) {
      setExpandedPhotoJobs((prev) => ({ ...prev, [job.id]: false }))
      return
    }

    setExpandedPhotoJobs((prev) => ({ ...prev, [job.id]: true }))

    // Gather all photo paths tied strictly to THIS specific job across reports & storage
    const jobDailyPaths = dailyReports
      .filter((r) => r.job_id === job.id)
      .flatMap((r) => r.photo_paths || [])
    const jobDamagePaths = damageReports
      .filter((r) => r.job_id === job.id)
      .flatMap((r) => r.photo_paths || [])

    const allPaths = Array.from(new Set([...jobDamagePaths, ...jobDailyPaths]))

    if (job.assigned_org_id) {
      const { data: siteFiles } = await supabase.storage
        .from('job-media')
        .list(`${job.assigned_org_id}/${job.id}`)

      if (siteFiles) {
        for (const f of siteFiles) {
          if (f.id && f.name !== '.emptyFolderPlaceholder') {
            allPaths.push(`${job.assigned_org_id}/${job.id}/${f.name}`)
          }
        }
      }
    }

    const resolved: { url: string; label: string }[] = []
    for (const p of Array.from(new Set(allPaths))) {
      const { data } = await supabase.storage.from('job-media').createSignedUrl(p, 3600)
      if (data?.signedUrl) {
        const tag = p.includes('/damage/')
          ? '[Damage]'
          : p.includes('/daily/')
          ? '[Daily]'
          : '[Site]'
        resolved.push({
          url: data.signedUrl,
          label: `${tag} ${p.split('/').pop() || ''}`,
        })
      }
    }

    setJobPhotoMap((prev) => ({ ...prev, [job.id]: resolved }))
  }

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault()
    const formattedLoc = streetAddress
      ? `${streetAddress}, ${jobCity}, ${jobState}`
      : `${jobCity}, ${jobState}`

    const cleanJobNum = jobNumber.trim()
    if (!cleanJobNum) {
      triggerErrorPopup('Please enter a Job Number before posting this job.', 'Job Number Required')
      return
    }

    const { error } = await supabase.from('jobs').insert({
      title: jobTitle.trim() ? jobTitle.trim() : `Job #${cleanJobNum}`,
      description: jobDesc,
      site_address: formattedLoc,
      trade_category: jobSpecialties[0] || 'Directional Boring / HDD',
      contract_name: contractName.trim() || null,
      job_number: cleanJobNum,
      ticket_811_number: ticket811Number.trim() || null,
      ticket_811_url: ticket811Url.trim() || null,
      exchange: exchange.trim() || null,
      warehouse_number: warehouseNumber.trim() || null,
      street_address: streetAddress.trim() || null,
      location: formattedLoc,
      job_city: jobCity,
      job_county: jobCounty.trim() || null,
      job_state: jobState,
      required_specialties: jobSpecialties,
      required_equipment: jobEquipment,
      min_crews_needed: jobCrews,
      estimated_budget: jobBudget,
      assigned_org_id: assignedOrgOnCreate || null,
      status: assignedOrgOnCreate ? 'Assigned' : 'Open',
    })

    if (!error) {
      setJobTitle('')
      setJobNumber('')
      setExchange('')
      setWarehouseNumber('')
      setStreetAddress('')
      setJobDesc('')
      setJobCity('')
      setJobCounty('')
      setAssignedOrgOnCreate('')
      setShowPostModal(false)
      notifyFeedback('✓ Job published with auto-fill headers for Daily & Damage Reports.')
      await loadJobsData()
    } else {
      setShowPostModal(false)
      notifyFeedback(`⚠️ Error publishing job: ${error.message}`)
    }
  }

  const handleAssignContractor = async (jobId: string, orgId: string) => {
    const { error } = await supabase
      .from('jobs')
      .update({
        assigned_org_id: orgId || null,
        status: orgId ? 'Assigned' : 'Open',
      })
      .eq('id', jobId)
    if (error) {
      notifyFeedback(`⚠️ Error assigning contractor: ${error.message}`)
      return
    }
    notifyFeedback('✓ Job assignment updated.')
    await loadJobsData()
  }

  const handleAwardBid = async (bid: BidRecord) => {
    await Promise.all([
      supabase.from('job_bids').update({ status: 'Awarded' }).eq('id', bid.id),
      supabase
        .from('job_bids')
        .update({ status: 'Not_Selected' })
        .eq('job_id', bid.job_id)
        .neq('id', bid.id),
      supabase
        .from('jobs')
        .update({ assigned_org_id: bid.org_id, status: 'Assigned' })
        .eq('id', bid.job_id),
    ])
    notifyFeedback('✓ Bid awarded, competing bids closed, and subcontractor assigned to job.')
    await loadJobsData()
  }

  const handleSendOutOfTownWaiver = async (job: JobRecord) => {
    if (!job.assigned_org_id) {
      triggerErrorPopup(
        'Assign a subcontractor to this job first before sending the Out-of-Town Per Diem Waiver.',
        'Subcontractor Required'
      )
      return
    }
    setSendingWaiverJobId(job.id)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { error } = await supabase.from('job_waivers').upsert(
      {
        job_id: job.id,
        org_id: job.assigned_org_id,
        waiver_type: 'Out_Of_Town_Per_Diem',
        status: 'Pending',
        waiver_text: OUT_OF_TOWN_WAIVER_TEXT,
        sent_by: user?.id || null,
        sent_at: new Date().toISOString(),
      },
      { onConflict: 'job_id,org_id,waiver_type' }
    )
    setSendingWaiverJobId(null)

    if (error) {
      triggerErrorPopup(`Could not send waiver: ${error.message}`, 'Waiver Error')
      return
    }

    triggerSuccessPopup(
      'Out-of-Town Per Diem & Travel Waiver pushed to the subcontractor’s job portal.',
      'Waiver Sent'
    )
    await loadJobsData()
  }

  const handleUpdateJobStatus = async (jobId: string, nextStatus: string) => {
    await supabase.from('jobs').update({ status: nextStatus }).eq('id', jobId)
    notifyFeedback(`✓ Job status updated to ${nextStatus}.`)
    await loadJobsData()
  }

  const openClaimEditor = (rep: DamageReportRecord) => {
    setEditingClaimReport(rep)
    setMgrSig(rep.manager_signature || '')
    setOkToPay(Boolean(rep.ok_to_pay))
    setDeptCode(rep.dept_code || '')
    setClaimNumber(rep.claim_number || '')
    setAmountPaid(rep.amount_paid != null ? String(rep.amount_paid) : '')
    setCheckNumber(rep.check_number || '')
    setPoNumber(rep.po_number || '')
    setDateClosed(rep.date_closed || '')
  }

  const handleSaveDamageAdminSignoff = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingClaimReport) return
    const today = new Date().toISOString().split('T')[0]

    await supabase
      .from('damage_reports')
      .update({
        manager_signature: mgrSig.trim() || null,
        manager_signed_date: mgrSig.trim() ? today : null,
        ok_to_pay: okToPay,
        ok_to_pay_date: okToPay ? today : null,
        dept_code: deptCode.trim() || null,
        claim_number: claimNumber.trim() || null,
        amount_paid: amountPaid ? Number(amountPaid) : null,
        check_number: checkNumber.trim() || null,
        po_number: poNumber.trim() || null,
        date_closed: dateClosed || null,
        status: dateClosed ? 'Closed' : 'Under_Review',
      })
      .eq('id', editingClaimReport.id)

    setEditingClaimReport(null)
    notifyFeedback('✓ Damage report manager sign-off & claims fields saved to PDF.')
    await loadJobsData()
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/jobs')
  }

  const matchingSubCount = orgs.filter((s) => {
    if (s.company_type !== 'Subcontractor') return false
    const stateOk =
      s.operating_states?.includes('ALL') ||
      s.operating_states?.includes(jobState) ||
      s.willing_to_travel
    const allEquip = [...(s.equipment_owned || []), ...(s.equipment_leased || [])]
    const equipOk =
      jobEquipment.length === 0 ||
      jobEquipment.every((reqEq) => allEquip.includes(reqEq))
    const crewOk = (s.crew_count || 1) >= jobCrews
    const budgetOk =
      jobBudget >= (s.min_project_value || 0) &&
      jobBudget <= (s.max_project_value || 9999999)
    return (
      stateOk &&
      equipOk &&
      crewOk &&
      budgetOk &&
      s.availability_status !== 'At_Capacity'
    )
  }).length

  const visibleJobs = jobs.filter((j) => {
    const stateOk = stateFilter === 'ALL' || j.job_state === stateFilter
    const statusOk = statusFilter === 'ALL' || j.status === statusFilter
    return stateOk && statusOk
  })

  return (
    <div className={styles.pageWrapper}>
      <AdminCommandHeader
        title="Jobs, 811 Tickets, Waivers & Dispatch"
        subtitle="Post jobs by Job Number, save 811 tickets, send per-job waivers & review field reports"
        rightActions={
          <button onClick={() => setShowPostModal(true)} className={styles.primaryBtn}>
            <PlusCircle className="w-4 h-4 text-amber-300" />
            <span>Post New Job</span>
          </button>
        }
      />

      <main className={styles.container}>
        {realtimeAlert && (
          <div className="p-4 rounded-xl bg-amber-100 border-2 border-amber-400 text-xs sm:text-sm font-extrabold text-amber-950 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2">
              <BellRing className="w-5 h-5 text-amber-700 shrink-0" />
              <span>{realtimeAlert}</span>
            </div>
            <button
              type="button"
              onClick={() => setRealtimeAlert(null)}
              className="text-xs font-bold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <section className="bg-white border border-slate-200 border-t-4 border-t-amber-400 rounded-xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StateSelectDropdown
            label="Filter by State"
            value={stateFilter}
            onChange={setStateFilter}
            includeAllOption
            allOptionLabel="ALL States"
          />

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Job Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={styles.selectInput}
            >
              <option value="ALL">All Statuses ({jobs.length})</option>
              <option value="Open">Open</option>
              <option value="Assigned">Assigned</option>
              <option value="In_Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <button
              onClick={() => router.push('/jobs')}
              className={styles.secondaryBtn + ' w-full justify-center min-h-[46px]'}
            >
              <Briefcase className="w-4 h-4 text-blue-600" />
              <span>Preview Public Job Board</span>
            </button>
          </div>
        </section>

        <section className="space-y-4">
          {visibleJobs.map((job) => {
            const jobBids = bids.filter((b) => b.job_id === job.id)
            const jobMsgs = messages.filter((m) => m.job_id === job.id)
            const jobDaily = dailyReports.filter((r) => r.job_id === job.id)
            const jobDamage = damageReports.filter((r) => r.job_id === job.id)
            const assignedOrg = orgs.find((s) => s.id === job.assigned_org_id)
            const photosForThisJob = jobPhotoMap[job.id] || []

            return (
              <article key={job.id} className={styles.jobCard}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={styles.statusBadge}>{job.status}</span>
                    {job.job_number && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-900 text-white">
                        Job #{job.job_number}
                      </span>
                    )}
                    {job.warehouse_number && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        WH #{job.warehouse_number}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                      <MapPin className="w-3.5 h-3.5" />
                      {job.location || `${job.job_city || ''}, ${job.job_state || ''}`}
                    </span>
                  </div>

                  <span className="text-sm font-extrabold text-blue-700 flex items-center">
                    <DollarSign className="w-4 h-4 text-amber-500" />
                    Est. ${Number(job.estimated_budget || 0).toLocaleString()}
                  </span>
                </div>

                {(() => {
                  const ticketInfo = resolve811Link(job.ticket_811_url, job.job_state)
                  const activeWaiver = job.assigned_org_id
                    ? jobWaivers.find(
                        (w) => w.job_id === job.id && w.org_id === job.assigned_org_id
                      )
                    : undefined

                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                            {job.job_number ? `Job #${job.job_number}` : job.title}
                          </h2>
                          {job.title &&
                            job.job_number &&
                            job.title !== `Job #${job.job_number}` && (
                              <p className="text-xs font-bold text-slate-700 mt-0.5">{job.title}</p>
                            )}
                          {job.description && (
                            <p className="text-xs sm:text-sm text-slate-600 mt-1">{job.description}</p>
                          )}
                        </div>

                        {/* Saved 811 Ticket Badge & Quick Link */}
                        <div className="flex flex-wrap items-center gap-2">
                          {job.ticket_811_number && (
                            <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold">
                              811 Ticket #{job.ticket_811_number}
                            </span>
                          )}
                          <a
                            href={ticketInfo.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                          >
                            <span>{ticketInfo.label} ↗</span>
                          </a>
                        </div>
                      </div>

                      {/* Per-Job Out-of-Town Per Diem Waiver Bar (When Subcontractor Assigned) */}
                      {job.assigned_org_id && assignedOrg?.company_type !== 'In_House' && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs">
                            <span className="font-extrabold text-slate-800 block">
                              Out-of-Town Per Diem &amp; Travel Waiver
                            </span>
                            {activeWaiver?.status === 'Signed' ? (
                              <span className="text-emerald-700 font-bold">
                                ✓ Signed by {activeWaiver.signer_name || 'Subcontractor'} on{' '}
                                {activeWaiver.signed_at
                                  ? new Date(activeWaiver.signed_at).toLocaleDateString()
                                  : 'file'}
                              </span>
                            ) : activeWaiver?.status === 'Pending' ? (
                              <span className="text-amber-700 font-bold">
                                Sent to subcontractor portal • Awaiting signature
                              </span>
                            ) : (
                              <span className="text-slate-500">
                                Required for out-of-town jobs (subcontractor covers per diem &amp; lodging)
                              </span>
                            )}
                          </div>

                          {activeWaiver?.status !== 'Signed' && (
                            <button
                              type="button"
                              disabled={sendingWaiverJobId === job.id}
                              onClick={() => handleSendOutOfTownWaiver(job)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition"
                            >
                              {sendingWaiverJobId === job.id
                                ? 'Sending...'
                                : activeWaiver
                                ? 'Resend Waiver to Portal'
                                : 'Send Out-of-Town Waiver'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      Assigned Crew or Subcontractor
                    </label>
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-300">
                      <span className="text-xs font-extrabold text-slate-900 truncate">
                        {assignedOrg
                          ? `${assignedOrg.company_type === 'In_House' ? '[IN-HOUSE] ' : ''}${assignedOrg.name}`
                          : 'Unassigned (Open on Bid Board)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAssignModalJob(job)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shrink-0 transition"
                      >
                        {assignedOrg ? 'Change / Reassign' : 'Search & Assign'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                      Lifecycle Stage
                    </label>
                    <select
                      value={job.status || 'Open'}
                      onChange={(e) => handleUpdateJobStatus(job.id, e.target.value)}
                      className={styles.selectInput}
                    >
                      <option value="Open">Open</option>
                      <option value="Assigned">Assigned</option>
                      <option value="In_Progress">In_Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                </div>

                {/* Live Submitted Daily Unit Reports & Utility Damage Reports for THIS Job */}
                {(jobDaily.length > 0 || jobDamage.length > 0) && (
                  <div className="space-y-3 pt-3 border-t border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                        <span>
                          Field Reports on This Job ({jobDaily.length} Daily • {jobDamage.length} Damage)
                        </span>
                      </h3>

                      <button
                        type="button"
                        onClick={() => loadJobSpecificGallery(job)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5 text-amber-400" />
                        <span>
                          {expandedPhotoJobs[job.id]
                            ? 'Hide Job Photo Gallery'
                            : 'Open Job Photo Gallery'}
                        </span>
                      </button>
                    </div>

                    {jobDamage.map((dmg) => (
                      <div
                        key={dmg.id}
                        className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-extrabold text-red-800 flex items-center gap-1">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            Damage Report ({dmg.report_date}) • {dmg.utility_damaged || 'Utility'} (
                            {dmg.utility_owner || 'Owner'})
                          </span>
                          <p className="text-slate-700 mt-0.5">
                            Cause: <strong>{dmg.cause_code}</strong> • Photos:{' '}
                            <strong>{(dmg.photo_paths || []).length}</strong> • Status:{' '}
                            <strong>{dmg.status}</strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openClaimEditor(dmg)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-800 font-bold text-xs hover:bg-red-100"
                          >
                            Manager Sign-Off &amp; Claim #
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPdfDaily(null)
                              setPdfJobTitle(job.title)
                              setPdfCompanyName(assignedOrg?.name || '')
                              setPdfDamage(dmg)
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-400" />
                            <span>View / Save PDF</span>
                          </button>
                        </div>
                      </div>
                    ))}

                    {jobDaily.map((rep) => (
                      <div
                        key={rep.id}
                        className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-extrabold text-slate-900">
                            Daily Unit Report ({rep.work_date} • {rep.day_of_week || 'Daily'})
                          </span>
                          <p className="text-slate-600 mt-0.5">
                            Foreman: {rep.foreman_name || 'N/A'} • {(rep.unit_rows || []).length} unit
                            row(s) • {(rep.photo_paths || []).length} photo(s)
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setPdfDamage(null)
                            setPdfJobTitle(job.title)
                            setPdfCompanyName(assignedOrg?.name || '')
                            setPdfDaily(rep)
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center gap-1 self-start sm:self-auto"
                        >
                          <FileText className="w-3.5 h-3.5 text-amber-400" />
                          <span>View / Save PDF</span>
                        </button>
                      </div>
                    ))}

                    {/* Job-Isolated Photo Gallery for THIS Specific Job */}
                    {expandedPhotoJobs[job.id] && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <p className="text-xs font-extrabold text-slate-700">
                          Photos Uploaded Exclusively for &ldquo;{job.title}&rdquo; ({photosForThisJob.length})
                        </p>
                        {photosForThisJob.length === 0 ? (
                          <p className="text-xs text-slate-400">No photos uploaded on this job yet.</p>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {photosForThisJob.map((ph, idx) => (
                              <a
                                key={idx}
                                href={ph.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-xl overflow-hidden border border-slate-200 bg-white block"
                              >
                                <img
                                  src={ph.url}
                                  alt={ph.label}
                                  className="w-full h-32 object-cover"
                                />
                                <p className="p-1.5 text-[11px] font-semibold text-slate-700 truncate">
                                  {ph.label}
                                </p>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {jobBids.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <Gavel className="w-3.5 h-3.5 text-amber-500" />
                      Bids Received ({jobBids.length})
                    </h3>
                    {jobBids.map((bid) => {
                      const bidder = orgs.find((s) => s.id === bid.org_id)
                      return (
                        <div
                          key={bid.id}
                          className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-extrabold text-slate-900">
                              {bidder?.name || 'Subcontractor'} • $
                              {Number(bid.bid_amount).toLocaleString()}
                            </span>
                            <span className="ml-2 px-2 py-0.5 rounded bg-white border border-amber-300 text-[11px] font-bold">
                              {bid.status}
                            </span>
                            {bid.notes && <p className="text-slate-600 mt-0.5">{bid.notes}</p>}
                          </div>

                          {bid.status !== 'Awarded' && (
                            <button
                              type="button"
                              onClick={() => handleAwardBid(bid)}
                              className={styles.primaryBtn}
                            >
                              <Award className="w-3.5 h-3.5 text-amber-300" />
                              <span>Award &amp; Assign</span>
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {jobMsgs.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      RFIs &amp; Field Messages ({jobMsgs.length})
                    </h3>
                    {jobMsgs.map((msg) => (
                      <div
                        key={msg.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
                      >
                        <span className="font-bold text-blue-700 mr-1.5">
                          [{msg.message_type || 'RFI'}]
                        </span>
                        {msg.content}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </section>
      </main>

      {/* Post New Job Modal with Auto-Fill Header Metadata */}
      {showPostModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                Post Official K.S. Trenchco Job
              </h2>
              <button
                onClick={() => setShowPostModal(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-700"
              >
                Close ✕
              </button>
            </div>

            <form onSubmit={handleCreateJob} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-900 mb-1">
                    Job Number (Primary ID) *
                  </label>
                  <input
                    type="text"
                    required
                    value={jobNumber}
                    onChange={(e) => setJobNumber(e.target.value)}
                    placeholder="e.g. KST-105"
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Scope Summary (Optional)
                  </label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. 6,000 LF Fiber Bore & Handholes"
                    className={styles.textInput}
                  />
                </div>
              </div>

              {/* Saved 811 Ticket Number & Link */}
              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-amber-950">
                    811 Locate Ticket &amp; Quick Link
                  </span>
                  <a
                    href={resolve811Link(null, jobState).href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-extrabold text-blue-700 hover:underline"
                  >
                    Open {resolve811Link(null, jobState).portalName} ↗
                  </a>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      811 Ticket Number
                    </label>
                    <input
                      type="text"
                      value={ticket811Number}
                      onChange={(e) => setTicket811Number(e.target.value)}
                      placeholder="e.g. 2612070412"
                      className={styles.textInput}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      811 Ticket Direct URL
                    </label>
                    <input
                      type="url"
                      value={ticket811Url}
                      onChange={(e) => setTicket811Url(e.target.value)}
                      placeholder="https://exactix.sc811.com/..."
                      className={styles.textInput}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Contract</label>
                  <input
                    type="text"
                    value={contractName}
                    onChange={(e) => setContractName(e.target.value)}
                    placeholder="Comporium"
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exchange</label>
                  <input
                    type="text"
                    value={exchange}
                    onChange={(e) => setExchange(e.target.value)}
                    placeholder="Rock Hill"
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Warehouse #</label>
                  <input
                    type="text"
                    value={warehouseNumber}
                    onChange={(e) => setWarehouseNumber(e.target.value)}
                    placeholder="WH-01"
                    className={styles.textInput}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Street Address / Corridor
                </label>
                <input
                  type="text"
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="e.g. 1420 Celanese Rd"
                  className={styles.textInput}
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Job City</label>
                  <input
                    type="text"
                    required
                    value={jobCity}
                    onChange={(e) => setJobCity(e.target.value)}
                    placeholder="Rock Hill"
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">County</label>
                  <input
                    type="text"
                    value={jobCounty}
                    onChange={(e) => setJobCounty(e.target.value)}
                    placeholder="York"
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <StateSelectDropdown
                    label="State"
                    value={jobState}
                    onChange={setJobState}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Direct Assign (Optional — In-House Crew or Subcontractor)
                </label>
                <select
                  value={assignedOrgOnCreate}
                  onChange={(e) => setAssignedOrgOnCreate(e.target.value)}
                  className={styles.selectInput}
                >
                  <option value="">Leave Open on Job Board for Bids</option>
                  {orgs.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.company_type === 'In_House' ? '[IN-HOUSE] ' : '[SUB] '}
                      {org.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Est. Budget ($)
                  </label>
                  <input
                    type="number"
                    required
                    value={jobBudget}
                    onChange={(e) => setJobBudget(Number(e.target.value))}
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Min. Crews Needed
                  </label>
                  <select
                    value={jobCrews}
                    onChange={(e) => setJobCrews(Number(e.target.value))}
                    className={styles.selectInput}
                  >
                    <option value={1}>1 Crew</option>
                    <option value={2}>2 Crews</option>
                    <option value={3}>3 Crews</option>
                    <option value={4}>4+ Crews</option>
                  </select>
                </div>
              </div>

              <MultiSelectDropdown
                label="Required Trade Specialties"
                placeholder="Select required specialties..."
                options={SPECIALTY_LIST.map((s) => ({ value: s, label: s }))}
                selected={jobSpecialties}
                onChange={setJobSpecialties}
              />

              <MultiSelectDropdown
                label="Required Equipment Fleet"
                placeholder="Select required equipment..."
                options={EQUIPMENT_LIST.map((e) => ({ value: e, label: e }))}
                selected={jobEquipment}
                onChange={setJobEquipment}
              />

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Scope Summary
                </label>
                <textarea
                  rows={2}
                  required
                  value={jobDesc}
                  onChange={(e) => setJobDesc(e.target.value)}
                  placeholder="Describe bore footage, soil conditions, and schedule..."
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-100 border border-amber-300 text-xs font-bold text-amber-950">
                ⚡ Auto-Match Preview: {matchingSubCount} qualified &amp; available subcontractor(s) match this job.
              </div>

              <button
                type="submit"
                className={styles.primaryBtn + ' w-full justify-center py-3'}
              >
                Publish Job
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Admin Manager Sign-Off & Claims Modal for Damage Reports */}
      {editingClaimReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                Damage Report Manager Sign-Off &amp; Claims
              </h3>
              <button
                type="button"
                onClick={() => setEditingClaimReport(null)}
                className="text-xs font-bold text-slate-400 hover:text-slate-700"
              >
                Close ✕
              </button>
            </div>

            <form onSubmit={handleSaveDamageAdminSignoff} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  MANAGER SIGNATURE
                </label>
                <input
                  type="text"
                  value={mgrSig}
                  onChange={(e) => setMgrSig(e.target.value)}
                  placeholder="Kyle / Kathy / Will"
                  className={styles.textInput + ' italic font-serif'}
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-extrabold text-slate-800 pt-1">
                <input
                  type="checkbox"
                  checked={okToPay}
                  onChange={(e) => setOkToPay(e.target.checked)}
                  className="w-4 h-4"
                />
                <span>OK TO PAY</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">DEPT. CODE</label>
                  <input
                    type="text"
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">CLAIM NUMBER</label>
                  <input
                    type="text"
                    value={claimNumber}
                    onChange={(e) => setClaimNumber(e.target.value)}
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">AMOUNT PAID ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">CHECK NUMBER</label>
                  <input
                    type="text"
                    value={checkNumber}
                    onChange={(e) => setCheckNumber(e.target.value)}
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">P.O. NUMBER</label>
                  <input
                    type="text"
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value)}
                    className={styles.textInput}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">DATE CLOSED</label>
                  <input
                    type="date"
                    value={dateClosed}
                    onChange={(e) => setDateClosed(e.target.value)}
                    className={styles.textInput}
                  />
                </div>
              </div>

              <button type="submit" className={styles.primaryBtn + ' w-full justify-center py-3'}>
                Save Manager Sign-Off &amp; Update PDF
              </button>
            </form>
          </div>
        </div>
      )}

      {assignModalJob && (
        <SearchableAssignModal
          jobId={assignModalJob.id}
          jobTitle={assignModalJob.title}
          jobNumber={assignModalJob.job_number}
          jobState={assignModalJob.job_state}
          currentAssignedOrgId={assignModalJob.assigned_org_id}
          orgs={orgs}
          onClose={() => setAssignModalJob(null)}
          onAssigned={async (assignedName) => {
            notifyFeedback(
              assignedName
                ? `✓ Job assigned to ${assignedName}. They can now open Daily & Damage Reports.`
                : '✓ Job unassigned and returned to Open status.'
            )
            await loadJobsData()
          }}
        />
      )}

      <ReportPdfModal
        dailyReport={pdfDaily}
        damageReport={pdfDamage}
        jobTitle={pdfJobTitle}
        companyName={pdfCompanyName}
        onClose={() => {
          setPdfDaily(null)
          setPdfDamage(null)
        }}
      />
    </div>
  )
}
