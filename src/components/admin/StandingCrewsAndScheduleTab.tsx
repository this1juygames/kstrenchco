'use client'

import { smartDeleteCrew } from '@/lib/in-house/crew-actions'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  triggerErrorPopup,
  triggerSuccessPopup,
} from '@/components/ui/FeedbackPopupProvider'
import {
  ATTENDANCE_STATUSES,
  DAY_STATUSES,
  eachDateInRange,
  formatDayStatus,
  formatJobLabel,
  formatMoney,
  getEffectiveRateForDate,
  getLatestHourlyRate,
  getLocalDateString,
  type AttendanceStatus,
  type DayStatus,
  type InHouseCrew,
  type InHouseCrewMember,
  type InHouseWorker,
  type InHouseWorkerPayRate,
  type JobCrewDay,
  type JobCrewDayMember,
  type JobCrewDayPaySnapshot,
  type JobSummary,
} from '@/types/in-house'
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudRain,
  DollarSign,
  HardHat,
  Plus,
  Save,
  Search,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react'

const styles = {
  panel:
    'bg-[rgb(255,255,255)] border border-[#fffb00] rounded-2xl p-4 sm:p-5 shadow-[0_8px_30px_rgba(30,58,95,0.08)] space-y-4',
  assignBox:
    'rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] p-3.5 space-y-3',
  label: 'block text-[11px] font-bold uppercase tracking-wide text-[#1E3A5F] mb-1',
  input:
    'w-full min-h-[44px] px-3 py-2 bg-[#F2F6FA] border border-[#D6E2EE] rounded-xl text-xs font-semibold text-[#1E3A5F] focus:outline-none focus:border-[#1560BD] focus:bg-white transition',
  inputWhite:
    'w-full min-h-[42px] px-3 py-2 bg-white border border-[#D6E2EE] rounded-xl text-xs font-semibold text-[#1E3A5F] focus:outline-none focus:border-[#1560BD] transition',
  primaryBtn:
    'min-h-[42px] px-4 py-2 rounded-xl bg-[#1560BD] hover:bg-[#10468C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition-all duration-150 cursor-pointer disabled:opacity-50',
  primaryBtnFlash:
    'min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs scale-[0.98] transition-all duration-150',
  secondaryBtn:
    'min-h-[40px] px-3 py-2 rounded-xl bg-[#F2F6FA] hover:bg-[#E6EEF6] border border-[#D6E2EE] text-[#1560BD] text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50',
}

interface StandingCrewsAndScheduleTabProps {
  workers: InHouseWorker[]
  payRates: InHouseWorkerPayRate[]
  crews: InHouseCrew[]
  crewMembers: InHouseCrewMember[]
  jobs: JobSummary[]
  crewDays: JobCrewDay[]
  crewDayMembers: JobCrewDayMember[]
  paySnapshots: JobCrewDayPaySnapshot[]
  canViewPayroll: boolean
  initialWorkerId?: string | null
  onClearInitialWorker?: () => void
  onRefresh: () => Promise<void>
}

