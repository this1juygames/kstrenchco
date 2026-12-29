'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import {
  ATTENDANCE_STATUSES,
  formatJobLabel,
  getLocalDateString,
  type AttendanceStatus,
  type InHouseWorker,
  type JobCrewDay,
  type JobCrewDayMember,
  type JobSummary,
} from '@/types/in-house'
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Trash2,
  Users,
} from 'lucide-react'

const styles = {
  shell:
    'bg-[rgb(255,255,255)] border border-slate-200 rounded-2xl shadow-[0_6px_22px_rgba(30,58,95,0.06)] overflow-hidden',
  toggleBtn:
    'w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F2F6FA]/70 transition cursor-pointer',
  body: 'px-4 pb-4 pt-3 border-t border-[#E6EEF6] space-y-4',
  label: 'block text-[11px] font-bold uppercase tracking-wide text-[#1E3A5F] mb-1',
  input:
    'w-full min-h-[44px] px-3 py-2 bg-[#F2F6FA] border border-[#D6E2EE] rounded-xl text-xs font-semibold text-[#1E3A5F] focus:outline-none focus:border-[#1560BD] focus:bg-white transition',
  submitIdle: 'bg-[#1560BD] hover:bg-[#10468C] text-white shadow-xs',
  submitFlash: 'bg-emerald-500 text-white scale-[0.98]',
  rowCard:
    'px-3 py-2.5 rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] flex items-center justify-between gap-2 text-xs',
}

interface QuickCrewJobSwitcherProps {
  refreshKey?: number
  onChanged?: () => void
}

