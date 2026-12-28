'use client'

import { triggerErrorPopup, triggerSuccessPopup } from '@/components/ui/FeedbackPopupProvider'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  addWorkerToCrew,
  appendAutoLogForJob,
  createCrew,
  quickAddWorker,
  removeWorkerFromCrew,
  renameCrew,
  restoreCrew,
  setCrewMemberRole,
  smartDeleteCrew,
} from '@/lib/in-house/crew-actions'
import {
  getLocalDateString,
  type InHouseCrew,
  type InHouseCrewMember,
  type InHouseWorker,
} from '@/types/in-house'
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HardHat,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react'

// Centralized visual tokens for quick front-end restyling (zero yellow/amber)
const modalStyles = {
  backdrop:
    'fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4',
  shell:
    'w-full max-w-3xl max-h-[92vh] bg-white rounded-t-2xl sm:rounded-2xl border border-[#FCA5A5] shadow-2xl flex flex-col overflow-hidden',
  header: 'px-4 py-3.5 sm:px-5 sm:py-4 bg-white border-b border-slate-200 flex items-start justify-between gap-3',
  chipStrip: 'px-4 py-2.5 sm:px-5 bg-[#F8FAFC] border-b border-slate-200 flex items-center gap-2',
  chip:
    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50/80 border border-[#FCA5A5] text-[11px] font-bold text-slate-800 whitespace-nowrap shrink-0',
  controlsWell: 'px-4 py-3 sm:px-5 bg-white border-b border-slate-200 space-y-2.5',
  searchInput:
    'w-full min-h-[42px] pl-9 pr-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition',
  tabBtnBase:
    'min-h-[40px] flex-1 sm:flex-none px-4 py-1.5 rounded-xl text-xs font-bold border border-[#FCA5A5] transition inline-flex items-center justify-center whitespace-nowrap',
  tabBtnActive: 'bg-[#1560BD] text-white shadow-xs',
  tabBtnInactive: 'bg-white text-slate-700 hover:bg-slate-50',
  sectionLabel: 'text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5',
  outlineBtn:
    'w-fit min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#FCA5A5] hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition',
  outlineBlueBtn:
    'w-fit min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#FCA5A5] hover:bg-blue-50 text-[#1560BD] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition',
  outlineDangerBtn:
    'w-fit min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-[#FCA5A5] hover:bg-red-50 text-red-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition',
  primaryBtn:
    'w-fit min-h-[40px] px-4 py-2 rounded-xl bg-[#1560BD] hover:bg-[#10468C] disabled:bg-slate-300 disabled:text-slate-500 border border-[#FCA5A5] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs shrink-0 transition',
  crewCardIdle: 'rounded-2xl bg-white border border-[#FCA5A5] overflow-hidden transition',
  crewCardSelected: 'rounded-2xl bg-white border border-[#4F46E5] shadow-xs overflow-hidden transition',
  crewHeaderIdle: 'bg-white hover:bg-slate-50/80',
  crewHeaderSelected: 'bg-indigo-50/75 hover:bg-indigo-50',
  footer:
    'px-4 py-3 sm:px-5 bg-[#F8FAFC] border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5',
}

export interface AssignableOrg {
  id: string
  name: string
  company_type: string | null
  base_city: string | null
  base_state: string | null
  operating_states: string[] | null
  specialties?: string[] | null
  equipment_owned: string[] | null
  equipment_leased: string[] | null
  crew_count: number | null
  availability_status: string | null
  is_compliant: boolean | null
}

interface SearchableAssignModalProps {
  jobId: string
  jobTitle: string
  jobNumber?: string | null
  jobState?: string | null
  currentAssignedOrgId: string | null
  currentStatus?: string | null
  orgs: AssignableOrg[]
  onClose: () => void
  onAssigned: (summary: string | null) => Promise<void>
  onRosterChanged?: () => Promise<void> | void
  onNotesChanged?: () => Promise<void> | void
}

interface StagedWorkerSelection {
  workerId: string
  sourceCrewId: string | null
  crewRole: string | null
  isForeman: boolean
}

interface ExistingDayMember {
  id: string
  job_crew_day_id: string
  work_date: string
  worker_id: string
  source_crew_id: string | null
  crew_role: string | null
  is_foreman: boolean
}

function formatJobNum(raw: string | null | undefined): string {
  const clean = (raw || '').trim()
  if (!clean) return ''
  return clean.replace(/^#+/, '#')
}

function formatStatusReadable(status: string | null | undefined): string {
  if (status === 'In_Progress' || status === 'Assigned') return 'In Progress'
  if (status === 'Completed' || status === 'Finished') return 'Completed'
  return 'Open'
}

function getStatusBadgeMeta(status: string | null | undefined): {
  label: string
  className: string
} {
  if (status === 'Completed' || status === 'Finished') {
    return { label: 'Completed', className: 'bg-[#059669] text-white' }
  }
  if (status === 'In_Progress' || status === 'Assigned') {
    return { label: 'In Progress', className: 'bg-[#4F46E5] text-white' }
  }
  return { label: 'Open', className: 'bg-[#0284C7] text-white' }
}

export default function SearchableAssignModal({
  jobId,
  jobTitle,
  jobNumber,
  jobState,
  currentAssignedOrgId,
  currentStatus,
  orgs,
  onClose,
  onAssigned,
  onRosterChanged,
  onNotesChanged,
}: SearchableAssignModalProps) {
  const supabase = useMemo(() => createClient(), [])
  const didMutateRef = useRef(false)

  const [activeTab, setActiveTab] = useState<'ROSTER' | 'SUBS'>('ROSTER')
  const [searchQuery, setSearchQuery] = useState('')
  const [stateOnly, setStateOnly] = useState(false)
  const [approvedOnly, setApprovedOnly] = useState(false)
  const [showAllWorkers, setShowAllWorkers] = useState(false)

  const [crews, setCrews] = useState<InHouseCrew[]>([])
  const [workers, setWorkers] = useState<InHouseWorker[]>([])
  const [crewMembers, setCrewMembers] = useState<InHouseCrewMember[]>([])
  const [existingRows, setExistingRows] = useState<ExistingDayMember[]>([])
  const [initialWorkers, setInitialWorkers] = useState<Record<string, StagedWorkerSelection>>({})
  const [draftWorkers, setDraftWorkers] = useState<Record<string, StagedWorkerSelection>>({})
  const [draftOrgId, setDraftOrgId] = useState<string | null>(currentAssignedOrgId)

  // Option 3: Collapsible inline accordion state (all crews start collapsed)
  const [expandedCrewIds, setExpandedCrewIds] = useState<string[]>([])
  const [addingMemberCrewId, setAddingMemberCrewId] = useState<string | null>(null)
  const [addMemberSearch, setAddMemberSearch] = useState('')

  const [loadingRoster, setLoadingRoster] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null)

  // Crew management state (Create / Restore / Rename / Smart Delete / Members & Roles)
  const [showAddCrew, setShowAddCrew] = useState(false)
  const [newCrewName, setNewCrewName] = useState('')
  const [newCrewMemberIds, setNewCrewMemberIds] = useState<string[]>([])
  const [newCrewForemanId, setNewCrewForemanId] = useState<string>('')
  const [archivedCandidate, setArchivedCandidate] = useState<InHouseCrew | null>(null)
  const [creatingCrew, setCreatingCrew] = useState(false)

  const [renamingCrewId, setRenamingCrewId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [savingRename, setSavingRename] = useState(false)

  const [confirmDeleteCrewId, setConfirmDeleteCrewId] = useState<string | null>(null)
  const [deletingCrewId, setDeletingCrewId] = useState<string | null>(null)
  const [busyMemberKey, setBusyMemberKey] = useState<string | null>(null)

  // Quick Add Worker state (no account required)
  const [showQuickAddWorker, setShowQuickAddWorker] = useState(false)
  const [qaFirstName, setQaFirstName] = useState('')
  const [qaLastName, setQaLastName] = useState('')
  const [qaRoleTitle, setQaRoleTitle] = useState('')
  const [savingQuickWorker, setSavingQuickWorker] = useState(false)

  const toggleCrewExpanded = (crewId: string) => {
    setExpandedCrewIds((prev) =>
      prev.includes(crewId) ? prev.filter((id) => id !== crewId) : [...prev, crewId]
    )
  }

  const loadRosterData = useCallback(
    async (preserveDraft = false) => {
      if (!preserveDraft) setLoadingRoster(true)
      setErrorMsg(null)
      try {
        const [wRes, cRes, cmRes, dRes] = await Promise.all([
          supabase
            .from('in_house_workers')
            .select('*')
            .eq('is_active', true)
            .order('full_name', { ascending: true }),
          supabase
            .from('in_house_crews')
            .select('*')
            .eq('is_active', true)
            .order('name', { ascending: true }),
          supabase.from('in_house_crew_members').select('*'),
          supabase
            .from('job_crew_days')
            .select('id, work_date, source_crew_id')
            .eq('job_id', jobId)
            .order('work_date', { ascending: true }),
        ])

        if (wRes.error) throw new Error(wRes.error.message)
        if (cRes.error) throw new Error(cRes.error.message)
        if (cmRes.error) throw new Error(cmRes.error.message)

        setWorkers((wRes.data || []) as InHouseWorker[])
        setCrews((cRes.data || []) as InHouseCrew[])
        setCrewMembers((cmRes.data || []) as InHouseCrewMember[])

        const days = (dRes.data || []) as Array<{
          id: string
          work_date: string
          source_crew_id: string | null
        }>
        const dIds = days.map((d) => d.id)

        const activeRows: ExistingDayMember[] = []
        const existingMap: Record<string, StagedWorkerSelection> = {}

        if (dIds.length > 0) {
          const dayOrder = new Map<string, number>()
          const dayDateMap = new Map<string, string>()
          const dayCrewMap = new Map<string, string | null>()
          days.forEach((d, idx) => {
            dayOrder.set(d.id, idx)
            dayDateMap.set(d.id, d.work_date)
            dayCrewMap.set(d.id, d.source_crew_id || null)
          })

          const { data: memData, error: memErr } = await supabase
            .from('job_crew_day_members')
            .select('id, job_crew_day_id, worker_id, source_crew_id, crew_role, is_foreman')
            .in('job_crew_day_id', dIds)
            .is('released_at', null)

          if (memErr) throw new Error(memErr.message)

          const sorted = [...(memData || [])].sort(
            (a, b) =>
              (dayOrder.get(a.job_crew_day_id) ?? 0) - (dayOrder.get(b.job_crew_day_id) ?? 0)
          )

          for (const row of sorted) {
            const entry: ExistingDayMember = {
              id: row.id as string,
              job_crew_day_id: row.job_crew_day_id as string,
              work_date: dayDateMap.get(row.job_crew_day_id) || '',
              worker_id: row.worker_id as string,
              source_crew_id:
                (row.source_crew_id as string | null) ??
                dayCrewMap.get(row.job_crew_day_id) ??
                null,
              crew_role: (row.crew_role as string | null) ?? null,
              is_foreman: Boolean(row.is_foreman),
            }
            activeRows.push(entry)
            existingMap[entry.worker_id] = {
              workerId: entry.worker_id,
              sourceCrewId: entry.source_crew_id,
              crewRole: entry.crew_role,
              isForeman: entry.is_foreman,
            }
          }
        }

        setExistingRows(activeRows)
        setInitialWorkers(existingMap)
        if (!preserveDraft) {
          setDraftWorkers(existingMap)
          setDraftOrgId(currentAssignedOrgId)
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Could not load In-House Roster: ${err.message}`
            : 'Could not load In-House Roster.'
        )
      } finally {
        setLoadingRoster(false)
      }
    },
    [jobId, currentAssignedOrgId, supabase]
  )

  useEffect(() => {
    void loadRosterData(false)
  }, [loadRosterData])

  const syncAndClose = async () => {
    if (saving) return
    if (didMutateRef.current) {
      await Promise.all([onRosterChanged?.(), onNotesChanged?.()])
    }
    onClose()
  }

  const workerById = useMemo(() => {
    const map = new Map<string, InHouseWorker>()
    for (const w of workers) map.set(w.id, w)
    return map
  }, [workers])

  const crewById = useMemo(() => {
    const map = new Map<string, InHouseCrew>()
    for (const c of crews) map.set(c.id, c)
    return map
  }, [crews])

  const membersByCrewId = useMemo(() => {
    const map = new Map<string, InHouseCrewMember[]>()
    for (const cm of crewMembers) {
      if (!workerById.has(cm.worker_id)) continue
      const list = map.get(cm.crew_id) || []
      list.push(cm)
      map.set(cm.crew_id, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if (Number(b.is_foreman) !== Number(a.is_foreman)) {
          return Number(b.is_foreman) - Number(a.is_foreman)
        }
        const an = workerById.get(a.worker_id)?.full_name || ''
        const bn = workerById.get(b.worker_id)?.full_name || ''
        return an.localeCompare(bn)
      })
    }
    return map
  }, [crewMembers, workerById])

  const workerIdsInAnyCrew = useMemo(() => {
    const set = new Set<string>()
    for (const cm of crewMembers) {
      if (crewById.has(cm.crew_id) && workerById.has(cm.worker_id)) {
        set.add(cm.worker_id)
      }
    }
    return set
  }, [crewMembers, crewById, workerById])

  const subOrgs = useMemo(
    () => orgs.filter((o) => o.company_type !== 'In_House'),
    [orgs]
  )

  const q = searchQuery.trim().toLowerCase()

  const filteredCrews = useMemo(() => {
    return crews.filter((crew) => {
      if (!q) return true
      if (crew.name.toLowerCase().includes(q)) return true
      if ((crew.description || '').toLowerCase().includes(q)) return true
      const members = membersByCrewId.get(crew.id) || []
      return members.some((m) =>
        (workerById.get(m.worker_id)?.full_name || '').toLowerCase().includes(q)
      )
    })
  }, [crews, q, membersByCrewId, workerById])

  const floaterCount = useMemo(
    () => workers.filter((w) => !workerIdsInAnyCrew.has(w.id)).length,
    [workers, workerIdsInAnyCrew]
  )

  const filteredWorkers = useMemo(() => {
    return workers.filter((w) => {
      const isFloater = !workerIdsInAnyCrew.has(w.id)
      const isSelectedAsFloater = Boolean(draftWorkers[w.id] && !draftWorkers[w.id].sourceCrewId)
      if (!q && !showAllWorkers && !isFloater && !isSelectedAsFloater) return false
      if (!q) return true
      return (
        w.full_name.toLowerCase().includes(q) ||
        (w.role_title || '').toLowerCase().includes(q) ||
        (w.city || '').toLowerCase().includes(q) ||
        (w.state || '').toLowerCase().includes(q)
      )
    })
  }, [workers, workerIdsInAnyCrew, draftWorkers, showAllWorkers, q])

  const filteredSubs = useMemo(() => {
    return subOrgs.filter((org) => {
      if (approvedOnly && !org.is_compliant) return false
      if (stateOnly && jobState) {
        const matchesState =
          org.base_state === jobState ||
          org.operating_states?.includes('ALL') ||
          org.operating_states?.includes(jobState)
        if (!matchesState) return false
      }
      if (!q) return true
      const allEquip = [...(org.equipment_owned || []), ...(org.equipment_leased || [])]
      return (
        org.name?.toLowerCase().includes(q) ||
        org.base_city?.toLowerCase().includes(q) ||
        org.base_state?.toLowerCase().includes(q) ||
        org.specialties?.some((s) => s.toLowerCase().includes(q)) ||
        allEquip.some((e) => e.toLowerCase().includes(q))
      )
    })
  }, [subOrgs, approvedOnly, stateOnly, jobState, q])

  // Pinned top "ASSIGNED:" removable chips
  const assignedChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = []
    const crewBuckets = new Map<string, string[]>()
    const floaterIds: string[] = []

    for (const sel of Object.values(draftWorkers)) {
      if (sel.sourceCrewId && crewById.has(sel.sourceCrewId)) {
        const list = crewBuckets.get(sel.sourceCrewId) || []
        list.push(sel.workerId)
        crewBuckets.set(sel.sourceCrewId, list)
      } else {
        floaterIds.push(sel.workerId)
      }
    }

    for (const [crewId, wIds] of crewBuckets.entries()) {
      const crewName = crewById.get(crewId)?.name || 'Crew'
      chips.push({
        key: `crew:${crewId}`,
        label: `${crewName} (${wIds.length})`,
        onRemove: () => {
          setDraftWorkers((prev) => {
            const next = { ...prev }
            for (const wid of wIds) {
              if (next[wid]?.sourceCrewId === crewId) delete next[wid]
            }
            return next
          })
        },
      })
    }

    for (const wid of floaterIds) {
      const wName = workerById.get(wid)?.full_name || 'Worker'
      chips.push({
        key: `worker:${wid}`,
        label: wName,
        onRemove: () => {
          setDraftWorkers((prev) => {
            const next = { ...prev }
            delete next[wid]
            return next
          })
        },
      })
    }

    if (draftOrgId) {
      const orgName = orgs.find((o) => o.id === draftOrgId)?.name || 'Subcontractor'
      chips.push({
        key: `org:${draftOrgId}`,
        label: `Sub: ${orgName}`,
        onRemove: () => setDraftOrgId(null),
      })
    }

    return chips
  }, [draftWorkers, crewById, workerById, draftOrgId, orgs])

  const toggleCrewSelection = (crew: InHouseCrew) => {
    const members = membersByCrewId.get(crew.id) || []
    if (members.length === 0) {
      setExpandedCrewIds((prev) => (prev.includes(crew.id) ? prev : [...prev, crew.id]))
      setAddingMemberCrewId(crew.id)
      setErrorMsg(`"${crew.name}" has no workers yet — add a member below first.`)
      return
    }
    setErrorMsg(null)
    setDraftWorkers((prev) => {
      const next = { ...prev }
      const allChecked = members.every((m) => Boolean(next[m.worker_id]))
      if (allChecked) {
        for (const m of members) {
          if (next[m.worker_id]?.sourceCrewId === crew.id || !next[m.worker_id]?.sourceCrewId) {
            delete next[m.worker_id]
          }
        }
      } else {
        for (const m of members) {
          if (!next[m.worker_id]) {
            next[m.worker_id] = {
              workerId: m.worker_id,
              sourceCrewId: crew.id,
              crewRole:
                m.crew_role ||
                workerById.get(m.worker_id)?.role_title ||
                (m.is_foreman ? 'Foreman' : 'Crew Hand'),
              isForeman: Boolean(m.is_foreman),
            }
          }
        }
      }
      return next
    })
  }

  const toggleCrewMemberSelection = (crew: InHouseCrew, cm: InHouseCrewMember) => {
    setErrorMsg(null)
    const worker = workerById.get(cm.worker_id)
    setDraftWorkers((prev) => {
      const next = { ...prev }
      if (next[cm.worker_id]) {
        delete next[cm.worker_id]
      } else {
        next[cm.worker_id] = {
          workerId: cm.worker_id,
          sourceCrewId: crew.id,
          crewRole: cm.crew_role || worker?.role_title || (cm.is_foreman ? 'Foreman' : 'Crew Hand'),
          isForeman: Boolean(cm.is_foreman),
        }
      }
      return next
    })
  }

  const toggleWorkerSelection = (worker: InHouseWorker) => {
    setErrorMsg(null)
    setDraftWorkers((prev) => {
      const next = { ...prev }
      if (next[worker.id]) {
        delete next[worker.id]
      } else {
        const homeCrews = crewMembers.filter(
          (cm) => cm.worker_id === worker.id && crewById.has(cm.crew_id)
        )
        const primary = homeCrews.length === 1 ? homeCrews[0] : null
        next[worker.id] = {
          workerId: worker.id,
          sourceCrewId: primary?.crew_id || null,
          crewRole: primary?.crew_role || worker.role_title || 'Crew Hand',
          isForeman: Boolean(primary?.is_foreman),
        }
      }
      return next
    })
  }

  const handleCreateCrew = async () => {
    setCreatingCrew(true)
    setErrorMsg(null)
    setNoticeMsg(null)
    setArchivedCandidate(null)

    const res = await createCrew(supabase, newCrewName)
    if (!res.ok) {
      setCreatingCrew(false)
      setErrorMsg(res.error)
      if (res.archivedCrew) setArchivedCandidate(res.archivedCrew)
      return
    }

    const created = res.data
    if (newCrewMemberIds.length > 0) {
      await Promise.all(
        newCrewMemberIds.map((wId) =>
          addWorkerToCrew(supabase, created.id, wId, {
            isForeman: wId === newCrewForemanId,
            crewRole: wId === newCrewForemanId ? 'Foreman' : 'Crew Hand',
          })
        )
      )
    }

    didMutateRef.current = true
    setCreatingCrew(false)
    setNewCrewName('')
    setNewCrewMemberIds([])
    setNewCrewForemanId('')
    setShowAddCrew(false)
    setExpandedCrewIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]))
    setNoticeMsg(`Created "${created.name}".`)
    await loadRosterData(true)
  }

  const handleRestoreArchivedCrew = async (crew: InHouseCrew) => {
    setCreatingCrew(true)
    setErrorMsg(null)
    const res = await restoreCrew(supabase, crew.id)
    setCreatingCrew(false)
    if (!res.ok) {
      setErrorMsg(res.error)
      return
    }
    didMutateRef.current = true
    setArchivedCandidate(null)
    setNewCrewName('')
    setShowAddCrew(false)
    setNoticeMsg(`Restored "${res.data.name}" with its existing roster.`)
    await loadRosterData(true)
  }

  const handleRenameCrew = async (crew: InHouseCrew) => {
    setSavingRename(true)
    setErrorMsg(null)
    const res = await renameCrew(supabase, crew.id, crew.name, renameDraft)
    setSavingRename(false)
    if (!res.ok) {
      setErrorMsg(res.error)
      return
    }
    didMutateRef.current = true
    setRenamingCrewId(null)
    setRenameDraft('')
    setNoticeMsg(`Renamed "${crew.name}" → "${res.data.name}".`)
    await loadRosterData(true)
  }

  const handleConfirmDeleteCrew = async (crew: InHouseCrew) => {
    setDeletingCrewId(crew.id)
    setErrorMsg(null)
    const res = await smartDeleteCrew(supabase, crew.id, crew.name)
    setDeletingCrewId(null)
    if (!res.ok) {
      setErrorMsg(res.error)
      return
    }
    didMutateRef.current = true
    setConfirmDeleteCrewId(null)
    setExpandedCrewIds((prev) => prev.filter((id) => id !== crew.id))
    if (addingMemberCrewId === crew.id) setAddingMemberCrewId(null)

    // Clear dangling sourceCrewId on staged selections if an unused crew was hard-deleted
    if (res.mode === 'deleted') {
      setDraftWorkers((prev) => {
        const next = { ...prev }
        for (const [wid, sel] of Object.entries(next)) {
          if (sel.sourceCrewId === crew.id) {
            next[wid] = { ...sel, sourceCrewId: null }
          }
        }
        return next
      })
    }

    setNoticeMsg(res.message)
    triggerSuccessPopup(res.message, res.mode === 'archived' ? 'Crew Archived' : 'Crew Deleted')
    await loadRosterData(true)
  }

  const handleAddMemberToCrew = async (crewId: string, workerId: string) => {
    setBusyMemberKey(`add:${crewId}:${workerId}`)
    setErrorMsg(null)
    const res = await addWorkerToCrew(supabase, crewId, workerId, {
      isForeman: false,
      crewRole: 'Crew Hand',
    })
    setBusyMemberKey(null)
    if (!res.ok) {
      setErrorMsg(res.error)
      return
    }
    didMutateRef.current = true
    setNoticeMsg('Added worker to crew template.')
    await loadRosterData(true)
  }

  const handleToggleMemberRole = async (crewId: string, cm: InHouseCrewMember) => {
    setBusyMemberKey(`role:${crewId}:${cm.worker_id}`)
    setErrorMsg(null)
    const nextForeman = !cm.is_foreman
    const res = await setCrewMemberRole(
      supabase,
      crewId,
      cm.worker_id,
      nextForeman,
      nextForeman ? 'Foreman' : 'Crew Hand'
    )
    setBusyMemberKey(null)
    if (!res.ok) {
      setErrorMsg(res.error)
      return
    }
    didMutateRef.current = true
    setNoticeMsg(`Role updated to ${nextForeman ? 'Foreman' : 'Crew Hand'}.`)
    await loadRosterData(true)
  }

  const handleRemoveMemberFromCrew = async (crewId: string, workerId: string) => {
    setBusyMemberKey(`del:${crewId}:${workerId}`)
    setErrorMsg(null)
    const res = await removeWorkerFromCrew(supabase, crewId, workerId)
    setBusyMemberKey(null)
    if (!res.ok) {
      setErrorMsg(res.error)
      return
    }
    didMutateRef.current = true
    setNoticeMsg('Removed worker from crew template (past jobs untouched).')
    await loadRosterData(true)
  }

  const handleQuickAddWorker = async () => {
    setSavingQuickWorker(true)
    setErrorMsg(null)
    const res = await quickAddWorker(supabase, {
      firstName: qaFirstName,
      lastName: qaLastName,
      roleTitle: qaRoleTitle,
    })
    setSavingQuickWorker(false)
    if (!res.ok) {
      setErrorMsg(res.error)
      return
    }
    const created = res.data
    didMutateRef.current = true
    setWorkers((prev) =>
      [...prev, created].sort((a, b) => a.full_name.localeCompare(b.full_name))
    )
    setDraftWorkers((prev) => ({
      ...prev,
      [created.id]: {
        workerId: created.id,
        sourceCrewId: null,
        crewRole: created.role_title || 'Crew Hand',
        isForeman: false,
      },
    }))
    setQaFirstName('')
    setQaLastName('')
    setQaRoleTitle('')
    setShowQuickAddWorker(false)
    setNoticeMsg(`Added "${created.full_name}" (selected for this job — tap Save Assignment).`)
  }

  const ensureTodayCrewDay = async (primaryCrewId: string | null): Promise<string> => {
    const today = getLocalDateString()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { data: existingDay, error: checkErr } = await supabase
      .from('job_crew_days')
      .select('id')
      .eq('job_id', jobId)
      .eq('work_date', today)
      .maybeSingle()

    if (checkErr) throw new Error(checkErr.message)
    if (existingDay?.id) return existingDay.id as string

    const { data: inserted, error: insErr } = await supabase
      .from('job_crew_days')
      .upsert(
        {
          job_id: jobId,
          work_date: today,
          source_crew_id: primaryCrewId,
          day_status: 'Scheduled',
          created_by: user?.id || null,
        },
        { onConflict: 'job_id,work_date' }
      )
      .select('id')
      .single()

    if (insErr || !inserted?.id) {
      throw new Error(insErr?.message || 'Could not create today’s roster record.')
    }
    return inserted.id as string
  }

  const handleSaveAssignment = async () => {
    setSaving(true)
    setErrorMsg(null)
    try {
      const today = getLocalDateString()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      const oldIds = Object.keys(initialWorkers)
      const newIds = Object.keys(draftWorkers)
      const addedIds = newIds.filter((id) => !initialWorkers[id])
      const removedIds = oldIds.filter((id) => !draftWorkers[id])
      const orgChanged = draftOrgId !== currentAssignedOrgId

      // 1) Remove unchecked workers safely (preserve past days & pay-snapshot/hours-locked rows via released_at)
      let preservedCount = 0
      if (removedIds.length > 0) {
        const rowsToRemove = existingRows.filter((r) => removedIds.includes(r.worker_id))
        if (rowsToRemove.length > 0) {
          const { data: lockedData, error: lockErr } = await supabase.rpc(
            'get_locked_crew_member_ids',
            { p_job_id: jobId }
          )
          if (lockErr) throw new Error(lockErr.message)
          const lockedIds = new Set(
            ((lockedData || []) as Array<{ member_id: string }>).map((r) => r.member_id)
          )

          const toSoftReleaseIds: string[] = []
          const toDeleteIds: string[] = []
          for (const r of rowsToRemove) {
            if (lockedIds.has(r.id) || (r.work_date && r.work_date < today)) {
              toSoftReleaseIds.push(r.id)
            } else {
              toDeleteIds.push(r.id)
            }
          }

          if (toSoftReleaseIds.length > 0) {
            const { error: relErr } = await supabase
              .from('job_crew_day_members')
              .update({
                released_at: new Date().toISOString(),
                updated_by: user?.id || null,
              })
              .in('id', toSoftReleaseIds)
            if (relErr) throw new Error(relErr.message)
            preservedCount = toSoftReleaseIds.length
          }

          if (toDeleteIds.length > 0) {
            const { error: delErr } = await supabase
              .from('job_crew_day_members')
              .delete()
              .in('id', toDeleteIds)
            if (delErr) throw new Error(delErr.message)
          }
        }
      }

      // 2) Add newly checked workers into today's roster day (clears released_at if re-added)
      if (addedIds.length > 0) {
        const crewIdCounts = new Map<string, number>()
        for (const id of addedIds) {
          const cid = draftWorkers[id].sourceCrewId
          if (cid) crewIdCounts.set(cid, (crewIdCounts.get(cid) || 0) + 1)
        }
        const primaryCrewId =
          crewIdCounts.size === 1 ? Array.from(crewIdCounts.keys())[0] : null
        const dayId = await ensureTodayCrewDay(primaryCrewId)

        const rows = addedIds.map((id) => {
          const sel = draftWorkers[id]
          return {
            job_crew_day_id: dayId,
            worker_id: id,
            source_crew_id: sel.sourceCrewId,
            crew_role: sel.crewRole || workerById.get(id)?.role_title || 'Crew Hand',
            is_foreman: sel.isForeman,
            is_acting_foreman: false,
            attendance_status: 'Assigned',
            released_at: null,
            updated_by: user?.id || null,
          }
        })

        const { error: upErr } = await supabase
          .from('job_crew_day_members')
          .upsert(rows, { onConflict: 'job_crew_day_id,worker_id' })
        if (upErr) throw new Error(upErr.message)
      }

      // 3) Sync job status (keep Completed untouched; auto-switch Open <-> In_Progress)
      const totalAssignedAfter = newIds.length + (draftOrgId ? 1 : 0)
      const normalizedPrevStatus =
        currentStatus === 'Assigned' ? 'In_Progress' : currentStatus || 'Open'
      let nextStatus = normalizedPrevStatus
      if (normalizedPrevStatus !== 'Completed' && normalizedPrevStatus !== 'Finished') {
        nextStatus = totalAssignedAfter > 0 ? 'In_Progress' : 'Open'
      }

      const statusChanged = (currentStatus || 'Open') !== nextStatus
      if (orgChanged || statusChanged) {
        const { error: jobErr } = await supabase
          .from('jobs')
          .update({
            assigned_org_id: draftOrgId,
            status: nextStatus,
          })
          .eq('id', jobId)
        if (jobErr) throw new Error(jobErr.message)
      }

      // 4) Auto-log changes to job_note_entries
      const logParts: string[] = []
      if (
        statusChanged &&
        formatStatusReadable(currentStatus) !== formatStatusReadable(nextStatus)
      ) {
        logParts.push(
          `Status changed ${formatStatusReadable(currentStatus)} → ${formatStatusReadable(
            nextStatus
          )}`
        )
      }

      if (addedIds.length > 0) {
        const groupedAdded = new Map<string, string[]>()
        for (const id of addedIds) {
          const cid = draftWorkers[id].sourceCrewId
          const gName = cid ? crewById.get(cid)?.name || 'In-House Crew' : 'Additional Workers'
          const list = groupedAdded.get(gName) || []
          list.push(workerById.get(id)?.full_name || 'Worker')
          groupedAdded.set(gName, list)
        }
        const desc = Array.from(groupedAdded.entries())
          .map(([g, names]) => `${g} (${names.join(', ')})`)
          .join('; ')
        logParts.push(`Added: ${desc}`)
      }

      if (removedIds.length > 0) {
        const names = removedIds.map((id) => workerById.get(id)?.full_name || 'Worker')
        logParts.push(
          `Removed: ${names.join(', ')}${preservedCount > 0 ? ' (past/logged day preserved)' : ''}`
        )
      }

      if (orgChanged) {
        const oldOrg = currentAssignedOrgId
          ? orgs.find((o) => o.id === currentAssignedOrgId)?.name || 'Previous company'
          : null
        const newOrg = draftOrgId
          ? orgs.find((o) => o.id === draftOrgId)?.name || 'Subcontractor'
          : null
        if (newOrg && oldOrg) logParts.push(`Subcontractor changed: ${oldOrg} → ${newOrg}`)
        else if (newOrg) logParts.push(`Assigned Subcontractor: ${newOrg}`)
        else if (oldOrg) logParts.push(`Unassigned Subcontractor: ${oldOrg}`)
      }

      if (logParts.length > 0) {
        await appendAutoLogForJob(supabase, jobId, logParts.join(' • '))
      }

      const summary =
        totalAssignedAfter === 0
          ? null
          : `${newIds.length} roster worker(s)${
              draftOrgId
                ? ` + ${orgs.find((o) => o.id === draftOrgId)?.name || 'Subcontractor'}`
                : ''
            }`

      didMutateRef.current = false
      await Promise.all([onRosterChanged?.(), onNotesChanged?.()])
      await onAssigned(summary)
      onClose()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save assignment.'
      setErrorMsg(msg)
      triggerErrorPopup(msg, 'Assignment Failed')
    } finally {
      setSaving(false)
    }
  }

  const selectedWorkerCount = Object.keys(draftWorkers).length
  const selectedCrewIds = new Set<string>()
  for (const sel of Object.values(draftWorkers)) {
    if (sel.sourceCrewId) selectedCrewIds.add(sel.sourceCrewId)
  }

  const hasChanges = useMemo(() => {
    if (draftOrgId !== currentAssignedOrgId) return true
    const initKeys = Object.keys(initialWorkers).sort()
    const draftKeys = Object.keys(draftWorkers).sort()
    if (initKeys.length !== draftKeys.length) return true
    return initKeys.some((k, idx) => k !== draftKeys[idx])
  }, [draftOrgId, currentAssignedOrgId, initialWorkers, draftWorkers])

  const formattedNum = formatJobNum(jobNumber)
  const cleanTitle = (jobTitle || '').trim()
  const showTitle =
    cleanTitle &&
    cleanTitle.replace(/^Job\s*#*/i, '').trim().toLowerCase() !==
      (jobNumber || '').replace(/^#+/, '').trim().toLowerCase()
  const headingText = formattedNum ? `Assign: Job ${formattedNum}` : `Assign: ${cleanTitle || 'Job'}`
  const statusBadge = getStatusBadgeMeta(currentStatus)
  const selectedSubOrg = draftOrgId ? orgs.find((o) => o.id === draftOrgId) : null

  return (
    <div className={modalStyles.backdrop} onClick={() => void syncAndClose()}>
      <div className={modalStyles.shell} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={modalStyles.header}>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] tracking-tight truncate">
                {headingText}
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
            </div>
            {formattedNum && showTitle && (
              <p className="text-xs font-medium text-slate-500 truncate">{cleanTitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void syncAndClose()}
            className="w-fit min-h-[38px] px-3 rounded-xl bg-white border border-[#FCA5A5] hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1 shrink-0 transition"
          >
            <span>Close</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Pinned Assigned Chips Strip */}
        <div className={modalStyles.chipStrip}>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0">
            Assigned:
          </span>
          {assignedChips.length === 0 ? (
            <span className="text-xs font-medium text-slate-400">None selected yet</span>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-1">
              {assignedChips.map((chip) => (
                <span key={chip.key} className={modalStyles.chip}>
                  <span>{chip.label}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${chip.label}`}
                    onClick={chip.onRemove}
                    className="text-slate-400 hover:text-red-600 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Search + Two Focused Tabs */}
        <div className={modalStyles.controlsWell}>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'ROSTER'
                    ? 'Search crew, worker, or role...'
                    : 'Search subcontractor, city, or equipment...'
                }
                className={modalStyles.searchInput}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('ROSTER')}
                className={`${modalStyles.tabBtnBase} ${
                  activeTab === 'ROSTER' ? modalStyles.tabBtnActive : modalStyles.tabBtnInactive
                }`}
              >
                In-House Roster
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('SUBS')}
                className={`${modalStyles.tabBtnBase} ${
                  activeTab === 'SUBS' ? modalStyles.tabBtnActive : modalStyles.tabBtnInactive
                }`}
              >
                Subcontractors ({subOrgs.length})
              </button>
            </div>
          </div>

          {activeTab === 'SUBS' && (
            <div className="flex flex-wrap items-center gap-4 pt-0.5">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={approvedOnly}
                  onChange={(e) => setApprovedOnly(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#1560BD]"
                />
                <span>Approved subs only</span>
              </label>
              {jobState && (
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stateOnly}
                    onChange={(e) => setStateOnly(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#1560BD]"
                  />
                  <span>Operating in {jobState}</span>
                </label>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </span>
              {archivedCandidate && (
                <button
                  type="button"
                  disabled={creatingCrew}
                  onClick={() => void handleRestoreArchivedCrew(archivedCandidate)}
                  className={modalStyles.outlineBlueBtn}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restore &ldquo;{archivedCandidate.name}&rdquo;</span>
                </button>
              )}
            </div>
          )}

          {noticeMsg && (
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-[#1560BD] flex items-center justify-between gap-2">
              <span>{noticeMsg}</span>
              <button
                type="button"
                onClick={() => setNoticeMsg(null)}
                className="text-[11px] font-bold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1 bg-white">
          {loadingRoster ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#1560BD]" />
              Loading In-House Roster...
            </div>
          ) : activeTab === 'ROSTER' ? (
            <>
              {/* CREWS — Option 3 Collapsible Inline Accordion Cards */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className={modalStyles.sectionLabel}>
                    <Users className="w-3.5 h-3.5 text-[#1560BD]" />
                    <span>Crews ({filteredCrews.length})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddCrew((v) => !v)
                      setArchivedCandidate(null)
                      setErrorMsg(null)
                      if (!newCrewName) setNewCrewName(`Crew ${crews.length + 1}`)
                    }}
                    className={modalStyles.outlineBtn}
                  >
                    <Plus className="w-3.5 h-3.5 text-[#1560BD]" />
                    <span>New Crew</span>
                  </button>
                </div>

                {showAddCrew && (
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#FCA5A5] space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newCrewName}
                        onChange={(e) => {
                          setNewCrewName(e.target.value)
                          setArchivedCandidate(null)
                        }}
                        placeholder="Crew name (e.g. Crew 1 or Mac's Crew)"
                        className="flex-1 min-h-[42px] px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1560BD]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={creatingCrew || !newCrewName.trim()}
                          onClick={() => void handleCreateCrew()}
                          className={modalStyles.primaryBtn}
                        >
                          {creatingCrew ? 'Creating...' : 'Create Crew'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddCrew(false)
                            setNewCrewName('')
                            setNewCrewMemberIds([])
                            setNewCrewForemanId('')
                            setArchivedCandidate(null)
                          }}
                          className={modalStyles.outlineBtn}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>

                    {workers.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Optional — pick initial members &amp; foreman:
                        </p>
                        <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                          {workers.map((w) => {
                            const picked = newCrewMemberIds.includes(w.id)
                            return (
                              <div
                                key={w.id}
                                className={`px-2.5 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                                  picked
                                    ? 'bg-indigo-50/70 border-[#4F46E5]/50'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={picked}
                                    onChange={() => {
                                      setNewCrewMemberIds((prev) => {
                                        if (prev.includes(w.id)) {
                                          if (newCrewForemanId === w.id) setNewCrewForemanId('')
                                          return prev.filter((id) => id !== w.id)
                                        }
                                        return [...prev, w.id]
                                      })
                                    }}
                                    className="w-4 h-4 rounded accent-[#1560BD]"
                                  />
                                  <span className="truncate font-semibold text-slate-800">
                                    {w.full_name}
                                  </span>
                                </label>
                                {picked && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNewCrewForemanId(newCrewForemanId === w.id ? '' : w.id)
                                    }
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                                      newCrewForemanId === w.id
                                        ? 'bg-[#1560BD] text-white border-[#1560BD]'
                                        : 'bg-white text-slate-600 border-slate-300'
                                    }`}
                                  >
                                    {newCrewForemanId === w.id ? 'Foreman' : 'Crew Hand'}
                                  </button>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {filteredCrews.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-[#F8FAFC] border border-slate-200 rounded-xl p-4 text-center">
                    No matching crews yet. Tap <strong>+ New Crew</strong> above to create one.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {filteredCrews.map((crew) => {
                      const members = membersByCrewId.get(crew.id) || []
                      const selectedInCrew = members.filter((m) =>
                        Boolean(draftWorkers[m.worker_id])
                      ).length
                      const allChecked = members.length > 0 && selectedInCrew === members.length
                      const partiallyChecked = selectedInCrew > 0 && selectedInCrew < members.length
                      const foremen = members
                        .filter((m) => m.is_foreman)
                        .map((m) => workerById.get(m.worker_id)?.full_name)
                        .filter(Boolean)

                      const isExpanded = expandedCrewIds.includes(crew.id)
                      const isRenaming = renamingCrewId === crew.id
                      const isConfirmDelete = confirmDeleteCrewId === crew.id
                      const isAddingMember = addingMemberCrewId === crew.id
                      const memberIdSet = new Set(members.map((m) => m.worker_id))
                      const addSearchLower = addMemberSearch.trim().toLowerCase()
                      const availableWorkers = workers.filter(
                        (w) =>
                          !memberIdSet.has(w.id) &&
                          (!addSearchLower ||
                            w.full_name.toLowerCase().includes(addSearchLower) ||
                            (w.role_title || '').toLowerCase().includes(addSearchLower))
                      )
                      const isHighlighted = allChecked || partiallyChecked

                      const countLabel = `${members.length} ${
                        members.length === 1 ? 'worker' : 'workers'
                      }`
                      const collapsedMeta =
                        members.length === 0
                          ? 'No workers yet • Tap to add'
                          : [
                              partiallyChecked ? `${selectedInCrew}/${countLabel} selected` : countLabel,
                              foremen.length > 0 ? `Foreman: ${foremen.join(', ')}` : null,
                            ]
                              .filter(Boolean)
                              .join(' • ')

                      return (
                        <div
                          key={crew.id}
                          className={
                            isHighlighted ? modalStyles.crewCardSelected : modalStyles.crewCardIdle
                          }
                        >
                          {/* Accordion Header Row */}
                          <div
                            className={`min-h-[56px] px-3.5 py-2.5 flex items-center gap-3 transition ${
                              isHighlighted
                                ? modalStyles.crewHeaderSelected
                                : modalStyles.crewHeaderIdle
                            }`}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select ${crew.name} for this job`}
                              checked={allChecked}
                              ref={(el) => {
                                if (el) el.indeterminate = partiallyChecked
                              }}
                              onChange={() => toggleCrewSelection(crew)}
                              className="w-5 h-5 rounded accent-[#1560BD] shrink-0 cursor-pointer"
                            />

                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => toggleCrewExpanded(crew.id)}
                              className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 py-0.5"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-extrabold text-[#0F172A] truncate">
                                  {crew.name}
                                </p>
                                <p className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                                  {isExpanded ? countLabel : collapsedMeta}
                                </p>
                              </div>
                              <span
                                aria-hidden="true"
                                className="w-8 h-8 rounded-lg bg-white/90 border border-[#FCA5A5]/80 text-slate-600 flex items-center justify-center shrink-0"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                              </span>
                            </button>
                          </div>

                          {/* Expanded Inline Controls: Rename, Remove, Members w/ Role Toggle, + Add Member */}
                          {isExpanded && (
                            <div className="px-3.5 py-3 bg-white border-t border-slate-200 space-y-3">
                              {/* Rename / Remove action strip */}
                              {isRenaming ? (
                                <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200">
                                  <input
                                    type="text"
                                    value={renameDraft}
                                    onChange={(e) => setRenameDraft(e.target.value)}
                                    placeholder="e.g. Mac's Crew"
                                    className="flex-1 min-w-[160px] min-h-[38px] px-3 py-1.5 bg-white border border-[#1560BD] rounded-lg text-xs font-bold text-slate-900 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingRename || !renameDraft.trim()}
                                    onClick={() => void handleRenameCrew(crew)}
                                    className={modalStyles.primaryBtn}
                                  >
                                    {savingRename ? 'Saving...' : 'Save Name'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingCrewId(null)
                                      setRenameDraft('')
                                    }}
                                    className={modalStyles.outlineBtn}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingCrewId(crew.id)
                                      setRenameDraft(crew.name)
                                      setConfirmDeleteCrewId(null)
                                    }}
                                    className={modalStyles.outlineBtn}
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-slate-600" />
                                    <span>Rename</span>
                                  </button>

                                  {isConfirmDelete ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={deletingCrewId === crew.id}
                                        onClick={() => void handleConfirmDeleteCrew(crew)}
                                        className="w-fit min-h-[36px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition"
                                      >
                                        {deletingCrewId === crew.id ? 'Removing...' : 'Confirm Remove'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteCrewId(null)}
                                        className={modalStyles.outlineBtn}
                                      >
                                        Cancel
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteCrewId(crew.id)
                                        setRenamingCrewId(null)
                                      }}
                                      className={modalStyles.outlineDangerBtn}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Remove</span>
                                    </button>
                                  )}
                                </div>
                              )}

                              {isConfirmDelete && (
                                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] font-medium text-red-800">
                                  Removes &ldquo;{crew.name}&rdquo; from the picker. If it has ever been used on a job, it is archived so past job history and pay records stay intact.
                                </div>
                              )}

                              {/* Inline Member Rows: job checkbox + Foreman / Crew Hand toggle + quiet No login */}
                              {members.length === 0 ? (
                                <p className="text-xs text-slate-500 px-1">
                                  No workers in this crew yet.
                                </p>
                              ) : (
                                <div className="space-y-1.5">
                                  {members.map((cm) => {
                                    const w = workerById.get(cm.worker_id)
                                    const isChecked = Boolean(draftWorkers[cm.worker_id])
                                    const roleBusy =
                                      busyMemberKey === `role:${crew.id}:${cm.worker_id}`
                                    const delBusy =
                                      busyMemberKey === `del:${crew.id}:${cm.worker_id}`

                                    return (
                                      <div
                                        key={cm.id}
                                        className="min-h-[44px] px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200/80 flex flex-wrap items-center justify-between gap-2"
                                      >
                                        <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                                          <input
                                            type="checkbox"
                                            aria-label={`Assign ${w?.full_name || 'worker'}`}
                                            checked={isChecked}
                                            onChange={() => toggleCrewMemberSelection(crew, cm)}
                                            className="w-4.5 h-4.5 rounded accent-[#1560BD] shrink-0 cursor-pointer"
                                          />
                                          <span className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
                                            {w?.full_name || 'Worker'}
                                          </span>
                                          <button
                                            type="button"
                                            disabled={roleBusy}
                                            title="Tap to switch Foreman / Crew Hand for future jobs"
                                            onClick={() => void handleToggleMemberRole(crew.id, cm)}
                                            className={`min-h-[26px] px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition ${
                                              cm.is_foreman
                                                ? 'bg-[#1560BD] text-white border-[#1560BD] hover:bg-[#10468C]'
                                                : 'bg-white text-slate-600 border-slate-300 hover:border-[#1560BD] hover:text-[#1560BD]'
                                            }`}
                                          >
                                            {roleBusy
                                              ? 'Saving...'
                                              : cm.is_foreman
                                              ? 'Foreman'
                                              : 'Crew Hand'}
                                          </button>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {w && !w.profile_id && (
                                            <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-500 text-[10px] font-semibold">
                                              No login
                                            </span>
                                          )}
                                          <button
                                            type="button"
                                            disabled={delBusy}
                                            title={`Remove ${w?.full_name || 'worker'} from ${crew.name} template`}
                                            aria-label={`Remove ${w?.full_name || 'worker'} from ${crew.name}`}
                                            onClick={() =>
                                              void handleRemoveMemberFromCrew(crew.id, cm.worker_id)
                                            }
                                            className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:border-[#FCA5A5] hover:bg-red-50 text-slate-400 hover:text-red-700 flex items-center justify-center transition"
                                          >
                                            {delBusy ? (
                                              <Loader2 className="w-3 h-3 animate-spin" />
                                            ) : (
                                              <X className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              )}

                              {/* Inline + Add member to crew picklist (mobile-friendly, no native select popup) */}
                              {isAddingMember ? (
                                <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-slate-500">
                                      Add to {crew.name} (applies to future jobs; multi-crew OK):
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAddingMemberCrewId(null)
                                        setAddMemberSearch('')
                                      }}
                                      className="text-[11px] font-bold text-[#1560BD] shrink-0"
                                    >
                                      Done
                                    </button>
                                  </div>

                                  {workers.length > memberIdSet.size + 4 && (
                                    <input
                                      type="text"
                                      value={addMemberSearch}
                                      onChange={(e) => setAddMemberSearch(e.target.value)}
                                      placeholder="Filter workers..."
                                      className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#1560BD]"
                                    />
                                  )}

                                  {availableWorkers.length === 0 ? (
                                    <p className="text-xs text-slate-500 py-1">
                                      {memberIdSet.size === workers.length
                                        ? 'Every active worker is already in this crew.'
                                        : 'No workers match that filter.'}
                                    </p>
                                  ) : (
                                    <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
                                      {availableWorkers.map((w) => {
                                        const busy = busyMemberKey === `add:${crew.id}:${w.id}`
                                        return (
                                          <button
                                            key={w.id}
                                            type="button"
                                            disabled={busy}
                                            onClick={() => void handleAddMemberToCrew(crew.id, w.id)}
                                            className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1560BD] hover:bg-blue-50/40 flex items-center justify-between gap-2 text-left transition"
                                          >
                                            <span className="flex flex-wrap items-center gap-1.5 min-w-0">
                                              <span className="text-xs font-bold text-slate-800 truncate">
                                                {w.full_name}
                                              </span>
                                              {w.role_title && (
                                                <span className="text-[10px] font-medium text-slate-500">
                                                  • {w.role_title}
                                                </span>
                                              )}
                                              {!w.profile_id && (
                                                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-medium">
                                                  No login
                                                </span>
                                              )}
                                            </span>
                                            <span className="text-[11px] font-bold text-[#1560BD] shrink-0">
                                              {busy ? 'Adding...' : '+ Add'}
                                            </span>
                                          </button>
                                        )
                                      })}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAddingMemberCrewId(crew.id)
                                    setAddMemberSearch('')
                                  }}
                                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-dashed border-slate-300 hover:border-[#1560BD] hover:bg-blue-50/40 text-xs font-bold text-slate-700 hover:text-[#1560BD] inline-flex items-center justify-center gap-1.5 transition"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add member to crew</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>

              {/* FLOATERS / INDIVIDUAL WORKERS */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className={modalStyles.sectionLabel}>
                      <HardHat className="w-3.5 h-3.5 text-[#1560BD]" />
                      <span>
                        {q
                          ? `Matching Workers (${filteredWorkers.length})`
                          : showAllWorkers
                          ? `All Workers (${filteredWorkers.length})`
                          : `Floaters / Individual Workers (${floaterCount})`}
                      </span>
                    </h4>
                    {!q && workers.length > floaterCount && (
                      <button
                        type="button"
                        onClick={() => setShowAllWorkers((v) => !v)}
                        className="text-[11px] font-bold text-[#1560BD] hover:underline"
                      >
                        {showAllWorkers ? 'Floaters only' : `Show all (${workers.length})`}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowQuickAddWorker((v) => !v)}
                    className={modalStyles.outlineBtn}
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#1560BD]" />
                    <span>Quick Add Worker</span>
                  </button>
                </div>

                {showQuickAddWorker && (
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#FCA5A5] space-y-2.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Adds worker to In-House Roster (no portal account required) and selects them for this job.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={qaFirstName}
                        onChange={(e) => setQaFirstName(e.target.value)}
                        placeholder="First name *"
                        className="min-h-[40px] px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#1560BD]"
                      />
                      <input
                        type="text"
                        value={qaLastName}
                        onChange={(e) => setQaLastName(e.target.value)}
                        placeholder="Last name"
                        className="min-h-[40px] px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#1560BD]"
                      />
                      <input
                        type="text"
                        value={qaRoleTitle}
                        onChange={(e) => setQaRoleTitle(e.target.value)}
                        placeholder="Role (optional)"
                        className="min-h-[40px] px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#1560BD]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingQuickWorker || !qaFirstName.trim()}
                        onClick={() => void handleQuickAddWorker()}
                        className={modalStyles.primaryBtn}
                      >
                        {savingQuickWorker ? 'Adding...' : 'Add Worker'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowQuickAddWorker(false)
                          setQaFirstName('')
                          setQaLastName('')
                          setQaRoleTitle('')
                        }}
                        className={modalStyles.outlineBtn}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {filteredWorkers.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-[#F8FAFC] border border-slate-200 rounded-xl px-3.5 py-3">
                    {q
                      ? 'No workers match your search.'
                      : 'All active workers are assigned to crews above. Expand a crew to pick someone individually or tap Show all.'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {filteredWorkers.map((worker) => {
                      const isChecked = Boolean(draftWorkers[worker.id])
                      const assignedCrewId = draftWorkers[worker.id]?.sourceCrewId
                      const crewLabel = assignedCrewId
                        ? crewById.get(assignedCrewId)?.name
                        : undefined

                      return (
                        <label
                          key={worker.id}
                          className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition ${
                            isChecked
                              ? 'bg-indigo-50/75 border-[#4F46E5]'
                              : 'bg-white border-[#FCA5A5] hover:bg-slate-50/80'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleWorkerSelection(worker)}
                              className="w-5 h-5 rounded accent-[#1560BD] shrink-0"
                            />
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="text-sm font-bold text-[#0F172A]">
                                {worker.full_name}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600">
                                {worker.role_title || 'Crew Hand'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isChecked && crewLabel && (
                              <span className="text-[11px] font-bold text-[#1560BD]">
                                {crewLabel}
                              </span>
                            )}
                            {!worker.profile_id && (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-medium">
                                No login
                              </span>
                            )}
                          </div>
                        </label>
                      )
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            /* SUBCONTRACTORS TAB */
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className={modalStyles.sectionLabel}>
                  <Building2 className="w-3.5 h-3.5 text-[#1560BD]" />
                  <span>Subcontractors ({filteredSubs.length})</span>
                </h4>
                {draftOrgId && (
                  <button
                    type="button"
                    onClick={() => setDraftOrgId(null)}
                    className={modalStyles.outlineDangerBtn}
                  >
                    Clear Subcontractor
                  </button>
                )}
              </div>

              {filteredSubs.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 bg-[#F8FAFC] rounded-xl border border-slate-200">
                  No subcontractors match your search filters.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredSubs.map((org) => {
                    const isSelected = draftOrgId === org.id
                    const allEquip = [...(org.equipment_owned || []), ...(org.equipment_leased || [])]
                    return (
                      <div
                        key={org.id}
                        className={`p-3.5 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-indigo-50/75 border-[#4F46E5]'
                            : 'bg-white border-[#FCA5A5] hover:bg-slate-50/80'
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-[#0F172A]">
                              {org.name}
                            </span>
                            {org.is_compliant ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                <ShieldCheck className="w-3 h-3" /> Approved
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                <AlertCircle className="w-3 h-3" /> Docs Pending
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              {org.base_city || 'HQ'}, {org.base_state || 'SC'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-slate-400" />
                              {org.crew_count || 1} Crew(s)
                            </span>
                            {allEquip.length > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Wrench className="w-3.5 h-3.5 text-slate-400" />
                                {allEquip.slice(0, 2).join(', ')}
                                {allEquip.length > 2 ? ` +${allEquip.length - 2}` : ''}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setDraftOrgId(isSelected ? null : org.id)}
                          className={`w-fit min-h-[38px] px-4 py-1.5 rounded-xl border border-[#FCA5A5] font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 transition ${
                            isSelected
                              ? 'bg-[#4F46E5] text-white'
                              : 'bg-white hover:bg-blue-50 text-[#1560BD]'
                          }`}
                        >
                          {isSelected ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>{isSelected ? 'Selected' : 'Select Sub'}</span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Sticky Bottom Footer */}
        <div className={modalStyles.footer}>
          <div className="text-xs font-semibold text-slate-700">
            {selectedWorkerCount === 0 && !selectedSubOrg ? (
              <span className="text-slate-500">
                No one selected — saving sets job to Open (unless Completed).
              </span>
            ) : (
              <span>
                Selected:{' '}
                <strong className="text-[#0F172A]">
                  {selectedWorkerCount > 0
                    ? `${selectedWorkerCount} ${
                        selectedWorkerCount === 1 ? 'worker' : 'workers'
                      }${
                        selectedCrewIds.size > 0
                          ? ` (${selectedCrewIds.size} ${
                              selectedCrewIds.size === 1 ? 'crew' : 'crews'
                            })`
                          : ''
                      }`
                    : ''}
                  {selectedWorkerCount > 0 && selectedSubOrg ? ' + ' : ''}
                  {selectedSubOrg ? `Sub: ${selectedSubOrg.name}` : ''}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(selectedWorkerCount > 0 || draftOrgId) && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setDraftWorkers({})
                  setDraftOrgId(null)
                }}
                className={modalStyles.outlineDangerBtn}
              >
                Clear All
              </button>
            )}
            <button
              type="button"
              onClick={() => void syncAndClose()}
              className={modalStyles.outlineBtn}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || loadingRoster || !hasChanges}
              onClick={() => void handleSaveAssignment()}
              className={modalStyles.primaryBtn}
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{saving ? 'Saving...' : 'Save Assignment'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
