'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import { ArrowRightLeft, CheckCircle2, Trash2, Users } from 'lucide-react'

interface CrewMemberOption {
  id: string
  full_name: string | null
  email: string | null
  job_title: string | null
  worker_classification: string | null
  employment_type: string | null
}

interface ActiveJobOption {
  id: string
  job_number: string | null
  title: string | null
  job_city: string | null
  job_state: string | null
  status: string
}

interface CrewAssignmentRow {
  id: string
  job_id: string
  profile_id: string
  assigned_role: string | null
}

export default function QuickCrewJobSwitcher() {
  const supabase = createClient()

  const [crew, setCrew] = useState<CrewMemberOption[]>([])
  const [jobs, setJobs] = useState<ActiveJobOption[]>([])
  const [assignments, setAssignments] = useState<CrewAssignmentRow[]>([])
  const [selectedCrewId, setSelectedCrewId] = useState('')
  const [selectedJobId, setSelectedJobId] = useState('')
  const [assignedRole, setAssignedRole] = useState('Crew Member')
  const [replaceExisting, setReplaceExisting] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const loadData = async () => {
    const [profRes, jobsRes, assignRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, email, job_title, worker_classification, employment_type, is_active, application_status')
        .order('full_name', { ascending: true }),
      supabase
        .from('jobs')
        .select('id, job_number, title, job_city, job_state, status')
        .neq('status', 'Completed')
        .order('created_at', { ascending: false }),
      supabase.from('job_crew_assignments').select('*'),
    ])

    const activeCrew = (profRes.data || []).filter(
      (p: {
        is_active?: boolean | null
        worker_classification?: string | null
        employment_type?: string | null
        application_status?: string | null
      }) => {
        const isApproved =
          !p.application_status || p.application_status === 'approved'
        const isInHouseWorker =
          p.employment_type === 'In_House' ||
          (p.worker_classification === 'W2_In_House' &&
            p.employment_type !== 'Subcontractor')
        return p.is_active !== false && isApproved && isInHouseWorker
      }
    ) as CrewMemberOption[]

    setCrew(activeCrew)
    const activeJobs = (jobsRes.data || []) as ActiveJobOption[]
    setJobs(activeJobs)
    if (assignRes.data) setAssignments(assignRes.data as CrewAssignmentRow[])

    if (activeCrew.length > 0 && !selectedCrewId) {
      setSelectedCrewId(activeCrew[0].id)
      setAssignedRole(activeCrew[0].job_title || 'Crew Member')
    }
    if (activeJobs.length > 0 && !selectedJobId) {
      setSelectedJobId(activeJobs[0].id)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleSwitchCrewToJob = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCrewId || !selectedJobId) {
      triggerErrorPopup('Select both a crew member and a target job.', 'Missing Selection')
      return
    }

    setSubmitting(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (replaceExisting) {
      await supabase
        .from('job_crew_assignments')
        .delete()
        .eq('profile_id', selectedCrewId)
    }

    const { error } = await supabase.from('job_crew_assignments').upsert(
      {
        job_id: selectedJobId,
        profile_id: selectedCrewId,
        assigned_role: assignedRole.trim() || 'Crew Member',
        assigned_by: user?.id || null,
      },
      { onConflict: 'job_id,profile_id' }
    )

    setSubmitting(false)

    if (error) {
      triggerErrorPopup(`Could not switch worker to job: ${error.message}`, 'Dispatch Error')
      return
    }

    const worker = crew.find((c) => c.id === selectedCrewId)
    const job = jobs.find((j) => j.id === selectedJobId)
    const jobLabel = job?.job_number ? `Job #${job.job_number}` : job?.title || 'selected job'

    triggerSuccessPopup(
      `${worker?.full_name || 'Worker'} switched to ${jobLabel}.`,
      'Crew Dispatched'
    )
    await loadData()
  }

  const handleRemoveAssignment = async (assignmentId: string) => {
    await supabase.from('job_crew_assignments').delete().eq('id', assignmentId)
    triggerSuccessPopup('Crew assignment removed.', 'Updated')
    await loadData()
  }

  return (
    <section className="bg-white border border-slate-200 border-t-4 border-t-blue-600 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
      <div>
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
          Fast Field Dispatch
        </span>
        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-blue-600" />
          <span>Switch In-House / Day-Rate Crew Across Jobs</span>
        </h3>
        <p className="text-xs text-slate-500">
          Move a crew member onto a different active job immediately or add them to an additional crew.
        </p>
      </div>

      <form onSubmit={handleSwitchCrewToJob} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Crew Member *
          </label>
          <select
            value={selectedCrewId}
            onChange={(e) => {
              const uid = e.target.value
              setSelectedCrewId(uid)
              const found = crew.find((c) => c.id === uid)
              if (found?.job_title) setAssignedRole(found.job_title)
            }}
            className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
          >
            {crew.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name || c.email} ({c.job_title || 'Crew'})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Target Active Job *
          </label>
          <select
            value={selectedJobId}
            onChange={(e) => setSelectedJobId(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
          >
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.job_number ? `Job #${j.job_number}` : j.title} —{' '}
                {[j.job_city, j.job_state].filter(Boolean).join(', ')}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Site Role
          </label>
          <input
            type="text"
            value={assignedRole}
            onChange={(e) => setAssignedRole(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900"
          />
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-2xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Moving...' : 'Switch Job'}</span>
          </button>
        </div>
      </form>

      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
        <input
          type="checkbox"
          checked={replaceExisting}
          onChange={(e) => setReplaceExisting(e.target.checked)}
          className="w-4 h-4 rounded border-slate-300 text-blue-600"
        />
        <span>Move worker off their previous job assignment when switching</span>
      </label>

      {assignments.length > 0 && (
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <p className="text-[11px] font-extrabold uppercase text-slate-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-blue-600" />
            <span>Active Crew-to-Job Assignments ({assignments.length})</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {assignments.map((a) => {
              const member = crew.find((c) => c.id === a.profile_id)
              const job = jobs.find((j) => j.id === a.job_id)
              if (!member || !job) return null
              return (
                <div
                  key={a.id}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-900 truncate">
                      {member.full_name || member.email}
                    </p>
                    <p className="text-[11px] text-blue-700 font-bold truncate">
                      → {job.job_number ? `Job #${job.job_number}` : job.title} ({a.assigned_role || 'Crew'})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAssignment(a.id)}
                    title="Remove from job"
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-white hover:bg-red-50 border border-slate-200 text-slate-500 hover:text-red-600 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