export default function QuickCrewJobSwitcher({
  refreshKey = 0,
  onChanged,
}: QuickCrewJobSwitcherProps) {
  const supabase = useMemo(() => createClient(), [])

  const [expanded, setExpanded] = useState(false)
  const [workDate, setWorkDate] = useState('')
  const [workers, setWorkers] = useState<InHouseWorker[]>([])
  const [jobs, setJobs] = useState<JobSummary[]>([])
  const [dayRows, setDayRows] = useState<JobCrewDay[]>([])
  const [dayMembers, setDayMembers] = useState<JobCrewDayMember[]>([])

  const [selectedWorkerId, setSelectedWorkerId] = useState('')
  const [selectedJobId, setSelectedJobId] = useState('')
  const [crewRole, setCrewRole] = useState('')
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceStatus>('Assigned')
  const [replaceSameDay, setReplaceSameDay] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [flashed, setFlashed] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setWorkDate(getLocalDateString())
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const loadData = useCallback(async (targetDate: string) => {
    if (!targetDate) return
    const [workersRes, jobsRes, daysRes] = await Promise.all([
      supabase
        .from('in_house_workers')
        .select('*')
        .eq('is_active', true)
        .order('full_name', { ascending: true }),
      supabase
        .from('jobs')
        .select('id, job_number, title, location, job_city, job_state, status')
        .or('status.is.null,status.neq.Completed')
        .order('created_at', { ascending: false }),
      supabase
        .from('job_crew_days')
        .select('*')
        .eq('work_date', targetDate),
    ])

    const activeWorkers = (workersRes.data || []) as InHouseWorker[]
    const activeJobs = (jobsRes.data || []) as JobSummary[]
    const days = (daysRes.data || []) as JobCrewDay[]

    setWorkers(activeWorkers)
    setJobs(activeJobs)
    setDayRows(days)

    if (days.length > 0) {
      const { data: memData } = await supabase
        .from('job_crew_day_members')
        .select('*')
        .in(
          'job_crew_day_id',
          days.map((d) => d.id)
        )
      setDayMembers((memData || []) as JobCrewDayMember[])
    } else {
      setDayMembers([])
    }

    setSelectedWorkerId((prev) => {
      if (prev && activeWorkers.some((w) => w.id === prev)) return prev
      const first = activeWorkers[0]
      if (first?.role_title) setCrewRole(first.role_title)
      return first?.id || ''
    })

    setSelectedJobId((prev) => {
      if (prev && activeJobs.some((j) => j.id === prev)) return prev
      return activeJobs[0]?.id || ''
    })
  }, [supabase])

  useEffect(() => {
    if (workDate) {
      loadData(workDate)
    }
  }, [workDate, refreshKey, loadData])

  const handleQuickAssign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedWorkerId || !selectedJobId || !workDate) {
      triggerErrorPopup(
        'Select a worker, job, and date first.',
        'Missing Selection'
      )
      return
    }

    const worker = workers.find((w) => w.id === selectedWorkerId)
    const job = jobs.find((j) => j.id === selectedJobId)
    if (!worker || !job) return

    setSubmitting(true)
    if (timerRef.current) clearTimeout(timerRef.current)
    setFlashed(true)
    timerRef.current = setTimeout(() => setFlashed(false), 220)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (replaceSameDay) {
      const otherDayIds = dayRows
        .filter((d) => d.job_id !== selectedJobId)
        .map((d) => d.id)
      if (otherDayIds.length > 0) {
        await supabase
          .from('job_crew_day_members')
          .delete()
          .eq('worker_id', selectedWorkerId)
          .in('job_crew_day_id', otherDayIds)
      }
    }

    const { data: dayRow, error: dayErr } = await supabase
      .from('job_crew_days')
      .upsert(
        {
          job_id: selectedJobId,
          work_date: workDate,
          created_by: user?.id || null,
        },
        { onConflict: 'job_id,work_date' }
      )
      .select('id')
      .single()

    if (dayErr || !dayRow) {
      setSubmitting(false)
      triggerErrorPopup(
        dayErr?.message || 'Could not assign worker to job.',
        'Assign Error'
      )
      return
    }

    const resolvedRole = crewRole.trim() || worker.role_title || 'Crew Member'
    const isForemanRole = resolvedRole.toLowerCase().includes('foreman')

    const { error: memErr } = await supabase
      .from('job_crew_day_members')
      .upsert(
        {
          job_crew_day_id: dayRow.id,
          worker_id: selectedWorkerId,
          crew_role: resolvedRole,
          is_foreman: isForemanRole,
          attendance_status: attendanceStatus,
          updated_by: user?.id || null,
        },
        { onConflict: 'job_crew_day_id,worker_id' }
      )

    setSubmitting(false)

    if (memErr) {
      triggerErrorPopup(memErr.message, 'Assign Error')
      return
    }

    triggerSuccessPopup(
      `${worker.full_name} set to ${attendanceStatus} on ${formatJobLabel(job)} (${workDate}).`,
      'Job Assignment Updated'
    )
    await loadData(workDate)
    onChanged?.()
  }

  const handleRemove = async (member: JobCrewDayMember) => {
    const { error } = await supabase
      .from('job_crew_day_members')
      .delete()
      .eq('id', member.id)
    if (error) {
      triggerErrorPopup(error.message, 'Remove Failed')
      return
    }
    triggerSuccessPopup('Removed worker from this job date.', 'Updated')
    await loadData(workDate)
    onChanged?.()
  }

  const dayMap = useMemo(() => {
    const m = new Map<string, JobCrewDay>()
    for (const d of dayRows) m.set(d.id, d)
    return m
  }, [dayRows])

  return (
    <section className={styles.shell}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className={styles.toggleBtn}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <ArrowRightLeft className="w-4 h-4 text-[#1560BD] shrink-0" />
          <span className="text-xs sm:text-sm font-extrabold text-[#1E3A5F]">
            <span className="text-sm sm:text-base font-extrabold text-slate-900">Quick Move One Worker</span>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#F2F6FA] border border-[#D6E2EE] text-[10px] font-extrabold text-[#1560BD]">
            {dayMembers.length} assigned{workDate ? ` • ${workDate}` : ''}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1560BD] shrink-0">
          <span>{expanded ? 'Hide' : 'Open'}</span>
          {expanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>

      {expanded && (
        <div className={styles.body}>
          <p className="text-xs text-[#1E3A5F]/75">
            Admin-only quick tool to move one worker onto a job for a date or mark Out Sick / Weather Delay without changing the permanent crew.
          </p>

          {workers.length === 0 ? (
            <div className="rounded-xl bg-[#F2F6FA] border border-dashed border-[#D6E2EE] p-4 text-xs text-[#1E3A5F]/80">
              Add your team inside the <strong>In-House Roster</strong> tab below first — then you can assign anyone right here.
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-xl bg-[#F2F6FA] border border-dashed border-[#D6E2EE] p-4 text-xs text-[#1E3A5F]/80">
              No open jobs found yet. Post a job in Admin Jobs to start assigning crews.
            </div>
          ) : (
            <>
              <form
                onSubmit={handleQuickAssign}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
              >
                <div className="lg:col-span-2">
                  <label className={styles.label}>Date</label>
                  <input
                    type="date"
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    className={styles.input}
                  />
                </div>

                <div className="lg:col-span-3">
                  <label className={styles.label}>Worker</label>
                  <select
                    value={selectedWorkerId}
                    onChange={(e) => {
                      const id = e.target.value
                      setSelectedWorkerId(id)
                      const found = workers.find((w) => w.id === id)
                      setCrewRole(found?.role_title || '')
                    }}
                    className={styles.input}
                  >
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.full_name}
                        {w.role_title ? ` (${w.role_title})` : ''}
                        {w.profile_id ? '' : ' • Admin-Only'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-3">
                  <label className={styles.label}>Target Job</label>
                  <select
                    value={selectedJobId}
                    onChange={(e) => setSelectedJobId(e.target.value)}
                    className={styles.input}
                  >
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {formatJobLabel(j)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className={styles.label}>Status</label>
                  <select
                    value={attendanceStatus}
                    onChange={(e) =>
                      setAttendanceStatus(e.target.value as AttendanceStatus)
                    }
                    className={styles.input}
                  >
                    {ATTENDANCE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`w-full min-h-[44px] px-4 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all duration-150 disabled:opacity-50 cursor-pointer ${
                      flashed ? styles.submitFlash : styles.submitIdle
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{submitting ? 'Assigning...' : 'Assign'}</span>
                  </button>
                </div>

                <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-center justify-center gap-3 text-center pt-0.5">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E3A5F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceSameDay}
                      onChange={(e) => setReplaceSameDay(e.target.checked)}
                      className="w-4 h-4 rounded border-[#D6E2EE] text-[#1560BD]"
                    />
                    <span>Move off other jobs on {workDate} only (keeps past dates intact)</span>
                  </label>

                  <input
                    type="text"
                    value={crewRole}
                    onChange={(e) => setCrewRole(e.target.value)}
                    placeholder="Optional site role (e.g., Acting Foreman)"
                    className="w-full sm:w-64 min-h-[38px] px-3 py-1.5 bg-[#F2F6FA] border border-[#D6E2EE] rounded-lg text-xs text-[#1E3A5F] focus:outline-none focus:border-[#1560BD]"
                  />
                </div>
              </form>

              {dayMembers.length > 0 && (
                <div className="pt-3 border-t border-[#E6EEF6] space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1E3A5F]/75 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#1560BD]" />
                    <span>
                      Assigned on {workDate} ({dayMembers.length})
                    </span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {dayMembers.map((m) => {
                      const w = workers.find((x) => x.id === m.worker_id)
                      const day = dayMap.get(m.job_crew_day_id)
                      const job = day ? jobs.find((j) => j.id === day.job_id) : undefined
                      if (!w || !job) return null
                      const isAbsent = m.attendance_status !== 'Assigned'
                      return (
                        <div key={m.id} className={styles.rowCard}>
                          <div className="min-w-0">
                            <p className="font-extrabold text-[#1E3A5F] truncate">
                              {w.full_name}
                            </p>
                            <p className="text-[11px] font-bold text-[#1560BD] truncate">
                              → {formatJobLabel(job)}
                              {m.crew_role ? ` (${m.crew_role})` : ''}
                            </p>
                            {isAbsent && (
                              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-amber-100 text-[#1E40AF] border border-slate-200 text-[10px] font-extrabold">
                                {m.attendance_status}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemove(m)}
                            title="Remove from this job date"
                            className="min-h-[34px] min-w-[34px] rounded-lg bg-white hover:bg-red-50 border border-[#D6E2EE] text-[#1E3A5F]/60 hover:text-red-600 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}