export default function StandingCrewsAndScheduleTab({
  workers,
  payRates,
  crews,
  crewMembers,
  jobs,
  crewDays,
  crewDayMembers,
  paySnapshots,
  canViewPayroll,
  initialWorkerId,
  onClearInitialWorker,
  onRefresh,
}: StandingCrewsAndScheduleTabProps) {
  const supabase = useMemo(() => createClient(), [])

  const [subView, setSubView] = useState<'crews' | 'assigned'>('crews')
  const [todayStr, setTodayStr] = useState('')

  const [crewSearch, setCrewSearch] = useState('')
  const [assignedSearch, setAssignedSearch] = useState('')

  const [newCrewName, setNewCrewName] = useState('')
  const [newCrewDesc, setNewCrewDesc] = useState('')
  const [creatingCrew, setCreatingCrew] = useState(false)
  const [confirmDeleteCrewId, setConfirmDeleteCrewId] = useState<string | null>(null)
  const [addMemberPick, setAddMemberPick] = useState<Record<string, string>>({})
  const [foremanPick, setForemanPick] = useState<Record<string, string>>({})

  const [crewJobPick, setCrewJobPick] = useState<Record<string, string>>({})
  const [crewDatePick, setCrewDatePick] = useState<Record<string, string>>({})
  const [crewEndDatePick, setCrewEndDatePick] = useState<Record<string, string>>({})
  const [crewReplacePick, setCrewReplacePick] = useState<Record<string, boolean>>({})
  const [showCrewDateOptions, setShowCrewDateOptions] = useState<Record<string, boolean>>({})
  const [assigningCrewId, setAssigningCrewId] = useState<string | null>(null)
  const [flashedKey, setFlashedKey] = useState<string | null>(null)
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [selectedJobId, setSelectedJobId] = useState('')
  const [selectedDate, setSelectedDate] = useState('')
  const [deployCrewId, setDeployCrewId] = useState('')
  const [replaceDayOnDeploy, setReplaceDayOnDeploy] = useState(false)
  const [deploying, setDeploying] = useState(false)

  const [floaterWorkerId, setFloaterWorkerId] = useState('')
  const [floaterRole, setFloaterRole] = useState('')
  const [hoursDrafts, setHoursDrafts] = useState<Record<string, string>>({})
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null)

  useEffect(() => {
    const d = getLocalDateString()
    setTodayStr(d)
    setSelectedDate(d)
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
    }
  }, [])

  const openJobs = useMemo(() => {
    const filtered = jobs.filter((j) => j.status !== 'Completed')
    return filtered.length > 0 ? filtered : jobs
  }, [jobs])

  useEffect(() => {
    if (openJobs.length > 0 && !selectedJobId) {
      setSelectedJobId(openJobs[0].id)
    }
  }, [openJobs, selectedJobId])

  useEffect(() => {
    if (crews.length > 0 && !deployCrewId) {
      setDeployCrewId(crews[0].id)
    }
  }, [crews, deployCrewId])

  useEffect(() => {
    if (initialWorkerId) {
      setSubView('assigned')
      setFloaterWorkerId(initialWorkerId)
      const w = workers.find((x) => x.id === initialWorkerId)
      setFloaterRole(w?.role_title || '')
      onClearInitialWorker?.()
    }
  }, [initialWorkerId, workers, onClearInitialWorker])

  const flashButton = (key: string) => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
    setFlashedKey(key)
    flashTimerRef.current = setTimeout(() => setFlashedKey(null), 220)
  }

  const activeWorkers = useMemo(
    () => workers.filter((w) => w.is_active),
    [workers]
  )

  const workerById = useMemo(() => {
    const m = new Map<string, InHouseWorker>()
    for (const w of workers) m.set(w.id, w)
    return m
  }, [workers])

  const crewById = useMemo(() => {
    const m = new Map<string, InHouseCrew>()
    for (const c of crews) m.set(c.id, c)
    return m
  }, [crews])

  const jobById = useMemo(() => {
    const m = new Map<string, JobSummary>()
    for (const j of jobs) m.set(j.id, j)
    return m
  }, [jobs])

  const homeCrewNameByWorker = useMemo(() => {
    const m = new Map<string, string>()
    for (const cm of crewMembers) {
      const c = crewById.get(cm.crew_id)
      if (c && !m.has(cm.worker_id)) m.set(cm.worker_id, c.name)
    }
    return m
  }, [crewById, crewMembers])

  const filteredCrews = useMemo(() => {
    const q = crewSearch.toLowerCase().trim()
    if (!q) return crews
    return crews.filter((crew) => {
      if (crew.name.toLowerCase().includes(q)) return true
      if ((crew.description || '').toLowerCase().includes(q)) return true
      const members = crewMembers.filter((cm) => cm.crew_id === crew.id)
      if (
        members.some((cm) =>
          (workerById.get(cm.worker_id)?.full_name || '').toLowerCase().includes(q)
        )
      ) {
        return true
      }
      const assigned = crewDays.filter((d) => d.source_crew_id === crew.id)
      return assigned.some((d) => {
        const j = jobById.get(d.job_id)
        const jText = `${j?.job_number || ''} ${j?.title || ''} ${j?.job_city || ''} ${j?.location || ''}`.toLowerCase()
        return jText.includes(q) || d.work_date.includes(q)
      })
    })
  }, [crews, crewSearch, crewMembers, workerById, crewDays, jobById])

  const filteredAssignedDays = useMemo(() => {
    const sorted = [...crewDays].sort((a, b) => b.work_date.localeCompare(a.work_date))
    const q = assignedSearch.toLowerCase().trim()
    if (!q) return sorted.slice(0, 12)
    return sorted.filter((d) => {
      const j = jobById.get(d.job_id)
      const crewName = d.source_crew_id ? crewById.get(d.source_crew_id)?.name || '' : ''
      const jobBlob = `${j?.job_number || ''} ${j?.title || ''} ${j?.job_city || ''} ${j?.location || ''} ${d.work_date} ${formatDayStatus(d.day_status)} ${crewName}`.toLowerCase()
      if (jobBlob.includes(q)) return true
      const members = crewDayMembers.filter((m) => m.job_crew_day_id === d.id)
      return members.some((m) =>
        (workerById.get(m.worker_id)?.full_name || '').toLowerCase().includes(q)
      )
    })
  }, [crewDays, assignedSearch, jobById, crewById, crewDayMembers, workerById])

  const activeJobDay = useMemo(
    () =>
      crewDays.find(
        (d) => d.job_id === selectedJobId && d.work_date === selectedDate
      ) || null,
    [crewDays, selectedJobId, selectedDate]
  )

  const activeDayMembers = useMemo(() => {
    if (!activeJobDay) return []
    return crewDayMembers
      .filter((m) => m.job_crew_day_id === activeJobDay.id)
      .sort((a, b) => {
        const aLead = a.is_acting_foreman || a.is_foreman ? 0 : 1
        const bLead = b.is_acting_foreman || b.is_foreman ? 0 : 1
        if (aLead !== bLead) return aLead - bLead
        const aName = workerById.get(a.worker_id)?.full_name || ''
        const bName = workerById.get(b.worker_id)?.full_name || ''
        return aName.localeCompare(bName)
      })
  }, [activeJobDay, crewDayMembers, workerById])

  useEffect(() => {
    const nextDrafts: Record<string, string> = {}
    for (const m of activeDayMembers) {
      nextDrafts[m.id] =
        m.actual_hours !== null && m.actual_hours !== undefined
          ? String(m.actual_hours)
          : ''
    }
    setHoursDrafts(nextDrafts)
  }, [activeDayMembers])

  const otherJobsByWorkerOnDate = useMemo(() => {
    const map = new Map<string, string[]>()
    const sameDateDays = crewDays.filter(
      (d) => d.work_date === selectedDate && d.job_id !== selectedJobId
    )
    const dayToJob = new Map<string, JobSummary | undefined>()
    for (const d of sameDateDays) {
      dayToJob.set(d.id, jobById.get(d.job_id))
    }
    for (const m of crewDayMembers) {
      if (!dayToJob.has(m.job_crew_day_id)) continue
      if (m.attendance_status !== 'Assigned') continue
      const label = formatJobLabel(dayToJob.get(m.job_crew_day_id))
      const list = map.get(m.worker_id) || []
      list.push(label)
      map.set(m.worker_id, list)
    }
    return map
  }, [crewDays, crewDayMembers, jobById, selectedDate, selectedJobId])

  const assignCrewToJobDates = async (opts: {
    crewId: string
    jobId: string
    startDate: string
    endDate: string
    replaceExisting: boolean
  }): Promise<boolean> => {
    const { crewId, jobId, startDate, endDate, replaceExisting } = opts
    if (!crewId || !jobId || !startDate) {
      triggerErrorPopup('Pick a crew, a job, and a date.', 'Missing Selection')
      return false
    }

    const membersToCopy = crewMembers.filter((cm) => cm.crew_id === crewId)
    if (membersToCopy.length === 0) {
      triggerErrorPopup(
        'Add a Foreman or helpers to this crew first before assigning it to a job.',
        'Empty Crew'
      )
      return false
    }

    const dates = eachDateInRange(startDate, endDate || startDate)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const conflictNames = new Set<string>()
    const startOtherDays = crewDays.filter(
      (d) => d.work_date === startDate && d.job_id !== jobId
    )
    if (startOtherDays.length > 0) {
      const otherDayIds = new Set(startOtherDays.map((d) => d.id))
      for (const cm of membersToCopy) {
        const alreadyBusy = crewDayMembers.some(
          (m) =>
            otherDayIds.has(m.job_crew_day_id) &&
            m.worker_id === cm.worker_id &&
            m.attendance_status === 'Assigned'
        )
        if (alreadyBusy) {
          const wName = workerById.get(cm.worker_id)?.full_name
          if (wName) conflictNames.add(wName)
        }
      }
    }

    for (const d of dates) {
      const { data: dayRow, error: dayErr } = await supabase
        .from('job_crew_days')
        .upsert(
          {
            job_id: jobId,
            work_date: d,
            source_crew_id: crewId,
            day_status: 'Scheduled',
            created_by: user?.id || null,
          },
          { onConflict: 'job_id,work_date' }
        )
        .select('id')
        .single()

      if (dayErr || !dayRow) {
        triggerErrorPopup(dayErr?.message || 'Could not assign crew to job.', 'Assign Failed')
        return false
      }

      if (replaceExisting) {
        await supabase
          .from('job_crew_day_members')
          .delete()
          .eq('job_crew_day_id', dayRow.id)
      }

      const memberRows = membersToCopy.map((cm) => ({
        job_crew_day_id: dayRow.id,
        worker_id: cm.worker_id,
        source_crew_id: crewId,
        crew_role: cm.crew_role || workerById.get(cm.worker_id)?.role_title || 'Crew Member',
        is_foreman: cm.is_foreman,
        is_acting_foreman: false,
        attendance_status: 'Assigned' as AttendanceStatus,
        updated_by: user?.id || null,
      }))

      const { error: copyErr } = await supabase
        .from('job_crew_day_members')
        .upsert(memberRows, {
          onConflict: 'job_crew_day_id,worker_id',
          ignoreDuplicates: !replaceExisting,
        })

      if (copyErr) {
        triggerErrorPopup(copyErr.message, 'Assign Failed')
        return false
      }
    }

    const crewName = crewById.get(crewId)?.name || 'Crew'
    const jobLabel = formatJobLabel(jobById.get(jobId))
    const overlapNote =
      conflictNames.size > 0
        ? ` Note: ${Array.from(conflictNames).join(', ')} already assigned elsewhere on ${startDate}.`
        : ''
    triggerSuccessPopup(
      `${crewName} assigned to ${jobLabel}${dates.length > 1 ? ` (${dates.length} days)` : ` (${startDate})`}.${overlapNote}`,
      'Crew Assigned'
    )
    await onRefresh()
    return true
  }

  const handleAssignFromCrewCard = async (crewId: string) => {
    const jobId = crewJobPick[crewId] || openJobs[0]?.id || ''
    const startDate = crewDatePick[crewId] || todayStr
    const endDate = crewEndDatePick[crewId] || startDate
    const replaceExisting = Boolean(crewReplacePick[crewId])

    flashButton(`assign-${crewId}`)
    setAssigningCrewId(crewId)
    const ok = await assignCrewToJobDates({
      crewId,
      jobId,
      startDate,
      endDate,
      replaceExisting,
    })
    setAssigningCrewId(null)
    if (ok) {
      setCrewEndDatePick((prev) => ({ ...prev, [crewId]: '' }))
    }
  }

  const handleCreateCrew = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCrewName.trim()) {
      triggerErrorPopup('Enter a crew name (e.g., Bore Crew 1).', 'Missing Name')
      return
    }
    setCreatingCrew(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { error } = await supabase.from('in_house_crews').insert({
      name: newCrewName.trim(),
      description: newCrewDesc.trim() || null,
      is_active: true,
      created_by: user?.id || null,
    })
    setCreatingCrew(false)
    if (error) {
      triggerErrorPopup(error.message, 'Could Not Create Crew')
      return
    }
    setNewCrewName('')
    setNewCrewDesc('')
    triggerSuccessPopup('Crew created! Add a Foreman and helpers, then assign a job.', 'Crew Ready')
    await onRefresh()
  }

  const handleDeleteCrew = async (crewId: string) => {
    const crewName = crews.find((c) => c.id === crewId)?.name || 'Crew'
    const res = await smartDeleteCrew(supabase, crewId, crewName)
    if (!res.ok) {
      triggerErrorPopup(res.error, 'Remove Failed')
      return
    }
    setConfirmDeleteCrewId(null)
    triggerSuccessPopup(
      res.message,
      res.mode === 'archived' ? 'Crew Archived' : 'Crew Deleted'
    )
    await onRefresh()
  }

  const handleSetCrewForeman = async (crewId: string) => {
    const workerId = foremanPick[crewId]
    if (!workerId) return

    const { error: clearErr } = await supabase
      .from('in_house_crew_members')
      .update({ is_foreman: false })
      .eq('crew_id', crewId)
      .eq('is_foreman', true)

    if (clearErr) {
      triggerErrorPopup(clearErr.message, 'Update Failed')
      return
    }

    const w = workerById.get(workerId)
    const { error } = await supabase.from('in_house_crew_members').upsert(
      {
        crew_id: crewId,
        worker_id: workerId,
        is_foreman: true,
        crew_role: w?.role_title || 'Foreman',
      },
      { onConflict: 'crew_id,worker_id' }
    )
    if (error) {
      triggerErrorPopup(error.message, 'Could Not Set Foreman')
      return
    }
    setForemanPick((prev) => ({ ...prev, [crewId]: '' }))
    triggerSuccessPopup(`${w?.full_name || 'Worker'} set as Foreman.`, 'Crew Updated')
    await onRefresh()
  }

  const handleAddHelperToCrew = async (crewId: string) => {
    const workerId = addMemberPick[crewId]
    if (!workerId) return
    const w = workerById.get(workerId)
    const { error } = await supabase.from('in_house_crew_members').upsert(
      {
        crew_id: crewId,
        worker_id: workerId,
        is_foreman: false,
        crew_role: w?.role_title || 'Helper / Laborer',
      },
      { onConflict: 'crew_id,worker_id' }
    )
    if (error) {
      triggerErrorPopup(error.message, 'Could Not Add Helper')
      return
    }
    setAddMemberPick((prev) => ({ ...prev, [crewId]: '' }))
    triggerSuccessPopup(`Added ${w?.full_name || 'worker'} to crew.`, 'Crew Updated')
    await onRefresh()
  }

  const handleRemoveCrewMember = async (memberId: string) => {
    const { error } = await supabase
      .from('in_house_crew_members')
      .delete()
      .eq('id', memberId)
    if (error) {
      triggerErrorPopup(error.message, 'Remove Failed')
      return
    }
    await onRefresh()
  }

  const handleLoadCrewInAssignedView = async () => {
    setDeploying(true)
    await assignCrewToJobDates({
      crewId: deployCrewId,
      jobId: selectedJobId,
      startDate: selectedDate,
      endDate: selectedDate,
      replaceExisting: replaceDayOnDeploy,
    })
    setDeploying(false)
  }

  const handleUpdateDayStatus = async (nextStatus: DayStatus) => {
    if (!selectedJobId || !selectedDate) return
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { data: dayRow, error } = await supabase
      .from('job_crew_days')
      .upsert(
        {
          job_id: selectedJobId,
          work_date: selectedDate,
          day_status: nextStatus,
          created_by: user?.id || null,
        },
        { onConflict: 'job_id,work_date' }
      )
      .select('id')
      .single()

    if (error || !dayRow) {
      triggerErrorPopup(error?.message || 'Could not update status.', 'Update Failed')
      return
    }

    if (nextStatus === 'Weather Delay') {
      await supabase
        .from('job_crew_day_members')
        .update({
          attendance_status: 'Weather Delay',
          updated_by: user?.id || null,
        })
        .eq('job_crew_day_id', dayRow.id)
        .eq('attendance_status', 'Assigned')
    }

    triggerSuccessPopup(`Marked as ${formatDayStatus(nextStatus)}.`, 'Status Updated')
    await onRefresh()
  }

  const handleAddFloater = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedJobId || !selectedDate || !floaterWorkerId) {
      triggerErrorPopup('Pick a worker to add to this job.', 'Missing Worker')
      return
    }
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { data: dayRow, error: dayErr } = await supabase
      .from('job_crew_days')
      .upsert(
        {
          job_id: selectedJobId,
          work_date: selectedDate,
          created_by: user?.id || null,
        },
        { onConflict: 'job_id,work_date' }
      )
      .select('id')
      .single()

    if (dayErr || !dayRow) {
      triggerErrorPopup(dayErr?.message || 'Could not open job.', 'Error')
      return
    }

    const w = workerById.get(floaterWorkerId)
    const homeCrew = crewMembers.find((cm) => cm.worker_id === floaterWorkerId)
    const role = floaterRole.trim() || w?.role_title || 'Helper / Laborer'

    const { error } = await supabase.from('job_crew_day_members').upsert(
      {
        job_crew_day_id: dayRow.id,
        worker_id: floaterWorkerId,
        source_crew_id: homeCrew?.crew_id || null,
        crew_role: role,
        is_foreman: false,
        is_acting_foreman: false,
        attendance_status: 'Assigned',
        updated_by: user?.id || null,
      },
      { onConflict: 'job_crew_day_id,worker_id' }
    )

    if (error) {
      triggerErrorPopup(error.message, 'Could Not Add Worker')
      return
    }

    setFloaterWorkerId('')
    setFloaterRole('')
    triggerSuccessPopup(`Added ${w?.full_name || 'worker'} to this job.`, 'Worker Added')
    await onRefresh()
  }

  const handleMakeActingForeman = async (member: JobCrewDayMember) => {
    if (!activeJobDay) return
    const {
      data: { user },
    } = await supabase.auth.getUser()

    await supabase
      .from('job_crew_day_members')
      .update({ is_acting_foreman: false, is_foreman: false, updated_by: user?.id || null })
      .eq('job_crew_day_id', activeJobDay.id)

    const { error } = await supabase
      .from('job_crew_day_members')
      .update({
        is_acting_foreman: true,
        crew_role: 'Acting Foreman',
        updated_by: user?.id || null,
      })
      .eq('id', member.id)

    if (error) {
      triggerErrorPopup(error.message, 'Swap Failed')
      return
    }
    const w = workerById.get(member.worker_id)
    triggerSuccessPopup(
      `${w?.full_name || 'Worker'} set as Acting Foreman for ${selectedDate} only.`,
      'Foreman Swapped'
    )
    await onRefresh()
  }

  const handleUpdateAttendance = async (
    member: JobCrewDayMember,
    nextStatus: AttendanceStatus
  ) => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { error } = await supabase
      .from('job_crew_day_members')
      .update({
        attendance_status: nextStatus,
        updated_by: user?.id || null,
      })
      .eq('id', member.id)
    if (error) {
      triggerErrorPopup(error.message, 'Update Failed')
      return
    }
    await onRefresh()
  }

  const handleSaveHours = async (member: JobCrewDayMember) => {
    const raw = (hoursDrafts[member.id] ?? '').trim()
    const parsedHours = raw === '' ? null : Number(raw)
    if (parsedHours !== null && (Number.isNaN(parsedHours) || parsedHours < 0)) {
      triggerErrorPopup('Hours must be 0 or higher.', 'Invalid Hours')
      return
    }

    setSavingMemberId(member.id)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { error } = await supabase
      .from('job_crew_day_members')
      .update({
        actual_hours: parsedHours,
        updated_by: user?.id || null,
      })
      .eq('id', member.id)

    if (error) {
      setSavingMemberId(null)
      triggerErrorPopup(error.message, 'Could Not Save Hours')
      return
    }

    if (canViewPayroll && activeJobDay) {
      const effRate = getEffectiveRateForDate(
        payRates,
        member.worker_id,
        activeJobDay.work_date
      )
      await supabase.from('job_crew_day_pay_snapshots').upsert(
        {
          job_crew_day_member_id: member.id,
          hours_snapshot: parsedHours,
          hourly_rate_at_date: effRate ? effRate.hourly_rate : null,
          locked_by: user?.id || null,
        },
        { onConflict: 'job_crew_day_member_id' }
      )
    }

    setSavingMemberId(null)
    triggerSuccessPopup(
      parsedHours === null
        ? 'Cleared hours for this worker.'
        : `Saved ${parsedHours} hrs.`,
      'Hours Updated'
    )
    await onRefresh()
  }

  const handleRemoveDayMember = async (memberId: string) => {
    const { error } = await supabase
      .from('job_crew_day_members')
      .delete()
      .eq('id', memberId)
    if (error) {
      triggerErrorPopup(error.message, 'Remove Failed')
      return
    }
    await onRefresh()
  }

  const dailySummary = useMemo(() => {
    let activeHourlyBurn = 0
    let missingRateActive = 0
    let totalActualHours = 0
    let totalActualPay = 0
    let missingHoursAssigned = 0
    let missingRateWithHours = 0

    for (const m of activeDayMembers) {
      const snap = paySnapshots.find((s) => s.job_crew_day_member_id === m.id)
      const effRateObj = getEffectiveRateForDate(payRates, m.worker_id, selectedDate)
      const effectiveRate =
        snap?.hourly_rate_at_date !== null && snap?.hourly_rate_at_date !== undefined
          ? Number(snap.hourly_rate_at_date)
          : effRateObj?.hourly_rate !== null && effRateObj?.hourly_rate !== undefined
          ? Number(effRateObj.hourly_rate)
          : null

      if (m.attendance_status === 'Assigned') {
        if (effectiveRate !== null) activeHourlyBurn += effectiveRate
        else missingRateActive += 1
        if (m.actual_hours === null || m.actual_hours === undefined) {
          missingHoursAssigned += 1
        }
      }

      if (m.actual_hours !== null && m.actual_hours !== undefined) {
        totalActualHours += Number(m.actual_hours)
        if (effectiveRate !== null) {
          totalActualPay += Number(m.actual_hours) * effectiveRate
        } else if (Number(m.actual_hours) > 0) {
          missingRateWithHours += 1
        }
      }
    }

    return {
      activeHourlyBurn,
      missingRateActive,
      totalActualHours,
      totalActualPay,
      missingHoursAssigned,
      missingRateWithHours,
    }
  }, [activeDayMembers, paySnapshots, payRates, selectedDate])

  const jumpToAssignedJob = (jobId: string, workDate: string) => {
    setSelectedJobId(jobId)
    setSelectedDate(workDate)
    setSubView('assigned')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubView('crews')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
            subView === 'crews'
              ? 'bg-[#1560BD] border-[#1560BD] text-white'
              : 'bg-white border-[#D6E2EE] text-[#1E3A5F] hover:bg-[#F2F6FA]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            Crews ({crews.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('assigned')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
            subView === 'assigned'
              ? 'bg-[#1560BD] border-[#1560BD] text-white'
              : 'bg-white border-[#D6E2EE] text-[#1E3A5F] hover:bg-[#F2F6FA]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5" />
            Assigned Jobs ({crewDays.length})
          </span>
        </button>
      </div>

      {subView === 'crews' ? (
        <div className="space-y-4">
          <form onSubmit={handleCreateCrew} className={styles.panel}>
            <div>
              <h3 className="text-base font-extrabold text-[#1E3A5F]">
                Build a Crew
              </h3>
              <p className="text-xs text-[#1E3A5F]/75">
                Admin-only tracker. Set 1 Foreman and regular helpers, then assign jobs straight off the crew card.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label className={styles.label}>Crew Name *</label>
                <input
                  type="text"
                  value={newCrewName}
                  onChange={(e) => setNewCrewName(e.target.value)}
                  placeholder="e.g., Bore Crew 1"
                  className={styles.input}
                />
              </div>
              <div className="sm:col-span-5">
                <label className={styles.label}>Notes / Rig (optional)</label>
                <input
                  type="text"
                  value={newCrewDesc}
                  onChange={(e) => setNewCrewDesc(e.target.value)}
                  placeholder="e.g., Ditch Witch JT25, Rock Hill yard"
                  className={styles.input}
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={creatingCrew}
                  className={`w-full ${styles.primaryBtn}`}
                >
                  <Plus className="w-4 h-4" />
                  <span>{creatingCrew ? 'Creating...' : 'Create Crew'}</span>
                </button>
              </div>
            </div>
          </form>

          {crews.length > 0 && (
            <div className="relative">
              <Search className="w-4 h-4 text-[#1E3A5F]/45 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={crewSearch}
                onChange={(e) => setCrewSearch(e.target.value)}
                placeholder="Search crews by crew name, Foreman, helper, or assigned job..."
                className="w-full min-h-[44px] pl-10 pr-3 py-2 bg-[rgb(255,255,255)] border border-[#fffb00] rounded-2xl text-xs sm:text-sm font-semibold text-[#1E3A5F] placeholder-[#1E3A5F]/45 shadow-[0_6px_22px_rgba(30,58,95,0.05)] focus:outline-none focus:border-[#1560BD]"
              />
            </div>
          )}

          {crews.length === 0 ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#D6E2EE] p-8 text-center text-xs text-[#1E3A5F]/75">
              No crews yet. Create your first crew above, add a Foreman and helpers, and assign jobs right from its card.
            </div>
          ) : filteredCrews.length === 0 ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#D6E2EE] p-8 text-center text-xs text-[#1E3A5F]/75">
              No crews match &ldquo;{crewSearch}&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredCrews.map((crew) => {
                const members = crewMembers.filter((cm) => cm.crew_id === crew.id)
                const foreman = members.find((cm) => cm.is_foreman) || null
                const helpers = members.filter((cm) => !cm.is_foreman)
                const crewAssignedDays = crewDays
                  .filter((d) => d.source_crew_id === crew.id)
                  .sort((a, b) => b.work_date.localeCompare(a.work_date))

                const chosenJobId = crewJobPick[crew.id] || openJobs[0]?.id || ''
                const chosenDate = crewDatePick[crew.id] || todayStr
                const chosenEndDate = crewEndDatePick[crew.id] || ''
                const dateOptionsOpen = Boolean(showCrewDateOptions[crew.id])

                let combinedRate = 0
                let missingRates = 0
                if (canViewPayroll) {
                  for (const cm of members) {
                    const r = getLatestHourlyRate(payRates, cm.worker_id)
                    if (r && r.hourly_rate !== null) combinedRate += Number(r.hourly_rate)
                    else missingRates += 1
                  }
                }

                return (
                  <div key={crew.id} className={styles.panel}>
                    <div className="flex items-start justify-between gap-2 border-b border-[#E6EEF6] pb-3">
                      <div>
                        <h3 className="text-base font-extrabold text-[#1560BD]">
                          {crew.name}
                        </h3>
                        {crew.description && (
                          <p className="text-xs text-[#1E3A5F]/70">{crew.description}</p>
                        )}
                      </div>

                      {confirmDeleteCrewId === crew.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteCrew(crew.id)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCrewId(null)}
                            className="min-h-[34px] px-2 rounded-lg border border-[#D6E2EE] text-[11px] font-bold text-[#1E3A5F] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCrewId(crew.id)}
                          className="min-h-[34px] min-w-[34px] rounded-lg border border-[#D6E2EE] hover:bg-red-50 text-[#1E3A5F]/60 hover:text-red-600 flex items-center justify-center cursor-pointer"
                          title="Delete crew"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {canViewPayroll && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-emerald-900 flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5" />
                          Crew Rate: {formatMoney(combinedRate)}/hr
                        </span>
                        {missingRates > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-extrabold">
                            {missingRates} rate{missingRates === 1 ? '' : 's'} not set
                          </span>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1E3A5F]">
                        Foreman (1 slot)
                      </p>
                      {foreman ? (
                        <div className="p-3 rounded-xl bg-[#E6F0FC] border border-[#1560BD]/40 flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <HardHat className="w-4 h-4 text-[#1560BD] shrink-0" />
                            <div className="min-w-0">
                              <p className="font-extrabold text-[#1E3A5F] truncate">
                                {workerById.get(foreman.worker_id)?.full_name || 'Worker'}
                              </p>
                              {canViewPayroll && (
                                <p className="text-[11px] text-emerald-800 font-bold">
                                  {getLatestHourlyRate(payRates, foreman.worker_id)?.hourly_rate != null
                                    ? `${formatMoney(getLatestHourlyRate(payRates, foreman.worker_id)?.hourly_rate)}/hr`
                                    : 'Rate not set'}
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveCrewMember(foreman.id)}
                            className="text-red-600 hover:underline text-[11px] font-bold cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-[#1E3A5F]/55 italic">No Foreman assigned yet.</p>
                      )}

                      <div className="flex gap-2">
                        <select
                          value={foremanPick[crew.id] || ''}
                          onChange={(e) =>
                            setForemanPick((prev) => ({
                              ...prev,
                              [crew.id]: e.target.value,
                            }))
                          }
                          className={styles.input}
                        >
                          <option value="">-- Set / Replace Foreman --</option>
                          {activeWorkers.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.full_name}
                              {w.role_title ? ` (${w.role_title})` : ''}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleSetCrewForeman(crew.id)}
                          className={`shrink-0 ${styles.primaryBtn}`}
                        >
                          Set
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[#E6EEF6]">
                      <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1E3A5F]">
                        Helpers ({helpers.length})
                      </p>
                      {helpers.length > 0 && (
                        <div className="space-y-1.5">
                          {helpers.map((h) => {
                            const w = workerById.get(h.worker_id)
                            const rateObj = canViewPayroll
                              ? getLatestHourlyRate(payRates, h.worker_id)
                              : null
                            return (
                              <div
                                key={h.id}
                                className="px-3 py-2 rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[#1E3A5F] truncate">
                                    {w?.full_name || 'Worker'}
                                  </p>
                                  <p className="text-[11px] text-[#1E3A5F]/65">
                                    {h.crew_role || w?.role_title || 'Helper'}
                                    {canViewPayroll
                                      ? rateObj?.hourly_rate != null
                                        ? ` • ${formatMoney(rateObj.hourly_rate)}/hr`
                                        : ' • Rate not set'
                                      : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCrewMember(h.id)}
                                  className="text-red-600 hover:underline text-[11px] font-bold cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            )
                          })}
                        </div>
                      )}

                      <div className="flex gap-2">
                        <select
                          value={addMemberPick[crew.id] || ''}
                          onChange={(e) =>
                            setAddMemberPick((prev) => ({
                              ...prev,
                              [crew.id]: e.target.value,
                            }))
                          }
                          className={styles.input}
                        >
                          <option value="">-- Add Helper --</option>
                          {activeWorkers
                            .filter((w) => !members.some((m) => m.worker_id === w.id))
                            .map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.full_name}
                                {w.role_title ? ` (${w.role_title})` : ''}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleAddHelperToCrew(crew.id)}
                          className={`shrink-0 ${styles.secondaryBtn}`}
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <div className={styles.assignBox}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1560BD] flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5" />
                          Assign Job to {crew.name}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setShowCrewDateOptions((prev) => ({
                              ...prev,
                              [crew.id]: !prev[crew.id],
                            }))
                          }
                          className="text-[11px] font-bold text-[#1560BD] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>{dateOptionsOpen ? 'Hide options' : 'Date / range'}</span>
                          {dateOptionsOpen ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      </div>

                      {openJobs.length === 0 ? (
                        <p className="text-xs text-[#1E3A5F]/65">
                          No open jobs yet. Post a job in Admin Jobs first.
                        </p>
                      ) : (
                        <>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <select
                              value={chosenJobId}
                              onChange={(e) =>
                                setCrewJobPick((prev) => ({
                                  ...prev,
                                  [crew.id]: e.target.value,
                                }))
                              }
                              className={styles.inputWhite}
                            >
                              {openJobs.map((j) => (
                                <option key={j.id} value={j.id}>
                                  {formatJobLabel(j)}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={assigningCrewId === crew.id || members.length === 0}
                              onClick={() => handleAssignFromCrewCard(crew.id)}
                              className={`shrink-0 ${
                                flashedKey === `assign-${crew.id}`
                                  ? styles.primaryBtnFlash
                                  : styles.primaryBtn
                              }`}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>
                                {assigningCrewId === crew.id ? 'Assigning...' : 'Assign Job'}
                              </span>
                            </button>
                          </div>

                          {dateOptionsOpen && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-[#1E3A5F]/75 mb-0.5">
                                  Date
                                </label>
                                <input
                                  type="date"
                                  value={chosenDate}
                                  onChange={(e) =>
                                    setCrewDatePick((prev) => ({
                                      ...prev,
                                      [crew.id]: e.target.value,
                                    }))
                                  }
                                  className={styles.inputWhite}
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-[#1E3A5F]/75 mb-0.5">
                                  Through Date (optional)
                                </label>
                                <input
                                  type="date"
                                  min={chosenDate}
                                  value={chosenEndDate}
                                  onChange={(e) =>
                                    setCrewEndDatePick((prev) => ({
                                      ...prev,
                                      [crew.id]: e.target.value,
                                    }))
                                  }
                                  className={styles.inputWhite}
                                />
                              </div>
                              <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1E3A5F] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(crewReplacePick[crew.id])}
                                  onChange={(e) =>
                                    setCrewReplacePick((prev) => ({
                                      ...prev,
                                      [crew.id]: e.target.checked,
                                    }))
                                  }
                                  className="w-4 h-4 rounded border-[#D6E2EE] text-[#1560BD]"
                                />
                                <span>Replace anyone already assigned on that job date</span>
                              </label>
                            </div>
                          )}

                          {crewAssignedDays.length > 0 && (
                            <div className="pt-2 border-t border-[#D6E2EE] space-y-1.5">
                              <p className="text-[10px] font-extrabold uppercase text-[#1E3A5F]/70">
                                Currently Assigned ({crewAssignedDays.length})
                              </p>
                              <div className="space-y-1.5">
                                {crewAssignedDays.slice(0, 4).map((d) => {
                                  const j = jobById.get(d.job_id)
                                  return (
                                    <button
                                      key={d.id}
                                      type="button"
                                      onClick={() => jumpToAssignedJob(d.job_id, d.work_date)}
                                      className="w-full text-left px-3 py-2 rounded-lg bg-white hover:bg-[#E6F0FC] border border-[#D6E2EE] flex items-center justify-between gap-2 text-xs transition cursor-pointer"
                                    >
                                      <span className="font-bold text-[#1E3A5F] truncate">
                                        {formatJobLabel(j)} • {d.work_date}
                                      </span>
                                      <span className="shrink-0 text-[10px] font-extrabold text-[#1560BD]">
                                        Adjust / Hrs →
                                      </span>
                                    </button>
                                  )
                                })}
                                {crewAssignedDays.length > 4 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAssignedSearch(crew.name)
                                      setSubView('assigned')
                                    }}
                                    className="text-[11px] font-bold text-[#1560BD] hover:underline cursor-pointer"
                                  >
                                    View all {crewAssignedDays.length} assignments →
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className={styles.panel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#1560BD]">
                Search Assigned Jobs
              </p>
              {assignedSearch && (
                <button
                  type="button"
                  onClick={() => setAssignedSearch('')}
                  className="text-[11px] font-bold text-[#1560BD] hover:underline cursor-pointer"
                >
                  Clear search
                </button>
              )}
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#1E3A5F]/45 absolute left-3 top-3" />
              <input
                type="text"
                value={assignedSearch}
                onChange={(e) => setAssignedSearch(e.target.value)}
                placeholder="Search by job #, job title, city, crew name, or worker name..."
                className={`${styles.input} pl-9`}
              />
            </div>

            {crewDays.length === 0 ? (
              <p className="text-xs text-[#1E3A5F]/65">
                No jobs assigned yet. Assign a crew from the <strong>Crews</strong> tab or pick a job below.
              </p>
            ) : filteredAssignedDays.length === 0 ? (
              <p className="text-xs text-[#1E3A5F]/65">
                No assigned jobs match &ldquo;{assignedSearch}&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredAssignedDays.map((d) => {
                  const j = jobById.get(d.job_id)
                  const crewName = d.source_crew_id ? crewById.get(d.source_crew_id)?.name : null
                  const dayMem = crewDayMembers.filter((m) => m.job_crew_day_id === d.id)
                  const isCurrent = d.job_id === selectedJobId && d.work_date === selectedDate
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => jumpToAssignedJob(d.job_id, d.work_date)}
                      className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                        isCurrent
                          ? 'bg-[#E6F0FC] border-[#1560BD]'
                          : 'bg-[#F2F6FA] border-[#D6E2EE] hover:border-[#1560BD]/50'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#1E3A5F] truncate">
                        {formatJobLabel(j)}
                      </p>
                      <p className="text-[11px] font-bold text-[#1560BD] mt-0.5 truncate">
                        {d.work_date}
                        {crewName ? ` • ${crewName}` : ''}
                      </p>
                      <p className="text-[10px] font-bold text-[#1E3A5F]/65 mt-0.5">
                        {dayMem.length} worker{dayMem.length === 1 ? '' : 's'} • {formatDayStatus(d.day_status)}
                      </p>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className={styles.panel}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-4">
                <label className={styles.label}>Job</label>
                <select
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className={styles.input}
                >
                  {jobs.length === 0 ? (
                    <option value="">No jobs yet</option>
                  ) : (
                    jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {formatJobLabel(j)}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label className={styles.label}>Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className={styles.input}
                />
              </div>

              <div className="lg:col-span-3">
                <label className={styles.label}>Job Status (All Admins)</label>
                <select
                  value={activeJobDay?.day_status || 'Scheduled'}
                  onChange={(e) => handleUpdateDayStatus(e.target.value as DayStatus)}
                  disabled={!selectedJobId || !selectedDate}
                  className={styles.input}
                >
                  {DAY_STATUSES.map((ds) => (
                    <option key={ds} value={ds}>
                      {formatDayStatus(ds)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <button
                  type="button"
                  disabled={!selectedJobId || !selectedDate}
                  onClick={() => handleUpdateDayStatus('Weather Delay')}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CloudRain className="w-4 h-4" />
                  <span>Weather Delay</span>
                </button>
              </div>
            </div>

            {crews.length > 0 && (
              <div className="pt-3 border-t border-[#E6EEF6] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className={styles.label}>Assign a Crew to This Job</label>
                  <select
                    value={deployCrewId}
                    onChange={(e) => setDeployCrewId(e.target.value)}
                    className={styles.input}
                  >
                    {crews.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({crewMembers.filter((m) => m.crew_id === c.id).length} members)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4 flex items-center pb-2.5">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1E3A5F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceDayOnDeploy}
                      onChange={(e) => setReplaceDayOnDeploy(e.target.checked)}
                      className="w-4 h-4 rounded border-[#D6E2EE] text-[#1560BD]"
                    />
                    <span>Replace current lineup</span>
                  </label>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    disabled={deploying || !selectedJobId || !selectedDate}
                    onClick={handleLoadCrewInAssignedView}
                    className={`w-full ${styles.primaryBtn}`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{deploying ? 'Assigning...' : 'Assign Crew'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className={styles.panel}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEF6] pb-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1560BD]">
                  Assigned Lineup • {selectedDate || 'Pick date'}
                </p>
                <h3 className="text-base font-extrabold text-[#1E3A5F]">
                  {formatJobLabel(jobById.get(selectedJobId))}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeJobDay?.day_status === 'Weather Delay' && (
                  <span className="px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold flex items-center gap-1">
                    <CloudRain className="w-3.5 h-3.5" />
                    Weather Delay
                  </span>
                )}
                <span className="px-3 py-1 rounded-full bg-[#1E3A5F] text-white text-xs font-extrabold">
                  {activeDayMembers.length} Worker{activeDayMembers.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {canViewPayroll && activeDayMembers.length > 0 && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 space-y-0.5 text-xs">
                <p className="font-extrabold text-emerald-950">
                  Active Crew Rate: {formatMoney(dailySummary.activeHourlyBurn)}/hr
                  {dailySummary.missingRateActive > 0
                    ? ` (${dailySummary.missingRateActive} rate not set)`
                    : ''}
                </p>
                <p className="text-emerald-900">
                  Actual Entered: <strong>{dailySummary.totalActualHours} hrs</strong> ={' '}
                  <strong>{formatMoney(dailySummary.totalActualPay)}</strong>
                  {dailySummary.missingHoursAssigned > 0
                    ? ` • ${dailySummary.missingHoursAssigned} without hours yet`
                    : ''}
                  {dailySummary.missingRateWithHours > 0
                    ? ` • ${dailySummary.missingRateWithHours} worked without rate set`
                    : ''}
                </p>
              </div>
            )}

            {activeDayMembers.length === 0 ? (
              <div className="rounded-xl bg-[#F2F6FA] border border-dashed border-[#D6E2EE] p-6 text-center text-xs text-[#1E3A5F]/75">
                No crew assigned to this job on {selectedDate}. Assign a crew above (or from the <strong>Crews</strong> tab) or add an individual worker below.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeDayMembers.map((m) => {
                  const w = workerById.get(m.worker_id)
                  const homeCrewName = homeCrewNameByWorker.get(m.worker_id)
                  const conflicts = otherJobsByWorkerOnDate.get(m.worker_id) || []
                  const isLead = m.is_acting_foreman || m.is_foreman
                  const isAbsent = m.attendance_status !== 'Assigned'
                  const snap = paySnapshots.find((s) => s.job_crew_day_member_id === m.id)
                  const effRateObj = canViewPayroll
                    ? getEffectiveRateForDate(payRates, m.worker_id, selectedDate)
                    : null
                  const effectiveRate =
                    snap?.hourly_rate_at_date !== null && snap?.hourly_rate_at_date !== undefined
                      ? Number(snap.hourly_rate_at_date)
                      : effRateObj?.hourly_rate !== null && effRateObj?.hourly_rate !== undefined
                      ? Number(effRateObj.hourly_rate)
                      : null
                  const rowPay =
                    effectiveRate !== null && m.actual_hours !== null
                      ? Number(m.actual_hours) * effectiveRate
                      : null

                  return (
                    <div
                      key={m.id}
                      className={`p-3.5 rounded-xl border space-y-2.5 ${
                        isAbsent
                          ? 'bg-amber-50/60 border-amber-300'
                          : isLead
                          ? 'bg-[#E6F0FC] border-[#1560BD]/40'
                          : 'bg-[#F2F6FA] border-[#D6E2EE]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-[#1E3A5F]">
                              {w?.full_name || 'Worker'}
                            </span>
                            {isLead && (
                              <span className="px-2 py-0.5 rounded-md bg-[#1560BD] text-white text-[10px] font-extrabold">
                                {m.is_acting_foreman ? 'Acting Foreman' : 'Foreman'}
                              </span>
                            )}
                            {homeCrewName && (
                              <span className="px-2 py-0.5 rounded-md bg-white border border-[#D6E2EE] text-[#1E3A5F]/80 text-[10px] font-bold">
                                Home: {homeCrewName}
                              </span>
                            )}
                            {conflicts.length > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-red-100 border border-red-300 text-red-800 text-[10px] font-extrabold inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Also on: {conflicts.join(', ')}
                              </span>
                            )}
                          </div>
                          {canViewPayroll && (
                            <p className="text-[11px] font-bold text-emerald-900">
                              Rate on {selectedDate}:{' '}
                              {effectiveRate !== null ? `${formatMoney(effectiveRate)}/hr` : 'Not set'}
                              {rowPay !== null ? ` • Earned: ${formatMoney(rowPay)}` : ''}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!isLead && !isAbsent && (
                            <button
                              type="button"
                              onClick={() => handleMakeActingForeman(m)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-white hover:bg-[#E6F0FC] border border-[#D6E2EE] text-[#1560BD] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <UserCog className="w-3.5 h-3.5" />
                              <span>Acting Foreman</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveDayMember(m.id)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-white hover:bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-bold uppercase text-[#1E3A5F]/70 mb-0.5">
                            Attendance Status
                          </label>
                          <select
                            value={m.attendance_status}
                            onChange={(e) =>
                              handleUpdateAttendance(m, e.target.value as AttendanceStatus)
                            }
                            className="w-full min-h-[40px] px-2.5 bg-white border border-[#D6E2EE] rounded-lg text-xs font-bold text-[#1E3A5F]"
                          >
                            {ATTENDANCE_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[10px] font-bold uppercase text-[#1E3A5F]/70 mb-0.5">
                            Actual Hours Worked
                          </label>
                          <input
                            type="number"
                            step="0.25"
                            min="0"
                            value={hoursDrafts[m.id] ?? ''}
                            onChange={(e) =>
                              setHoursDrafts((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            placeholder="Blank until worked"
                            className="w-full min-h-[40px] px-2.5 bg-white border border-[#D6E2EE] rounded-lg text-xs font-bold text-[#1E3A5F]"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <button
                            type="button"
                            disabled={savingMemberId === m.id}
                            onClick={() => handleSaveHours(m)}
                            className="w-full min-h-[40px] rounded-lg bg-[#1560BD] hover:bg-[#10468C] text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savingMemberId === m.id ? 'Saving...' : 'Save Hrs'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <form
              onSubmit={handleAddFloater}
              className="pt-3 border-t border-[#E6EEF6] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="sm:col-span-5">
                <label className={styles.label}>Add Helper / Floater</label>
                <select
                  value={floaterWorkerId}
                  onChange={(e) => {
                    const id = e.target.value
                    setFloaterWorkerId(id)
                    const w = workerById.get(id)
                    setFloaterRole(w?.role_title || '')
                  }}
                  className={styles.input}
                >
                  <option value="">-- Choose Worker --</option>
                  {activeWorkers.map((w) => {
                    const home = homeCrewNameByWorker.get(w.id)
                    const busy = otherJobsByWorkerOnDate.get(w.id)
                    return (
                      <option key={w.id} value={w.id}>
                        {w.full_name}
                        {home ? ` (Crew: ${home})` : ''}
                        {busy && busy.length > 0 ? ` ⚠ On ${busy[0]}` : ''}
                      </option>
                    )
                  })}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className={styles.label}>Role on This Job</label>
                <input
                  type="text"
                  value={floaterRole}
                  onChange={(e) => setFloaterRole(e.target.value)}
                  placeholder="Optional (e.g., Operator, Helper)"
                  className={styles.input}
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={!selectedJobId || !selectedDate}
                  className={`w-full ${styles.secondaryBtn}`}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add to Job</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
