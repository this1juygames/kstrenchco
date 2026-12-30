'use client'

import AdminCommandHeader from '@/components/admin/AdminCommandHeader'
import { OUT_OF_TOWN_WAIVER_TEXT, resolve811Link } from '@/lib/legal/out-of-town-waiver'
import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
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
  FolderOpen,
  ChevronDown,
  ChevronUp,
  Search,
  X,
  ExternalLink,
  StickyNote,
  Save,
  Check,
  Copy,
  Trash2,
  Clock,
  Eye,
  Pencil,
} from 'lucide-react'

const styles = {
  pageWrapper: 'min-h-screen bg-[#F8FAFC] text-slate-900 pb-16',
  header: 'bg-white border-b border-slate-200 sticky top-0 z-20',
  headerInner: 'max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-2',
  primaryBtn:
    'min-h-[42px] w-fit px-4 py-2 rounded-xl bg-[#1560BD] hover:bg-[#10468C] active:bg-[#0C356B] border border-[#FCA5A5] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-xs transition',
  secondaryBtn:
    'min-h-[42px] w-fit px-3.5 py-2 rounded-xl bg-white border border-[#FCA5A5] hover:bg-slate-50 active:bg-slate-100 text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition',
  container: 'max-w-6xl mx-auto px-4 pt-6 space-y-5',
  selectInput:
    'w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition',
  textInput:
    'w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition',
  jobCard:
    'bg-white border border-[#FCA5A5] rounded-3xl shadow-sm hover:shadow-md relative transition-all',
  statusBadge:
    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border',
}

function normalizeJobNumberDisplay(raw: string | null | undefined): string {
  const clean = (raw || '').trim()
  if (!clean) return ''
  return clean.replace(/^#+/, '#')
}

function normalizeJobNumberSearch(raw: string | null | undefined): string {
  return (raw || '').trim().replace(/^#+/, '').toLowerCase()
}

function getCleanJobTitle(job: { title: string | null; job_number: string | null }): string {
  const cleanTitle = (job.title || '').trim()
  if (!cleanTitle) return ''
  return cleanTitle.replace(/^Job\s*#+/i, 'Job #')
}

function isRedundantJobTitle(job: { title: string | null; job_number: string | null }): boolean {
  const numNorm = normalizeJobNumberSearch(job.job_number)
  const titleNorm = (job.title || '').replace(/^Job\s*#*/i, '').trim().toLowerCase()
  return !titleNorm || (Boolean(numNorm) && titleNorm === numNorm)
}

interface JobNoteEntry {
  id: string
  job_id: string
  content: string
  author_id: string | null
  author_name: string | null
  entry_type?: 'manual' | 'system' | null
  created_at: string
}

interface CrewGroup {
  crewId: string | null
  crewName: string
  dateAdded: string
  workers: string[]
}

interface RosterJobSummary {
  groups: CrewGroup[]
  count: number
  latestWorkDate: string
  collapsedCrewText: string
}

function formatNoteTimestamp(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const dateStr = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const timeStr = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
  return `${dateStr} • ${timeStr}`
}

function formatShortDate(dateStr: string): string {
  if (!dateStr) return ''
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00` : dateStr
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function normalizeJobStatus(status: string | null | undefined): 'Open' | 'In_Progress' | 'Completed' {
  if (status === 'Completed' || status === 'Finished') return 'Completed'
  if (status === 'In_Progress' || status === 'Assigned') return 'In_Progress'
  return 'Open'
}

function getDisplayStatusLabel(status: string | null | undefined): string {
  const norm = normalizeJobStatus(status)
  if (norm === 'In_Progress') return 'In Progress'
  return norm
}

const JOB_STATUS_OPTIONS: Array<{
  value: 'Open' | 'In_Progress' | 'Completed'
  label: string
  hint: string
  dotClass: string
  activeRowClass: string
  activeTextClass: string
}> = [
  {
    value: 'Open',
    label: 'Open',
    hint: 'Unassigned • ready to dispatch',
    dotClass: 'bg-[#0284C7]',
    activeRowClass: 'bg-sky-50',
    activeTextClass: 'text-[#0284C7]',
  },
  {
    value: 'In_Progress',
    label: 'In Progress',
    hint: 'Assigned • active job',
    dotClass: 'bg-[#4F46E5]',
    activeRowClass: 'bg-indigo-50',
    activeTextClass: 'text-[#4F46E5]',
  },
  {
    value: 'Completed',
    label: 'Completed',
    hint: 'Work finished',
    dotClass: 'bg-[#059669]',
    activeRowClass: 'bg-emerald-50',
    activeTextClass: 'text-[#059669]',
  },
]

function getCollapsedPillTone(status: string | null | undefined): {
  pillBg: string
  badge: string
  dot: string
  subtext: string
  chevronBtn: string
} {
  const norm = normalizeJobStatus(status)
  if (norm === 'Open') {
    return {
      pillBg: 'bg-[#93C5FD] hover:bg-[#7AB6FC]',
      badge: 'bg-white/75 text-slate-900 border-slate-900/15',
      dot: 'bg-slate-900',
      subtext: 'text-slate-900/80',
      chevronBtn: 'bg-white/75 border-slate-900/15 text-slate-900 hover:bg-white',
    }
  }
  if (norm === 'In_Progress') {
    return {
      pillBg: 'bg-[#2563EB] hover:bg-[#1D4ED8]',
      badge: 'bg-white/20 text-white border-white/40',
      dot: 'bg-white',
      subtext: 'text-blue-50/95',
      chevronBtn: 'bg-white/20 border-white/40 text-white hover:bg-white/30',
    }
  }
  return {
    pillBg: 'bg-[#15D8B3] hover:bg-[#12C2A1]',
    badge: 'bg-white/50 text-slate-900 border-slate-900/20',
    dot: 'bg-slate-900',
    subtext: 'text-slate-800',
    chevronBtn: 'bg-white/50 border-slate-900/20 text-slate-900 hover:bg-white/75',
  }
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
  const [highlightedJobId, setHighlightedJobId] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const targetId = params.get("jobId")
    if (!targetId) return

    setHighlightedJobId(targetId)
    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`job-card-${targetId}`)
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" })
      }
    }, 350)
    const clearTimer = window.setTimeout(() => setHighlightedJobId(null), 3500)

    return () => {
      window.clearTimeout(scrollTimer)
      window.clearTimeout(clearTimer)
    }
  }, [])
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
  const [jobNumberSearch, setJobNumberSearch] = useState('')
  const [expandedJobIds, setExpandedJobIds] = useState<string[]>([])
  const toggleJobExpanded = (id: string) => {
    setOpenStatusMenuJobId((curr) => (curr === id ? null : curr))
    setExpandedJobIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }
  const [noteEntriesByJob, setNoteEntriesByJob] = useState<Record<string, JobNoteEntry[]>>({})
  const [notesTick, setNotesTick] = useState(0)
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})
  const [savingNoteJobId, setSavingNoteJobId] = useState<string | null>(null)
  const [savedNoteJobId, setSavedNoteJobId] = useState<string | null>(null)
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null)
  const [notesTableMissing, setNotesTableMissing] = useState(false)
  const [notesError, setNotesError] = useState<string | null>(null)
  const [selectedNote, setSelectedNote] = useState<{ entry: JobNoteEntry; jobHeading: string } | null>(null)
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null)
  const [editingJobId, setEditingJobId] = useState<string | null>(null)

  const [expandedReportsJobIds, setExpandedReportsJobIds] = useState<string[]>([])
  const [expandedNotesJobIds, setExpandedNotesJobIds] = useState<string[]>([])
  const [expandedCrewKeys, setExpandedCrewKeys] = useState<Record<string, boolean>>({})
  const [statusDrafts, setStatusDrafts] = useState<Record<string, 'Open' | 'In_Progress' | 'Completed'>>({})
  const [openStatusMenuJobId, setOpenStatusMenuJobId] = useState<string | null>(null)
  const [deleteTargetJob, setDeleteTargetJob] = useState<JobRecord | null>(null)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [deletingJob, setDeletingJob] = useState(false)
  const [deleteJobError, setDeleteJobError] = useState<string | null>(null)
  const [openFilterStatusMenu, setOpenFilterStatusMenu] = useState(false)

  useEffect(() => {
    if (!openFilterStatusMenu) return
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (!target?.closest('[data-filter-status-dropdown]')) {
        setOpenFilterStatusMenu(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenFilterStatusMenu(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [openFilterStatusMenu])

  useEffect(() => {
    if (!openStatusMenuJobId) return
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (!target?.closest('[data-job-status-dropdown]')) {
        setOpenStatusMenuJobId(null)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenStatusMenuJobId(null)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [openStatusMenuJobId])
  const [savingAllJobId, setSavingAllJobId] = useState<string | null>(null)
  const [savedAllJobId, setSavedAllJobId] = useState<string | null>(null)

  const toggleReportsExpanded = (id: string) => {
    setExpandedReportsJobIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }
  const toggleNotesExpanded = (id: string) => {
    setExpandedNotesJobIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }
  const isCrewGroupOpen = (jobId: string, groupKey: string, totalGroups: number): boolean => {
    const key = `${jobId}::${groupKey}`
    if (expandedCrewKeys[key] !== undefined) return expandedCrewKeys[key]
    return totalGroups <= 1
  }
  const toggleCrewGroup = (jobId: string, groupKey: string, totalGroups: number) => {
    const key = `${jobId}::${groupKey}`
    const currentlyOpen = isCrewGroupOpen(jobId, groupKey, totalGroups)
    setExpandedCrewKeys((prev) => ({ ...prev, [key]: !currentlyOpen }))
  }
  const setAllCrewGroups = (jobId: string, groups: CrewGroup[], open: boolean) => {
    setExpandedCrewKeys((prev) => {
      const next = { ...prev }
      for (const g of groups) {
        next[`${jobId}::${g.crewId || 'additional'}`] = open
      }
      return next
    })
  }

  const [rosterTick, setRosterTick] = useState(0)
  const [sharedCountsByJob, setSharedCountsByJob] = useState<Record<string, number>>({})
  const [rosterByJob, setRosterByJob] = useState<Record<string, RosterJobSummary>>({})

  const loadJobNotes = useCallback(async () => {
    const sb = createClient()
    let { data, error } = await sb
      .from('job_note_entries')
      .select('id, job_id, content, author_id, author_name, entry_type, created_at')
      .order('created_at', { ascending: false })

    if (error && /entry_type/i.test(error.message)) {
      const fb = await sb
        .from('job_note_entries')
        .select('id, job_id, content, author_id, author_name, created_at')
        .order('created_at', { ascending: false })
      data = fb.data as typeof data
      error = fb.error
    }

    if (error) {
      if (/job_note_entries|schema cache|does not exist|permission denied/i.test(error.message)) {
        setNotesTableMissing(true)
      }
      return
    }
    setNotesTableMissing(false)
    const grouped: Record<string, JobNoteEntry[]> = {}
    for (const row of (data || []) as JobNoteEntry[]) {
      if (!grouped[row.job_id]) grouped[row.job_id] = []
      grouped[row.job_id].push(row)
    }
    setNoteEntriesByJob(grouped)
  }, [])

  useEffect(() => {
    void loadJobNotes()
  }, [loadJobNotes, notesTick])

  const loadRosterSummary = useCallback(async () => {
    const sb = createClient()
    const [daysRes, memRes, crewsRes, workersRes] = await Promise.all([
      sb
        .from('job_crew_days')
        .select('id, job_id, work_date, source_crew_id')
        .order('work_date', { ascending: true }),
      sb
        .from('job_crew_day_members')
        .select('job_crew_day_id, worker_id, source_crew_id, is_foreman, created_at')
        .is('released_at', null),
      sb.from('in_house_crews').select('id, name'),
      sb.from('in_house_workers').select('id, full_name'),
    ])
    if (daysRes.error || memRes.error) return

      const crewNameMap = new Map<string, string>()
      for (const c of crewsRes.data || []) crewNameMap.set(c.id, c.name)

      const workerNameMap = new Map<string, string>()
      for (const w of workersRes.data || []) {
        workerNameMap.set(
          w.id,
          String(w.full_name || 'Worker').replace(/\s*\(No Account\)/gi, '').trim()
        )
      }

      const dayInfoMap = new Map<string, { job_id: string; work_date: string; source_crew_id: string | null }>()
      for (const day of daysRes.data || []) {
        dayInfoMap.set(day.id, {
          job_id: day.job_id,
          work_date: day.work_date,
          source_crew_id: day.source_crew_id || null,
        })
      }

      const perJobWorkers = new Map<
        string,
        Map<string, { name: string; crewId: string | null; isForeman: boolean; firstDate: string; lastDate: string }>
      >()

      for (const m of memRes.data || []) {
        const dInfo = dayInfoMap.get(m.job_crew_day_id)
        if (!dInfo) continue
        if (!perJobWorkers.has(dInfo.job_id)) perJobWorkers.set(dInfo.job_id, new Map())
        const wMap = perJobWorkers.get(dInfo.job_id)!
        const crewId = m.source_crew_id || dInfo.source_crew_id || null
        const prev = wMap.get(m.worker_id)
        const name = workerNameMap.get(m.worker_id) || 'Worker'
        if (!prev) {
          wMap.set(m.worker_id, {
            name,
            crewId,
            isForeman: Boolean(m.is_foreman),
            firstDate: dInfo.work_date,
            lastDate: dInfo.work_date,
          })
        } else {
          if (dInfo.work_date < prev.firstDate) prev.firstDate = dInfo.work_date
          if (dInfo.work_date >= prev.lastDate) {
            prev.lastDate = dInfo.work_date
            prev.crewId = crewId
            prev.isForeman = Boolean(m.is_foreman)
          }
        }
      }

      const next: Record<string, RosterJobSummary> = {}
      for (const [jobId, wMap] of perJobWorkers.entries()) {
        if (wMap.size === 0) continue
        const groupMap = new Map<
          string,
          { crewId: string | null; crewName: string; dateAdded: string; rows: Array<{ name: string; isForeman: boolean }> }
        >()
        let latestWorkDate = ''

        for (const w of wMap.values()) {
          if (w.lastDate > latestWorkDate) latestWorkDate = w.lastDate
          const key = w.crewId || '__additional__'
          const crewName = w.crewId ? crewNameMap.get(w.crewId) || 'In-House Crew' : 'Additional Workers'
          const g = groupMap.get(key)
          if (!g) {
            groupMap.set(key, {
              crewId: w.crewId,
              crewName,
              dateAdded: w.firstDate,
              rows: [{ name: w.name, isForeman: w.isForeman }],
            })
          } else {
            if (w.firstDate < g.dateAdded) g.dateAdded = w.firstDate
            g.rows.push({ name: w.name, isForeman: w.isForeman })
          }
        }

        const groups: CrewGroup[] = Array.from(groupMap.values())
          .sort((a, b) => {
            if (a.crewId && !b.crewId) return -1
            if (!a.crewId && b.crewId) return 1
            if (a.dateAdded !== b.dateAdded) return a.dateAdded.localeCompare(b.dateAdded)
            return a.crewName.localeCompare(b.crewName)
          })
          .map((g) => ({
            crewId: g.crewId,
            crewName: g.crewName,
            dateAdded: g.dateAdded,
            workers: g.rows
              .sort((a, b) => Number(b.isForeman) - Number(a.isForeman) || a.name.localeCompare(b.name))
              .map((r) => r.name),
          }))

        const standingNames = groups.filter((g) => g.crewId).map((g) => g.crewName)
        const count = wMap.size
        const workerCountWord = `${count} ${count === 1 ? 'Worker' : 'Workers'}`
        const collapsedCrewText =
          standingNames.length > 0
            ? `${standingNames.join(' + ')} • ${workerCountWord}`
            : workerCountWord

        next[jobId] = {
          groups,
          count,
          latestWorkDate,
          collapsedCrewText,
        }
      }
    setRosterByJob(next)
  }, [])

  useEffect(() => {
    void loadRosterSummary()
  }, [loadRosterSummary, rosterTick])

  const appendSystemJobNote = async (jobId: string, content: string) => {
    if (!content.trim()) return
    const sb = createClient()
    const {
      data: { user },
    } = await sb.auth.getUser()
    let authorName: string | null = null
    if (user) {
      const { data: prof } = await sb
        .from('profiles')
        .select('full_name, email')
        .eq('id', user.id)
        .maybeSingle()
      authorName = prof?.full_name || prof?.email || user.email || null
    }
    let { data, error } = await sb
      .from('job_note_entries')
      .insert({
        job_id: jobId,
        content,
        author_id: user?.id ?? null,
        author_name: authorName,
        entry_type: 'system',
      })
      .select('id, job_id, content, author_id, author_name, entry_type, created_at')
      .single()

    if (error && /entry_type/i.test(error.message)) {
      const fb = await sb
        .from('job_note_entries')
        .insert({
          job_id: jobId,
          content: `[Auto Log] ${content}`,
          author_id: user?.id ?? null,
          author_name: authorName,
        })
        .select('id, job_id, content, author_id, author_name, created_at')
        .single()
      data = fb.data as typeof data
      error = fb.error
    }

    if (!error && data) {
      setNoteEntriesByJob((prev) => ({
        ...prev,
        [jobId]: [data as JobNoteEntry, ...(prev[jobId] || [])],
      }))
    }
  }

  const handleSaveAllCard = async (job: JobRecord) => {
    const sb = createClient()
    const prevNorm = normalizeJobStatus(job.status)
    const nextStatus = statusDrafts[job.id] ?? prevNorm
    const statusDirty = nextStatus !== prevNorm
    const cleanNote = (noteDrafts[job.id] || '').trim()
    const noteDirty = cleanNote.length > 0

    if (!statusDirty && !noteDirty) {
      setSavingAllJobId(job.id)
      try {
        await loadJobsData()
        setSavedAllJobId(job.id)
        window.setTimeout(() => {
          setSavedAllJobId((curr) => (curr === job.id ? null : curr))
        }, 2000)
      } finally {
        setSavingAllJobId(null)
      }
      return
    }

    setSavingAllJobId(job.id)
    setNotesError(null)

    try {
      const {
        data: { user },
      } = await sb.auth.getUser()

      let authorName: string | null = null
      if (user) {
        const { data: prof } = await sb
          .from('profiles')
          .select('full_name, email')
          .eq('id', user.id)
          .maybeSingle()
        authorName = prof?.full_name || prof?.email || user.email || null
      }

      if (statusDirty) {
        const { error: statusErr } = await sb
          .from('jobs')
          .update({ status: nextStatus })
          .eq('id', job.id)
        if (statusErr) throw new Error(statusErr.message)

        setJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, status: nextStatus } : j))
        )
        await appendSystemJobNote(
          job.id,
          `Status changed ${getDisplayStatusLabel(prevNorm)} → ${getDisplayStatusLabel(nextStatus)}`
        )
      }

      if (noteDirty) {
        let { data, error: noteErr } = await sb
          .from('job_note_entries')
          .insert({
            job_id: job.id,
            content: cleanNote,
            author_id: user?.id ?? null,
            author_name: authorName,
            entry_type: 'manual',
          })
          .select('id, job_id, content, author_id, author_name, entry_type, created_at')
          .single()

        if (noteErr && /entry_type/i.test(noteErr.message)) {
          const fb = await sb
            .from('job_note_entries')
            .insert({
              job_id: job.id,
              content: cleanNote,
              author_id: user?.id ?? null,
              author_name: authorName,
            })
            .select('id, job_id, content, author_id, author_name, created_at')
            .single()
          data = fb.data as typeof data
          noteErr = fb.error
        }

        if (noteErr || !data) {
          throw new Error(noteErr?.message || 'Could not save note.')
        }

        setNoteEntriesByJob((prev) => ({
          ...prev,
          [job.id]: [data as JobNoteEntry, ...(prev[job.id] || [])],
        }))
        setNoteDrafts((prev) => ({ ...prev, [job.id]: '' }))
        setExpandedNotesJobIds((prev) => (prev.includes(job.id) ? prev : [...prev, job.id]))
      }

      setStatusDrafts((prev) => {
        const next = { ...prev }
        delete next[job.id]
        return next
      })
      setNotesTableMissing(false)
      setRosterTick((t) => t + 1)
      setNotesTick((t) => t + 1)
      await loadJobsData()

      setSavedAllJobId(job.id)
      window.setTimeout(() => {
        setSavedAllJobId((curr) => (curr === job.id ? null : curr))
      }, 2600)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save changes.'
      if (/job_note_entries|schema cache|does not exist/i.test(msg)) {
        setNotesTableMissing(true)
        setNotesError('Run the job_note_entries SQL in Supabase SQL Editor first.')
      } else {
        setNotesError(msg)
      }
      triggerErrorPopup(msg, 'Save Failed')
    } finally {
      setSavingAllJobId(null)
    }
  }

  const handleSaveJobNote = async (jobId: string) => {
    const cleanText = (noteDrafts[jobId] || '').trim()
    if (!cleanText) return
    const sb = createClient()
    setSavingNoteJobId(jobId)
    setNotesError(null)

    const {
      data: { user },
    } = await sb.auth.getUser()

    let authorName: string | null = null
    if (user) {
      const { data: prof } = await sb
        .from('profiles')
        .select('full_name, email')
        .eq('id', user.id)
        .maybeSingle()
      authorName = prof?.full_name || prof?.email || user.email || null
    }

    let { data, error } = await sb
      .from('job_note_entries')
      .insert({
        job_id: jobId,
        content: cleanText,
        author_id: user?.id ?? null,
        author_name: authorName,
        entry_type: 'manual',
      })
      .select('id, job_id, content, author_id, author_name, entry_type, created_at')
      .single()

    if (error && /entry_type/i.test(error.message)) {
      const fb = await sb
        .from('job_note_entries')
        .insert({
          job_id: jobId,
          content: cleanText,
          author_id: user?.id ?? null,
          author_name: authorName,
        })
        .select('id, job_id, content, author_id, author_name, created_at')
        .single()
      data = fb.data as typeof data
      error = fb.error
    }

    setSavingNoteJobId(null)
    if (error || !data) {
      const msg = error?.message || 'Could not save note.'
      if (/job_note_entries|schema cache|does not exist/i.test(msg)) {
        setNotesTableMissing(true)
        setNotesError('Run the job_note_entries SQL in Supabase SQL Editor first.')
      } else {
        setNotesError(msg)
      }
      return
    }

    setNotesTableMissing(false)
    setNoteEntriesByJob((prev) => ({
      ...prev,
      [jobId]: [data as JobNoteEntry, ...(prev[jobId] || [])],
    }))
    setNoteDrafts((prev) => ({ ...prev, [jobId]: '' }))
    setExpandedNotesJobIds((prev) => (prev.includes(jobId) ? prev : [...prev, jobId]))
    setSavedNoteJobId(jobId)
    window.setTimeout(() => {
      setSavedNoteJobId((curr) => (curr === jobId ? null : curr))
    }, 2400)
  }

  const handleDeleteJobNote = async (entry: JobNoteEntry) => {
    const ok = window.confirm('Delete this saved note permanently?')
    if (!ok) return
    const sb = createClient()
    setDeletingNoteId(entry.id)
    const { error } = await sb.from('job_note_entries').delete().eq('id', entry.id)
    setDeletingNoteId(null)
    if (error) {
      triggerErrorPopup(error.message, 'Delete Failed')
      return
    }
    setNoteEntriesByJob((prev) => ({
      ...prev,
      [entry.job_id]: (prev[entry.job_id] || []).filter((n) => n.id !== entry.id),
    }))
    setSelectedNote((curr) => (curr?.entry.id === entry.id ? null : curr))
  }

  const handleCopyNoteText = async (entry: JobNoteEntry) => {
    try {
      await navigator.clipboard.writeText(entry.content)
      setCopiedNoteId(entry.id)
      window.setTimeout(() => {
        setCopiedNoteId((curr) => (curr === entry.id ? null : curr))
      }, 2000)
    } catch {
      // User can select text inside modal
    }
  }

  const [showPostModal, setShowPostModal] = useState(false)
  const [savingJob, setSavingJob] = useState(false)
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

  const handleDeleteJob = async () => {
    if (!deleteTargetJob) return
    if (deleteConfirmText.trim().toUpperCase() !== 'CONFIRM') return
    setDeletingJob(true)
    setDeleteJobError(null)
    // Remove uploaded files from job-packets storage before cascading the DB row
    const [{ data: shareFiles }, { data: packetFiles }] = await Promise.all([
      supabase.from('job_packet_shares').select('storage_path').eq('job_id', deleteTargetJob.id),
      supabase.from('job_packet_files').select('storage_path').eq('job_id', deleteTargetJob.id),
    ])
    const pathsToRemove = Array.from(
      new Set(
        [...(shareFiles || []), ...(packetFiles || [])]
          .map((r) => r.storage_path)
          .filter(Boolean)
      )
    )
    if (pathsToRemove.length > 0) {
      await supabase.storage.from('job-packets').remove(pathsToRemove)
    }

    const { error } = await supabase.from('jobs').delete().eq('id', deleteTargetJob.id)
    if (error) {
      setDeleteJobError(error.message || 'Failed to delete job.')
      setDeletingJob(false)
      return
    }
    setDeletingJob(false)
    setDeleteTargetJob(null)
    setDeleteConfirmText('')
    await loadJobsData()
  }

  const loadJobsData = useCallback(async () => {
    const [jobsRes, orgsRes, bidsRes, msgsRes, dailyRes, damageRes, waiversRes, sharesRes] = await Promise.all([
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
      supabase.from('job_packet_shares').select('job_id'),
    ])

    if (jobsRes.data) setJobs(jobsRes.data as JobRecord[])
    if (orgsRes.data) setOrgs(orgsRes.data as CrewOrSubOrg[])
    if (waiversRes.data) setJobWaivers(waiversRes.data as typeof jobWaivers)
    if (bidsRes.data) setBids(bidsRes.data as BidRecord[])
    if (msgsRes.data) setMessages(msgsRes.data as MessageRecord[])
    if (dailyRes.data) setDailyReports(dailyRes.data as DailyReportRecord[])
    if (damageRes.data) setDamageReports(damageRes.data as DamageReportRecord[])
    if (sharesRes.data) {
      const counts: Record<string, number> = {}
      for (const row of sharesRes.data as Array<{ job_id: string }>) {
        counts[row.job_id] = (counts[row.job_id] || 0) + 1
      }
      setSharedCountsByJob(counts)
    }
    await Promise.all([loadRosterSummary(), loadJobNotes()])
  }, [supabase, loadRosterSummary, loadJobNotes])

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
    if (savingJob) return
    setSavingJob(true)
    const formattedLoc = streetAddress
      ? `${streetAddress}, ${jobCity}, ${jobState}`
      : `${jobCity}, ${jobState}`

    const cleanJobNum = jobNumber.trim()
    if (!cleanJobNum) {
      triggerErrorPopup('Please enter a Job Number before posting this job.', 'Job Number Required')
      setSavingJob(false)
      return
    }

    const { data: createdJob, error } = await supabase.from('jobs').insert({
      title: jobTitle.trim() ? jobTitle.trim() : `Job ${normalizeJobNumberDisplay(cleanJobNum)}`,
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
      status: assignedOrgOnCreate ? 'In_Progress' : 'Open',
    }).select('id').single()

    if (!error) {
      setJobTitle('')
      setJobNumber('')
      setTicket811Number('')
      setTicket811Url('')
      setExchange('')
      setWarehouseNumber('')
      setStreetAddress('')
      setJobDesc('')
      setJobCity('')
      setJobCounty('')
      setAssignedOrgOnCreate('')
      setShowPostModal(false)
      if (createdJob?.id) {
        notifyFeedback('✓ Job published — opening Job Folder to upload blueprints.')
        router.push(`/admin/jobs/${createdJob.id}`)
      } else {
        notifyFeedback('✓ Job published with auto-fill headers for Daily & Damage Reports.')
        await loadJobsData()
      }
    } else {
      setShowPostModal(false)
      notifyFeedback(`⚠️ Error publishing job: ${error.message}`)
    }
    setSavingJob(false)
  }

  const handleAssignContractor = async (jobId: string, orgId: string) => {
    const { error } = await supabase
      .from('jobs')
      .update({
        assigned_org_id: orgId || null,
        status: orgId ? 'In_Progress' : rosterByJob[jobId]?.count ? 'In_Progress' : 'Open',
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
        .update({ assigned_org_id: bid.org_id, status: 'In_Progress' })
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

  const resetJobForm = () => {
    setJobTitle('')
    setContractName('Comporium')
    setJobNumber('')
    setTicket811Number('')
    setTicket811Url('')
    setExchange('')
    setWarehouseNumber('')
    setStreetAddress('')
    setJobCity('')
    setJobCounty('')
    setJobState('SC')
    setJobDesc('')
    setJobBudget(45000)
    setJobCrews(1)
    setAssignedOrgOnCreate('')
    setJobSpecialties(['Directional Boring / HDD'])
    setJobEquipment(['Directional Drill / Boring Rig (HDD)'])
  }

  const openCreateJobModal = () => {
    setEditingJobId(null)
    resetJobForm()
    setShowPostModal(true)
  }

  const openEditJobModal = (job: JobRecord) => {
    setEditingJobId(job.id)
    setJobTitle(job.title || '')
    setContractName(job.contract_name || 'Comporium')
    setJobNumber(job.job_number || '')
    setTicket811Number(job.ticket_811_number || '')
    setTicket811Url(job.ticket_811_url || '')
    setExchange(job.exchange || '')
    setWarehouseNumber(job.warehouse_number || '')
    setStreetAddress(job.street_address || '')
    setJobCity(job.job_city || '')
    setJobCounty(job.job_county || '')
    setJobState(job.job_state || 'SC')
    setJobDesc(job.description || '')
    setJobBudget(Number(job.estimated_budget || 0))
    setJobCrews(Number(job.min_crews_needed || 1))
    setAssignedOrgOnCreate(job.assigned_org_id || '')
    setJobSpecialties(Array.isArray(job.required_specialties) ? job.required_specialties : [])
    setJobEquipment(Array.isArray(job.required_equipment) ? job.required_equipment : [])
    setShowPostModal(true)
  }

  const closeJobModal = () => {
    setShowPostModal(false)
    setEditingJobId(null)
  }

  const handleUpdateJob = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingJobId) return
    const prevJob = jobs.find((j) => j.id === editingJobId)
    const cleanJobNum = jobNumber.trim()
    if (!cleanJobNum) {
      triggerErrorPopup('Please enter a Job Number before saving.', 'Job Number Required')
      return
    }

    const formattedLoc = streetAddress
      ? `${streetAddress}, ${jobCity}, ${jobState}`
      : `${jobCity}, ${jobState}`
    const nextTitle = jobTitle.trim() ? jobTitle.trim() : `Job ${normalizeJobNumberDisplay(cleanJobNum)}`
    const nextOrgId = assignedOrgOnCreate || null
    const hasRoster = Boolean(rosterByJob[editingJobId]?.count)
    const prevNorm = normalizeJobStatus(prevJob?.status)
    const nextStatus =
      prevNorm === 'Completed'
        ? 'Completed'
        : nextOrgId || hasRoster
        ? 'In_Progress'
        : 'Open'

    const { error } = await supabase
      .from('jobs')
      .update({
        title: nextTitle,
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
        assigned_org_id: nextOrgId,
        status: nextStatus,
      })
      .eq('id', editingJobId)

    if (error) {
      notifyFeedback(`⚠️ Error saving job: ${error.message}`)
      return
    }

    const changes: string[] = []
    if (prevJob) {
      if ((prevJob.job_number || '') !== cleanJobNum) {
        changes.push(`Job # updated: ${prevJob.job_number || '—'} → ${cleanJobNum}`)
      }
      if (Number(prevJob.estimated_budget || 0) !== Number(jobBudget || 0)) {
        changes.push(
          `Price updated: $${Number(prevJob.estimated_budget || 0).toLocaleString()} → $${Number(jobBudget || 0).toLocaleString()}`
        )
      }
      if ((prevJob.ticket_811_number || '') !== ticket811Number.trim()) {
        changes.push(`811 Ticket updated: ${prevJob.ticket_811_number || '—'} → ${ticket811Number.trim() || '—'}`)
      }
      if ((prevJob.warehouse_number || '') !== warehouseNumber.trim()) {
        changes.push(`WH # updated: ${prevJob.warehouse_number || '—'} → ${warehouseNumber.trim() || '—'}`)
      }
      if ((prevJob.description || '') !== jobDesc) {
        changes.push('Scope of work updated')
      }
      if (prevNorm !== nextStatus) {
        changes.push(`Status changed ${getDisplayStatusLabel(prevNorm)} → ${getDisplayStatusLabel(nextStatus)}`)
      }
    }
    if (changes.length > 0) {
      await appendSystemJobNote(editingJobId, changes.join(' • '))
    }

    setShowPostModal(false)
    setEditingJobId(null)
    notifyFeedback('✓ Job updated.')
    await loadJobsData()
  }

  const handleUpdateJobStatus = async (jobId: string, nextStatus: string) => {
    const prevJob = jobs.find((j) => j.id === jobId)
    const prevLabel = getDisplayStatusLabel(prevJob?.status)
    const nextLabel = getDisplayStatusLabel(nextStatus)
    await supabase.from('jobs').update({ status: nextStatus }).eq('id', jobId)
    if (prevLabel !== nextLabel) {
      await appendSystemJobNote(jobId, `Status changed ${prevLabel} → ${nextLabel}`)
    }
    notifyFeedback(`✓ Job status updated to ${nextLabel}.`)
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

  const normalizedSearch = normalizeJobNumberSearch(jobNumberSearch)

  const visibleJobs = jobs.filter((j) => {
    const stateOk = stateFilter === 'ALL' || j.job_state === stateFilter
    const statusOk = statusFilter === 'ALL' || normalizeJobStatus(j.status) === statusFilter
    const jobNumOk =
      !normalizedSearch ||
      normalizeJobNumberSearch(j.job_number).includes(normalizedSearch)
    return stateOk && statusOk && jobNumOk
  })

  return (
    <div className={styles.pageWrapper}>
      <AdminCommandHeader
        title="Jobs, 811 Tickets, Waivers & Dispatch"
        subtitle="Post jobs by Job Number, save 811 tickets, send per-job waivers & review field reports"
        rightActions={
          <button onClick={openCreateJobModal} className={styles.primaryBtn}>
            <PlusCircle className="w-4 h-4 text-white" />
            <span>Post New Job</span>
          </button>
        }
      />

      <main className={styles.container}>
        {realtimeAlert && (
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm font-bold text-slate-800 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2">
              <BellRing className="w-5 h-5 text-[#1560BD] shrink-0" />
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

        <section className={'bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-sm relative' + (openFilterStatusMenu ? ' z-[15]' : '')}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_180px_190px_auto] gap-3 items-end">
            <div className="sm:col-span-2 lg:col-span-1">
              <label
                htmlFor="job-number-search"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1"
              >
                Search by Job Number
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="job-number-search"
                  type="text"
                  inputMode="search"
                  value={jobNumberSearch}
                  onChange={(e) => setJobNumberSearch(e.target.value)}
                  placeholder="Search by job number..."
                  className={styles.textInput + ' pl-10 pr-10'}
                />
                {jobNumberSearch && (
                  <button
                    type="button"
                    onClick={() => setJobNumberSearch('')}
                    aria-label="Clear job number search"
                    className="min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <StateSelectDropdown
                label="State"
                value={stateFilter}
                onChange={setStateFilter}
                includeAllOption
                allOptionLabel="All States"
              />
            </div>

            <div>
              <label
                id="filter-status-label"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1"
              >
                Status
              </label>
              {(() => {
                const filterItems: Array<{
                  value: string
                  label: string
                  hint: string
                  dotClass: string
                  activeRowClass: string
                  activeTextClass: string
                }> = [
                  {
                    value: 'ALL',
                    label: `All Statuses (${jobs.length})`,
                    hint: 'Show every job',
                    dotClass: 'bg-slate-400',
                    activeRowClass: 'bg-slate-100',
                    activeTextClass: 'text-slate-900',
                  },
                  ...JOB_STATUS_OPTIONS.map((opt) => ({
                    ...opt,
                    label: `${opt.label} (${
                      jobs.filter((j) => normalizeJobStatus(j.status) === opt.value).length
                    })`,
                  })),
                ]
                const activeItem =
                  filterItems.find((item) => item.value === statusFilter) || filterItems[0]

                return (
                  <div className="relative" data-filter-status-dropdown>
                    <button
                      id="filter-status-btn"
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={openFilterStatusMenu}
                      aria-labelledby="filter-status-label filter-status-btn"
                      onClick={() => {
                        setOpenStatusMenuJobId(null)
                        setOpenFilterStatusMenu((prev) => !prev)
                      }}
                      className={
                        'w-full min-h-[44px] px-3 py-2 rounded-xl bg-white border text-left flex items-center justify-between gap-2 transition focus:outline-none ' +
                        (openFilterStatusMenu
                          ? 'border-[#1560BD] ring-2 ring-[#1560BD]/15'
                          : 'border-[#FCA5A5] hover:bg-slate-50')
                      }
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${activeItem.dotClass}`}
                        />
                        <span className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                          {activeItem.label}
                        </span>
                      </span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                          openFilterStatusMenu ? 'rotate-180 text-[#1560BD]' : ''
                        }`}
                      />
                    </button>

                    {openFilterStatusMenu && (
                      <div
                        role="listbox"
                        aria-labelledby="filter-status-label"
                        className="absolute left-0 right-0 lg:right-auto lg:w-[220px] top-full mt-1.5 z-30 bg-white border border-[#FCA5A5] rounded-xl shadow-xl py-1"
                      >
                        {filterItems.map((item) => {
                          const isSelected = item.value === statusFilter
                          return (
                            <button
                              key={item.value}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setStatusFilter(item.value)
                                setOpenFilterStatusMenu(false)
                              }}
                              className={
                                'w-full min-h-[48px] px-3.5 py-2 text-left flex items-center justify-between gap-3 transition ' +
                                (isSelected
                                  ? item.activeRowClass
                                  : 'hover:bg-slate-50 active:bg-slate-100')
                              }
                            >
                              <span className="flex items-start gap-2.5 min-w-0">
                                <span
                                  aria-hidden="true"
                                  className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${item.dotClass}`}
                                />
                                <span className="min-w-0">
                                  <span
                                    className={`block text-xs sm:text-sm font-bold leading-tight ${
                                      isSelected ? item.activeTextClass : 'text-slate-900'
                                    }`}
                                  >
                                    {item.label}
                                  </span>
                                  <span className="block text-[11px] font-medium text-slate-500 mt-0.5">
                                    {item.hint}
                                  </span>
                                </span>
                              </span>
                              {isSelected && (
                                <Check
                                  aria-hidden="true"
                                  className={`w-4 h-4 shrink-0 ${item.activeTextClass}`}
                                />
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            <button
              type="button"
              onClick={() => router.push('/jobs')}
              className="min-h-[44px] w-full sm:w-fit px-3.5 py-2 rounded-xl bg-white border border-[#FCA5A5] hover:bg-slate-50 text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition"
            >
              <Briefcase className="w-4 h-4 text-[#1560BD]" />
              <span>Public Job Board</span>
            </button>
          </div>

          {normalizedSearch && (
            <p className="text-[11px] font-medium text-slate-500 mt-2">
              Showing {visibleJobs.length} {visibleJobs.length === 1 ? 'job' : 'jobs'} matching job number &ldquo;{jobNumberSearch.trim()}&rdquo;
            </p>
          )}
        </section>
        <section className="space-y-3.5">
          {visibleJobs.length === 0 ? (
            <div className="bg-white border border-[#FCA5A5] rounded-2xl p-8 text-center shadow-sm space-y-2">
              <p className="text-sm font-bold text-slate-900">
                {normalizedSearch
                  ? `No jobs found for job number "${jobNumberSearch.trim()}"`
                  : 'No jobs match your current filters'}
              </p>
              <p className="text-xs text-slate-500">
                {normalizedSearch
                  ? 'This search filters by job number only. Try another number or clear the search.'
                  : 'Try switching the State or Status filter above.'}
              </p>
              {normalizedSearch && (
                <button
                  type="button"
                  onClick={() => setJobNumberSearch('')}
                  className={styles.secondaryBtn + ' mt-2'}
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            visibleJobs.map((job) => {
              const jobBids = bids.filter((b) => b.job_id === job.id)
              const jobMsgs = messages.filter((m) => m.job_id === job.id)
              const jobDaily = dailyReports.filter((r) => r.job_id === job.id)
              const jobDamage = damageReports.filter((r) => r.job_id === job.id)
              const assignedOrg = orgs.find((s) => s.id === job.assigned_org_id)
              const rosterInfo = rosterByJob[job.id]
              const jobNoteEntries = noteEntriesByJob[job.id] || []
              const photosForThisJob = jobPhotoMap[job.id] || []
              const isExpanded = expandedJobIds.includes(job.id)
              const isReportsExpanded = expandedReportsJobIds.includes(job.id)
              const isNotesExpanded = expandedNotesJobIds.includes(job.id)
              const formattedNum = normalizeJobNumberDisplay(job.job_number)
              const cleanTitle = getCleanJobTitle(job)
              const hasDistinctTitle = !isRedundantJobTitle(job)
              const jobHeading = formattedNum
                ? `Job ${formattedNum}`
                : cleanTitle || 'Untitled Job'
              const normStatus = normalizeJobStatus(job.status)
              const statusLabel = getDisplayStatusLabel(job.status)
              const tone = getCollapsedPillTone(job.status)
              const ticketInfo = resolve811Link(job.ticket_811_url, job.job_state)
              const activeWaiver = job.assigned_org_id
                ? jobWaivers.find(
                    (w) => w.job_id === job.id && w.org_id === job.assigned_org_id
                  )
                : undefined

              const hasRoster = Boolean(rosterInfo && rosterInfo.count > 0)
              const hasInHouseOrg = Boolean(assignedOrg && assignedOrg.company_type === 'In_House')
              const hasSub = Boolean(assignedOrg && assignedOrg.company_type !== 'In_House')

              const assignmentTitle =
                (hasRoster || hasInHouseOrg) && hasSub
                  ? 'In-House Roster & Subcontractor'
                  : hasSub
                  ? 'Subcontractor'
                  : hasRoster || hasInHouseOrg
                  ? 'In-House Roster'
                  : 'Assignment'

              const cityState =
                [job.job_city, job.job_state].filter(Boolean).join(', ') ||
                job.location ||
                ''

              const whoSummary =
                (hasRoster || hasInHouseOrg) && hasSub && assignedOrg
                  ? `${rosterInfo ? rosterInfo.collapsedCrewText : 'In-House'} + Sub: ${assignedOrg.name}`
                  : hasSub && assignedOrg
                  ? `Subcontractor: ${assignedOrg.name}`
                  : hasRoster && rosterInfo
                  ? rosterInfo.collapsedCrewText
                  : hasInHouseOrg && assignedOrg
                  ? assignedOrg.name
                  : 'Unassigned'

              const collapsedLine2 = [whoSummary, cityState].filter(Boolean).join('  •  ')

              const noteDraft = noteDrafts[job.id] ?? ''
              const isSavingNote = savingNoteJobId === job.id
              const isSavedNote = savedNoteJobId === job.id
              const totalReports = jobDaily.length + jobDamage.length
              const draftStatus = statusDrafts[job.id] ?? normStatus
              const isStatusMenuOpen = openStatusMenuJobId === job.id
              const selectedStatusOpt =
                JOB_STATUS_OPTIONS.find((opt) => opt.value === draftStatus) ||
                JOB_STATUS_OPTIONS[0]
              const statusDirty = draftStatus !== normStatus
              const noteDirty = Boolean(noteDraft.trim())
              const cardDirty = statusDirty || noteDirty
              const isSavingAll = savingAllJobId === job.id
              const isSavedAll = savedAllJobId === job.id && !cardDirty
              const allCrewsExpanded = Boolean(
                rosterInfo &&
                  rosterInfo.groups.length > 0 &&
                  rosterInfo.groups.every((g) =>
                    isCrewGroupOpen(job.id, g.crewId || 'additional', rosterInfo.groups.length)
                  )
              )

              return (
                <article
                  key={job.id}
                  id={`job-card-${job.id}`}
                  className={styles.jobCard + (isStatusMenuOpen ? ' z-10' : '') + (highlightedJobId === job.id ? ' ring-2 ring-[#1560BD] ring-offset-2 transition' : '')}
                >
                  {/* Full-Filled Vibrant 3-Color Centered Pill (2-Line Spacing) */}
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleJobExpanded(job.id)}
                    className={
                      'w-full min-h-[78px] py-4 relative transition ' +
                      (isExpanded
                        ? 'px-14 sm:px-40 rounded-t-[23px] flex flex-col items-center justify-center gap-1 text-center '
                        : 'pl-4 pr-12 sm:pl-6 sm:pr-14 rounded-[23px] flex flex-col sm:grid sm:grid-cols-[1fr_148px_1fr] sm:items-center justify-center gap-1.5 sm:gap-4 text-left ') +
                      tone.pillBg
                    }
                  >
                    <span className={isExpanded ? 'inline-flex flex-wrap items-center justify-center gap-2' : 'contents'}>
                      <span
                        className={
                          'text-base sm:text-lg font-extrabold tracking-tight min-w-0 ' +
                          (isExpanded ? '' : 'sm:justify-self-start sm:text-left whitespace-nowrap truncate ') +
                          (normStatus === 'In_Progress' ? 'text-white' : 'text-slate-900')
                        }
                      >
                        {jobHeading}
                      </span>
                      {!isExpanded && (
                        <span
                          className={
                            'inline-flex items-center justify-center gap-2 px-3 py-1 rounded-full text-sm font-semibold border shrink-0 self-start sm:self-auto sm:justify-self-center sm:w-[138px] whitespace-nowrap ' +
                            tone.badge
                          }
                        >
                          <span className={'w-1.5 h-1.5 rounded-full ' + tone.dot} />
                          {statusLabel}
                        </span>
                      )}
                    </span>
                    <span
                      className={
                        'text-xs sm:text-[13px] font-medium break-words ' +
                        (isExpanded ? '' : 'sm:justify-self-end sm:text-right ') +
                        tone.subtext
                      }
                    >
                      {isExpanded && hasDistinctTitle ? cleanTitle : collapsedLine2}
                    </span>
                    {isExpanded && (
                      <span
                        className={
                          'sm:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border mt-0.5 ' +
                          tone.badge
                        }
                      >
                        <span className={'w-1.5 h-1.5 rounded-full ' + tone.dot} />
                        {statusLabel}
                      </span>
                    )}
                    <span className="flex items-center gap-2 absolute right-3.5 top-1/2 -translate-y-1/2">
                      {isExpanded && (
                        <span
                          className={
                            'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ' +
                            tone.badge
                          }
                        >
                          <span className={'w-1.5 h-1.5 rounded-full ' + tone.dot} />
                          {statusLabel}
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        className={
                          'w-8 h-8 rounded-full border flex items-center justify-center transition ' +
                          tone.chevronBtn
                        }
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </span>
                  </button>

                  {isExpanded && (
                    <div>
                      {/* Option 2 Split: 2 columns on desktop, single column on mobile */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 lg:divide-x lg:divide-slate-200">
                        {/* Left Column: Details, Location, Scope & Snug Action Buttons */}
                        <div className="p-4 sm:p-6 space-y-4">
                          <div className="space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Details &amp; Location
                            </p>
                            <div className="flex items-start gap-1.5 text-sm font-medium text-slate-800">
                              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                              <span>
                                {job.location || `${job.job_city || ''}, ${job.job_state || ''}`}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {job.warehouse_number && (
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                  WH #{job.warehouse_number}
                                </span>
                              )}
                              {job.ticket_811_number && (
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                  811 #{String(job.ticket_811_number).trim().replace(/^#+/, '')}
                                </span>
                              )}
                            </div>
                          </div>

                          {job.description && (
                            <div className="space-y-1">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Scope of Work
                              </p>
                              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                                {job.description}
                              </p>
                            </div>
                          )}

                          <p className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                            <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              Estimated:{' '}
                              <strong className="text-slate-900">
                                ${Number(job.estimated_budget || 0).toLocaleString()}
                              </strong>
                            </span>
                          </p>

                          {/* Snug w-fit text-hugging buttons stacked vertically */}
                          <div className="flex flex-col items-start gap-2 pt-1">
                            <a
                              href={ticketInfo.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-fit min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#FCA5A5] hover:bg-blue-50 hover:border-[#1560BD] text-[#1560BD] text-xs font-bold inline-flex items-center gap-1.5 transition"
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span>Open 811 Portal</span>
                            </a>

                            <Link
                              href={`/admin/jobs/${job.id}`}
                              className="w-fit min-h-[42px] px-4 py-2 rounded-xl bg-[#1560BD] hover:bg-[#10468C] active:bg-[#0C356B] border border-[#FCA5A5] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
                            >
                              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                              <span>Open Job Folder</span>
                            </Link>

                            {(sharedCountsByJob[job.id] || 0) > 0 && (
                              <Link
                                href={`/admin/jobs/${job.id}?tab=released`}
                                className="w-fit min-h-[42px] px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-[#FCA5A5] text-[#4F46E5] text-xs font-bold inline-flex items-center gap-1.5 transition"
                              >
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>View Released Folder ({sharedCountsByJob[job.id]})</span>
                              </Link>
                            )}

                            <button
                              type="button"
                              onClick={() => openEditJobModal(job)}
                              className="w-fit min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#FCA5A5] hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 transition"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#1560BD] shrink-0" />
                              <span>Edit Job</span>
                            </button>
                          </div>
                        </div>

                        {/* Right Column: Collapsible Multi-Crew Roster, Lifecycle Stage, Add Note + Save All */}
                        <div className="p-4 sm:p-6 border-t lg:border-t-0 border-slate-200 space-y-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                {assignmentTitle}
                              </label>
                              <div className="flex items-center gap-2 shrink-0">
                                {rosterInfo && rosterInfo.groups.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAllCrewGroups(job.id, rosterInfo.groups, !allCrewsExpanded)
                                    }
                                    className="text-[11px] font-bold text-[#1560BD] hover:underline whitespace-nowrap"
                                  >
                                    {allCrewsExpanded ? 'Collapse All' : 'Expand All'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setAssignModalJob(job)}
                                  className="w-fit min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#FCA5A5] hover:bg-slate-50 text-slate-800 text-xs font-bold shrink-0 transition"
                                >
                                  {assignedOrg || rosterInfo ? 'Manage' : 'Assign'}
                                </button>
                              </div>
                            </div>

                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                              {rosterInfo &&
                                rosterInfo.groups.map((g) => {
                                  const gKey = g.crewId || 'additional'
                                  const isCrewOpen = isCrewGroupOpen(
                                    job.id,
                                    gKey,
                                    rosterInfo.groups.length
                                  )
                                  return (
                                    <div
                                      key={gKey}
                                      className="rounded-xl bg-white border border-slate-200 overflow-hidden"
                                    >
                                      <button
                                        type="button"
                                        aria-expanded={isCrewOpen}
                                        onClick={() =>
                                          toggleCrewGroup(job.id, gKey, rosterInfo.groups.length)
                                        }
                                        className="w-full min-h-[42px] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition"
                                      >
                                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                          <Users className="w-3.5 h-3.5 text-[#1560BD] shrink-0" />
                                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                                            {g.crewName}
                                          </span>
                                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[10px] font-semibold text-slate-600">
                                            {g.workers.length} {g.workers.length === 1 ? 'worker' : 'workers'}
                                          </span>
                                          {g.dateAdded && (
                                            <span className="text-[11px] font-medium text-slate-500">
                                              Added {formatShortDate(g.dateAdded)}
                                            </span>
                                          )}
                                        </div>
                                        <span className="w-6 h-6 rounded-md bg-slate-50 border border-[#FCA5A5]/80 text-slate-600 flex items-center justify-center shrink-0">
                                          {isCrewOpen ? (
                                            <ChevronUp className="w-3.5 h-3.5" />
                                          ) : (
                                            <ChevronDown className="w-3.5 h-3.5" />
                                          )}
                                        </span>
                                      </button>
                                      {isCrewOpen && (
                                        <div className="px-3 py-2.5 border-t border-slate-100 bg-slate-50/60">
                                          <p className="text-xs text-slate-700 leading-relaxed break-words">
                                            {g.workers
                                              .map((w) => w.replace(/\s*\(No Account\)/gi, '').trim())
                                              .join(', ')}
                                          </p>
                                        </div>
                                      )}
                                    </div>
                                  )
                                })}

                              {assignedOrg && (
                                <div className={rosterInfo ? 'pt-2 border-t border-slate-200 space-y-0.5' : 'space-y-0.5'}>
                                  <p className="text-xs sm:text-sm font-bold text-slate-900 break-words">
                                    {hasInHouseOrg ? 'In-House: ' : 'Subcontractor: '}
                                    {assignedOrg.name}
                                  </p>
                                </div>
                              )}

                              {!rosterInfo && !assignedOrg && (
                                <p className="text-xs sm:text-sm font-medium text-slate-500">
                                  Unassigned (Open on Bid Board)
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label
                              id={`job-status-label-${job.id}`}
                              className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                            >
                              Job Status
                            </label>
                            <div className="relative" data-job-status-dropdown>
                              <button
                                id={`job-status-btn-${job.id}`}
                                type="button"
                                aria-haspopup="listbox"
                                aria-expanded={isStatusMenuOpen}
                                aria-labelledby={`job-status-label-${job.id} job-status-btn-${job.id}`}
                                onClick={() =>
                                  setOpenStatusMenuJobId((curr) =>
                                    curr === job.id ? null : job.id
                                  )
                                }
                                className={
                                  'w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-white border text-left flex items-center justify-between gap-2 transition focus:outline-none ' +
                                  (isStatusMenuOpen
                                    ? 'border-[#1560BD] ring-2 ring-[#1560BD]/15'
                                    : 'border-[#FCA5A5] hover:bg-slate-50')
                                }
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${selectedStatusOpt.dotClass}`}
                                  />
                                  <span className="text-sm font-bold text-slate-900 truncate">
                                    {selectedStatusOpt.label}
                                  </span>
                                  {statusDirty && (
                                    <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-bold text-[#1560BD] shrink-0">
                                      Unsaved
                                    </span>
                                  )}
                                </span>
                                <ChevronDown
                                  aria-hidden="true"
                                  className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                                    isStatusMenuOpen ? 'rotate-180 text-[#1560BD]' : ''
                                  }`}
                                />
                              </button>

                              {isStatusMenuOpen && (
                                <div
                                  role="listbox"
                                  aria-labelledby={`job-status-label-${job.id}`}
                                  className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-[#FCA5A5] rounded-xl shadow-xl py-1"
                                >
                                  {JOB_STATUS_OPTIONS.map((opt) => {
                                    const isSelected = draftStatus === opt.value
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onClick={() => {
                                          setStatusDrafts((prev) => {
                                            if (opt.value === normStatus) {
                                              const copy = { ...prev }
                                              delete copy[job.id]
                                              return copy
                                            }
                                            return { ...prev, [job.id]: opt.value }
                                          })
                                          setOpenStatusMenuJobId(null)
                                        }}
                                        className={
                                          'w-full min-h-[50px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition ' +
                                          (isSelected
                                            ? opt.activeRowClass
                                            : 'hover:bg-slate-50 active:bg-slate-100')
                                        }
                                      >
                                        <span className="flex items-start gap-2.5 min-w-0">
                                          <span
                                            aria-hidden="true"
                                            className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${opt.dotClass}`}
                                          />
                                          <span className="min-w-0">
                                            <span
                                              className={`block text-sm font-bold leading-tight ${
                                                isSelected ? opt.activeTextClass : 'text-slate-900'
                                              }`}
                                            >
                                              {opt.label}
                                            </span>
                                            <span className="block text-[11px] font-medium text-slate-500 mt-0.5">
                                              {opt.hint}
                                            </span>
                                          </span>
                                        </span>
                                        {isSelected && (
                                          <Check
                                            aria-hidden="true"
                                            className={`w-4 h-4 shrink-0 ${opt.activeTextClass}`}
                                          />
                                        )}
                                      </button>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Add Note Box + Save Note & Save All */}
                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor={`job-note-draft-${job.id}`}
                                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500"
                              >
                                <StickyNote className="w-3.5 h-3.5 text-slate-400" />
                                <span>Add Note</span>
                              </label>
                              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                                Admin Only
                              </span>
                            </div>
                            <textarea
                              id={`job-note-draft-${job.id}`}
                              rows={2}
                              value={noteDraft}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({
                                  ...prev,
                                  [job.id]: e.target.value,
                                }))
                              }
                              placeholder="Add dispatch note, gate code, or site reminder..."
                              className="w-full min-h-[68px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 resize-y transition"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isSavingNote || isSavingAll || !noteDraft.trim()}
                                  onClick={() => void handleSaveJobNote(job.id)}
                                  className="w-fit min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-blue-50 disabled:bg-slate-50 disabled:text-slate-400 border border-[#FCA5A5] text-[#1560BD] text-xs font-bold inline-flex items-center gap-1.5 transition"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>{isSavingNote ? 'Saving...' : 'Save Note'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingAll}
                                  onClick={() => void handleSaveAllCard(job)}
                                  className="w-fit min-h-[38px] px-4 py-1.5 rounded-xl bg-[#1560BD] hover:bg-[#10468C] disabled:bg-slate-100 disabled:text-slate-400 border border-[#FCA5A5] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{isSavingAll ? 'Saving All...' : 'Save All'}</span>
                                </button>
                                {cardDirty && !isSavingAll && (
                                  <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-bold text-[#1560BD]">
                                    Unsaved changes
                                  </span>
                                )}
                                {isSavedAll && (
                                  <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                                    <Check className="w-3.5 h-3.5" />
                                    All Saved
                                  </span>
                                )}
                                {isSavedNote && !isSavedAll && (
                                  <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                                    <Check className="w-3.5 h-3.5" />
                                    Saved to Notes
                                  </span>
                                )}
                              </div>
                              {notesTableMissing && (
                                <span className="text-[11px] font-medium text-slate-500">
                                  Run job_note_entries SQL in Supabase first
                                </span>
                              )}
                              {notesError && !notesTableMissing && (
                                <span className="text-[11px] font-medium text-red-600">
                                  {notesError}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {(jobBids.length > 0 || jobMsgs.length > 0) && (
                        <div className="px-4 py-3 sm:px-6 border-t border-slate-200 space-y-3 bg-white">
                          {jobBids.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <Gavel className="w-3.5 h-3.5 text-[#1560BD]" />
                      Bids Received ({jobBids.length})
                    </h3>
                    {jobBids.map((bid) => {
                      const bidder = orgs.find((s) => s.id === bid.org_id)
                      return (
                        <div
                          key={bid.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-extrabold text-slate-900">
                              {bidder?.name || 'Subcontractor'} • $
                              {Number(bid.bid_amount).toLocaleString()}
                            </span>
                            <span className="ml-2 px-2 py-0.5 rounded bg-white border border-slate-300 text-[11px] font-bold">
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
                              <Award className="w-3.5 h-3.5 text-white" />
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
                        </div>
                      )}

                      {/* Footer Order: 1) Field Reports -> 2) Notes ([Manual] & [Auto Log]) -> 3) Out-of-Town Waiver */}
                      <div className="border-t border-slate-200 divide-y divide-slate-200 bg-slate-50/70 rounded-b-[15px] overflow-hidden">
                        <div>
                          {totalReports === 0 ? (
                            <div className="px-4 py-3 sm:px-6 flex items-center justify-between gap-2 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                                <FileSpreadsheet className="w-4 h-4 text-slate-400" />
                                <span>Field Reports on This Job (0 Daily, 0 Damage)</span>
                              </span>
                              <span className="hidden sm:inline">No reports submitted yet</span>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                aria-expanded={isReportsExpanded}
                                onClick={() => toggleReportsExpanded(job.id)}
                                className="w-full min-h-[48px] px-4 py-3 sm:px-6 flex items-center justify-between gap-2 text-left hover:bg-slate-100/80 border-y border-transparent hover:border-[#FCA5A5]/50 transition"
                              >
                                <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800">
                                  <FileSpreadsheet className="w-4 h-4 text-[#1560BD] shrink-0" />
                                  <span>
                                    Field Reports on This Job ({jobDaily.length} Daily, {jobDamage.length} Damage)
                                  </span>
                                </span>
                                <span className="w-7 h-7 rounded-lg bg-white border border-[#FCA5A5] text-slate-600 flex items-center justify-center shrink-0">
                                  {isReportsExpanded ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
                                </span>
                              </button>
                              {isReportsExpanded && (
                                <div className="px-4 pb-4 sm:px-6 bg-white">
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
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-[#FCA5A5] text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5 text-blue-200" />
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
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 border border-[#FCA5A5] text-white font-bold text-xs flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5 text-blue-200" />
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
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 border border-[#FCA5A5] text-white font-bold text-xs flex items-center gap-1 self-start sm:self-auto"
                        >
                          <FileText className="w-3.5 h-3.5 text-blue-200" />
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
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        <div>
                          <button
                            type="button"
                            aria-expanded={isNotesExpanded}
                            onClick={() => toggleNotesExpanded(job.id)}
                            className="w-full min-h-[48px] px-4 py-3 sm:px-6 flex items-center justify-between gap-2 text-left hover:bg-slate-100/80 transition"
                          >
                            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800">
                              <StickyNote className="w-4 h-4 text-[#1560BD] shrink-0" />
                              <span>Notes ({jobNoteEntries.length} Saved)</span>
                            </span>
                            <span className="w-7 h-7 rounded-lg bg-white border border-[#FCA5A5] text-slate-600 flex items-center justify-center shrink-0">
                              {isNotesExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </span>
                          </button>

                          {isNotesExpanded && (
                            <div className="px-4 pb-4 pt-2 sm:px-6 bg-white space-y-2">
                              {jobNoteEntries.length === 0 ? (
                                <p className="text-xs text-slate-500 py-1">
                                  No saved notes or change logs yet.
                                </p>
                              ) : (
                                jobNoteEntries.map((entry) => {
                                  const isSystem = entry.entry_type === 'system'
                                  return (
                                    <button
                                      key={entry.id}
                                      type="button"
                                      onClick={() => setSelectedNote({ entry, jobHeading })}
                                      className="w-full text-left p-3 rounded-xl bg-slate-50 hover:bg-blue-50/50 border border-[#FCA5A5]/80 hover:border-[#1560BD] transition flex items-start justify-between gap-3 group"
                                    >
                                      <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                          <span
                                            className={
                                              isSystem
                                                ? 'px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold'
                                                : 'px-2 py-0.5 rounded-full bg-blue-50 text-[#1560BD] border border-blue-200 text-[10px] font-bold'
                                            }
                                          >
                                            {isSystem ? 'Auto Log' : 'Manual'}
                                          </span>
                                          <span className="inline-flex items-center gap-1 text-slate-600">
                                            <Clock className="w-3 h-3" />
                                            {formatNoteTimestamp(entry.created_at)}
                                          </span>
                                          {entry.author_name && (
                                            <span className="text-slate-500 font-semibold">
                                              • {entry.author_name}
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-xs sm:text-sm text-slate-800 line-clamp-2 break-words">
                                          {entry.content}
                                        </p>
                                      </div>
                                      <span className="w-fit shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#FCA5A5] text-[11px] font-bold text-[#1560BD] group-hover:border-[#1560BD] mt-0.5">
                                        <Eye className="w-3 h-3" />
                                        <span>View</span>
                                      </span>
                                    </button>
                                  )
                                })
                              )}
                            </div>
                          )}
                        </div>

                        {hasSub && (
                          <div className="px-4 py-3 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="text-xs">
                              <span className="font-bold text-slate-800 block">
                                Out-of-Town Waiver
                              </span>
                              {activeWaiver?.status === 'Signed' ? (
                                <span className="text-emerald-700 font-semibold">
                                  ✓ Signed by {activeWaiver.signer_name || 'Subcontractor'} on{' '}
                                  {activeWaiver.signed_at
                                    ? new Date(activeWaiver.signed_at).toLocaleDateString()
                                    : 'file'}
                                </span>
                              ) : activeWaiver?.status === 'Pending' ? (
                                <span className="text-[#1560BD] font-semibold">
                                  Pending Signature • Sent to subcontractor portal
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
                                className="w-fit min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#FCA5A5] hover:bg-blue-50 hover:border-[#1560BD] text-[#1560BD] text-xs font-bold transition shrink-0"
                              >
                                {sendingWaiverJobId === job.id
                                  ? 'Sending...'
                                  : activeWaiver
                                  ? 'Resend Waiver'
                                  : 'Send Waiver'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {isExpanded && (
                    <div className="px-4 py-3 sm:px-6 border-t border-red-100 bg-red-50/40 flex items-center justify-end rounded-b-[15px]">
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTargetJob(job)
                          setDeleteConfirmText('')
                          setDeleteJobError(null)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Job</span>
                      </button>
                    </div>
                  )}
                </article>
              )
            })
          )}
        </section>
      </main>

      {/* Full Saved Note Viewer Modal */}
      {selectedNote && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Saved note details"
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSelectedNote(null)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] bg-white rounded-2xl border border-[#FCA5A5] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#1560BD]">
                  {selectedNote.jobHeading} • {selectedNote.entry.entry_type === 'system' ? 'Auto Log' : 'Manual Note'}
                </span>
                <p className="text-xs font-semibold text-slate-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#1560BD]" />
                  <span>{formatNoteTimestamp(selectedNote.entry.created_at)}</span>
                  {selectedNote.entry.author_name && (
                    <span>• {selectedNote.entry.author_name}</span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNote(null)}
                aria-label="Close note"
                className="w-fit min-h-[38px] px-3 rounded-xl bg-white border border-[#FCA5A5] hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1 shrink-0 transition"
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 whitespace-pre-wrap break-words leading-relaxed select-text">
                {selectedNote.entry.content}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={deletingNoteId === selectedNote.entry.id}
                onClick={() => void handleDeleteJobNote(selectedNote.entry)}
                className="w-fit min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#FCA5A5] hover:bg-red-50 text-red-700 text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingNoteId === selectedNote.entry.id ? 'Deleting...' : 'Delete Note'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyNoteText(selectedNote.entry)}
                  className="w-fit min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#FCA5A5] hover:bg-blue-50 text-[#1560BD] text-xs font-bold inline-flex items-center gap-1.5 transition"
                >
                  {copiedNoteId === selectedNote.entry.id ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Text</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedNote(null)}
                  className="w-fit min-h-[40px] px-4 py-2 rounded-xl bg-[#1560BD] hover:bg-[#10468C] border border-[#FCA5A5] text-white text-xs font-bold transition"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Post New Job Modal with Auto-Fill Header Metadata */}
      {showPostModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                {editingJobId
                  ? `Edit Job ${normalizeJobNumberDisplay(jobNumber)}`
                  : 'Post Official K.S. Trenchco Job'}
              </h2>
              <button
                type="button"
                onClick={closeJobModal}
                className="w-fit min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
              >
                Close ✕
              </button>
            </div>

            <form onSubmit={editingJobId ? handleUpdateJob : handleCreateJob} className="space-y-3.5">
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
              <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900">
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

              <div className="p-3 rounded-xl bg-blue-50 border border-slate-300 text-xs font-bold text-slate-900">
                ⚡ Auto-Match Preview: {matchingSubCount} qualified &amp; available subcontractor(s) match this job.
              </div>

              <button
                type="submit"
                disabled={savingJob}
                className={styles.primaryBtn + ' w-full justify-center py-3 disabled:opacity-60 disabled:cursor-not-allowed'}
              >
                {savingJob ? (editingJobId ? 'Saving Changes...' : 'Publishing Job...') : (editingJobId ? 'Save Job Changes' : 'Publish & Open Folder →')}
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
          currentStatus={assignModalJob.status}
          onRosterChanged={loadRosterSummary}
          onNotesChanged={loadJobNotes}
          orgs={orgs}
          onClose={() => setAssignModalJob(null)}
          onAssigned={async (assignedName) => {
            const savedJobId = assignModalJob.id
            setStatusDrafts((prev) => {
              const copy = { ...prev }
              delete copy[savedJobId]
              return copy
            })
            notifyFeedback(
              assignedName
                ? `✓ Job assigned to ${assignedName}.`
                : '✓ Job unassigned and returned to Open.'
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

      {deleteTargetJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900">Delete Job</h3>
                <p className="text-xs text-slate-600 mt-1">
                  This will permanently delete <span className="font-bold text-slate-900">{deleteTargetJob.title}</span> and all linked records (daily reports, bids, notes, crew days, and packet shares).
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="delete-job-confirm" className="block text-xs font-bold text-slate-700">
                Type <span className="font-mono text-red-700">CONFIRM</span> to delete this job
              </label>
              <input
                id="delete-job-confirm"
                type="text"
                autoComplete="off"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="CONFIRM"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {deleteJobError && (
              <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {deleteJobError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingJob}
                onClick={() => {
                  setDeleteTargetJob(null)
                  setDeleteConfirmText('')
                  setDeleteJobError(null)
                }}
                className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingJob || deleteConfirmText.trim().toUpperCase() !== 'CONFIRM'}
                onClick={handleDeleteJob}
                className="rounded-lg bg-red-600 hover:bg-red-700 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {deletingJob ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
