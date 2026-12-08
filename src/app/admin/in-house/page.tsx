'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import DirectDepositPayrollPanel from '@/components/admin/DirectDepositPayrollPanel'
import {
  HardHat,
  Users,
  Briefcase,
  Search,
  UserPlus,
  Trash2,
  Save,
  Landmark,
  ShieldCheck,
  ArrowLeft,
  Calendar,
  Phone,
  Mail,
  CheckCircle2,
  X,
} from 'lucide-react'

interface EmployeeProfile {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
  job_title: string | null
  role: string | null
  employment_type: string | null
  org_id: string | null
  is_active: boolean
  can_view_payroll: boolean
}

interface JobSummary {
  id: string
  title: string
  job_number: string | null
  location: string | null
  job_city: string | null
  job_state: string | null
  status: string | null
}

interface CrewAssignmentRow {
  id: string
  job_id: string
  profile_id: string
  crew_role: string
  shift_date: string | null
  notes: string | null
}

const FIELD_TITLES = [
  'Foreman',
  'HDD Operator',
  'Locator',
  'Excavator / Trencher Operator',
  'Laborer / Crew Member',
  'CDL Driver',
  'Project Manager',
  'Admin / Office',
]

const CREW_DISPATCH_ROLES = [
  'Lead Foreman',
  'HDD Operator',
  'Locator',
  'Excavator / Trencher Operator',
  'Crew Member / Laborer',
  'CDL Driver',
]

export default function AdminInHouseTeamPage() {
  const router = useRouter()
  const supabase = createClient()

  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'roster' | 'dispatch' | 'payroll'>('roster')
  const [canViewPayroll, setCanViewPayroll] = useState(false)

  const [employees, setEmployees] = useState<EmployeeProfile[]>([])
  const [allProfiles, setAllProfiles] = useState<EmployeeProfile[]>([])
  const [jobs, setJobs] = useState<JobSummary[]>([])
  const [assignments, setAssignments] = useState<CrewAssignmentRow[]>([])

  // Roster filters & modal
  const [searchQuery, setSearchQuery] = useState('')
  const [titleFilter, setTitleFilter] = useState('ALL')
  const [showInactive, setShowInactive] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState<EmployeeProfile | null>(null)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editTitle, setEditTitle] = useState('Crew Member / Laborer')
  const [editRole, setEditRole] = useState('Subcontractor')
  const [editActive, setEditActive] = useState(true)
  const [savingEmployee, setSavingEmployee] = useState(false)

  // Convert existing user profile to In-House modal
  const [showAddModal, setShowAddModal] = useState(false)
  const [promoteProfileId, setPromoteProfileId] = useState('')
  const [promoteTitle, setPromoteTitle] = useState('Foreman')

  // Dynamic Crew Dispatch controls
  const [selectedJobId, setSelectedJobId] = useState('')
  const [assignProfileId, setAssignProfileId] = useState('')
  const [assignCrewRole, setAssignCrewRole] = useState('Lead Foreman')
  const [assignShiftDate, setAssignShiftDate] = useState(
    () => new Date().toISOString().split('T')[0]
  )
  const [assignNotes, setAssignNotes] = useState('')
  const [savingAssignment, setSavingAssignment] = useState(false)

  const loadData = async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }

    const [{ data: myProf }, { data: allowRow }] = await Promise.all([
      supabase
        .from('profiles')
        .select('role, can_view_payroll')
        .eq('id', user.id)
        .maybeSingle(),
      user.email
        ? supabase
            .from('payroll_authorized_emails')
            .select('email')
            .ilike('email', user.email)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    if (myProf?.role !== 'Admin' && myProf?.role !== 'Internal_Admin') {
      router.push('/dashboard')
      return
    }

    setCanViewPayroll(Boolean(myProf?.can_view_payroll || allowRow?.email))

    const [profilesRes, orgsRes, jobsRes, crewRes] = await Promise.all([
      supabase.from('profiles').select('*').order('full_name', { ascending: true }),
      supabase.from('organizations').select('id, company_type'),
      supabase
        .from('jobs')
        .select('id, title, job_number, location, job_city, job_state, status')
        .order('created_at', { ascending: false }),
      supabase
        .from('job_crew_assignments')
        .select('*')
        .order('created_at', { ascending: true }),
    ])

    const inHouseOrgIds = new Set(
      (orgsRes.data || [])
        .filter((o: { id: string; company_type: string }) => o.company_type === 'In_House')
        .map((o: { id: string }) => o.id)
    )

    const profList = (profilesRes.data || []) as EmployeeProfile[]
    setAllProfiles(profList)

    const inHouseList = profList.filter(
      (p) =>
        p.employment_type === 'In_House' ||
        (p.org_id && inHouseOrgIds.has(p.org_id)) ||
        p.role === 'Admin' ||
        p.role === 'Internal_Admin'
    )
    setEmployees(inHouseList)

    const jobList = (jobsRes.data || []) as JobSummary[]
    setJobs(jobList)
    if (jobList.length > 0 && !selectedJobId) {
      setSelectedJobId(jobList[0].id)
    }

    if (crewRes.data) {
      setAssignments(crewRes.data as CrewAssignmentRow[])
    }

    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [])

  const openEmployeeEditor = (emp: EmployeeProfile) => {
    setEditingEmployee(emp)
    setEditName(emp.full_name || '')
    setEditPhone(emp.phone || '')
    setEditTitle(emp.job_title || 'Crew Member / Laborer')
    setEditRole(emp.role || 'Subcontractor')
    setEditActive(emp.is_active !== false)
  }

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingEmployee) return
    setSavingEmployee(true)

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: editName.trim() || editingEmployee.full_name,
        phone: editPhone.trim() || null,
        job_title: editTitle,
        role: editRole,
        employment_type: 'In_House',
        is_active: editActive,
      })
      .eq('id', editingEmployee.id)

    setSavingEmployee(false)

    if (error) {
      triggerErrorPopup(`Could not save employee profile: ${error.message}`, 'Save Failed')
      return
    }

    setEditingEmployee(null)
    await loadData()
    triggerSuccessPopup(
      `Updated ${editName.trim() || 'employee'}'s individual profile.`,
      'Employee Saved'
    )
  }

  const handlePromoteToInHouse = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!promoteProfileId) {
      triggerErrorPopup('Select a user account to add to the In-House Team.', 'Selection Required')
      return
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        employment_type: 'In_House',
        job_title: promoteTitle,
        is_active: true,
      })
      .eq('id', promoteProfileId)

    if (error) {
      triggerErrorPopup(`Could not add to In-House Team: ${error.message}`, 'Action Failed')
      return
    }

    setShowAddModal(false)
    setPromoteProfileId('')
    await loadData()
    triggerSuccessPopup(
      'User added to the K.S. Trenchco In-House Team directory!',
      'Team Member Added'
    )
  }

  const handleAssignCrewMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedJobId || !assignProfileId) {
      triggerErrorPopup('Select both a job and a team member to assign.', 'Missing Selection')
      return
    }

    setSavingAssignment(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { error } = await supabase.from('job_crew_assignments').upsert(
      {
        job_id: selectedJobId,
        profile_id: assignProfileId,
        crew_role: assignCrewRole,
        shift_date: assignShiftDate || null,
        notes: assignNotes.trim() || null,
        assigned_by: user?.id || null,
      },
      { onConflict: 'job_id,profile_id' }
    )

    setSavingAssignment(false)

    if (error) {
      triggerErrorPopup(`Could not assign crew member: ${error.message}`, 'Dispatch Error')
      return
    }

    const emp = employees.find((item) => item.id === assignProfileId)
    setAssignProfileId('')
    setAssignNotes('')
    await loadData()
    triggerSuccessPopup(
      `Assigned ${emp?.full_name || 'team member'} as ${assignCrewRole}.`,
      'Crew Dispatched'
    )
  }

  const handleRemoveCrewAssignment = async (assignmentId: string) => {
    const { error } = await supabase
      .from('job_crew_assignments')
      .delete()
      .eq('id', assignmentId)

    if (error) {
      triggerErrorPopup(`Could not remove crew member: ${error.message}`, 'Remove Failed')
      return
    }

    setAssignments((prev) => prev.filter((a) => a.id !== assignmentId))
    triggerSuccessPopup('Removed worker from this job crew.', 'Crew Updated')
  }

  const visibleEmployees = employees.filter((emp) => {
    if (!showInactive && emp.is_active === false) return false
    if (titleFilter !== 'ALL' && emp.job_title !== titleFilter) return false
    const q = searchQuery.toLowerCase().trim()
    if (!q) return true
    return (
      (emp.full_name || '').toLowerCase().includes(q) ||
      (emp.email || '').toLowerCase().includes(q) ||
      (emp.phone || '').toLowerCase().includes(q) ||
      (emp.job_title || '').toLowerCase().includes(q)
    )
  })

  const activeJob = jobs.find((j) => j.id === selectedJobId) || null
  const activeJobCrew = assignments.filter((a) => a.job_id === selectedJobId)
  const nonInHouseProfiles = allProfiles.filter(
    (p) => !employees.some((emp) => emp.id === p.id)
  )

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-600 rounded-lg text-white">
              <HardHat className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 text-sm sm:text-base">
                K.S. Trenchco Admin • In-House Team &amp; Dynamic Crews
              </h1>
              <p className="text-[11px] text-slate-500">
                Individual Employee Profiles, Floating Job Crews{canViewPayroll ? ' & Kathy/Kyle Payroll Vault' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/admin/subcontractors')}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Subcontractors</span>
            </button>
            <button
              type="button"
              onClick={() => router.push('/admin/jobs')}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
            >
              <Briefcase className="w-3.5 h-3.5 text-blue-600" />
              <span>Jobs &amp; Reports</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <UserPlus className="w-4 h-4 text-amber-300" />
              <span>Add In-House Member</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-5 space-y-5">
        {/* TOP MODE TABS */}
        <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab('roster')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 transition ${
              activeTab === 'roster'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4 text-amber-400" />
            <span>In-House Roster ({employees.filter((e) => e.is_active !== false).length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('dispatch')}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 transition ${
              activeTab === 'dispatch'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Briefcase className="w-4 h-4 text-blue-400" />
            <span>Dynamic Job Crew Builder ({assignments.length})</span>
          </button>

          {canViewPayroll && (
            <button
              type="button"
              onClick={() => setActiveTab('payroll')}
              className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-2 transition ${
                activeTab === 'payroll'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
              }`}
            >
              <Landmark className="w-4 h-4" />
              <span>Direct Deposit Vault (Kathy &amp; Kyle)</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
            Loading K.S. Trenchco In-House Team...
          </div>
        ) : activeTab === 'roster' ? (
          /* TAB 1: INDIVIDUAL IN-HOUSE ROSTER */
          <div className="space-y-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, phone, email, or role..."
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <select
                value={titleFilter}
                onChange={(e) => setTitleFilter(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value="ALL">All Field Roles / Titles</option>
                {FIELD_TITLES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer px-2">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>Show Inactive / Former Staff</span>
              </label>
            </div>

            {visibleEmployees.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-xl border border-slate-200 space-y-2">
                <p className="text-sm font-extrabold text-slate-900">
                  No In-House team members match this filter
                </p>
                <p className="text-xs text-slate-500">
                  Click &ldquo;Add In-House Member&rdquo; above to assign any registered worker to the K.S. Trenchco in-house roster.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleEmployees.map((emp) => {
                  const empJobs = assignments.filter((a) => a.profile_id === emp.id)
                  return (
                    <div
                      key={emp.id}
                      className="bg-white border border-slate-200 border-t-4 border-t-blue-600 rounded-xl p-4 shadow-2xs flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-slate-900">
                              {emp.full_name || 'Unnamed Employee'}
                            </h3>
                            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[11px] font-extrabold">
                              {emp.job_title || 'Crew Member'}
                            </span>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                              emp.is_active !== false
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {emp.is_active !== false ? 'Active' : 'Inactive'}
                          </span>
                        </div>

                        <div className="space-y-1 text-xs text-slate-600 pt-1">
                          {emp.phone && (
                            <p className="flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              <span>{emp.phone}</span>
                            </p>
                          )}
                          {emp.email && (
                            <p className="flex items-center gap-1.5 truncate">
                              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{emp.email}</span>
                            </p>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100">
                          <p className="text-[11px] font-bold text-slate-500 uppercase mb-1">
                            Active Job Assignments ({empJobs.length})
                          </p>
                          {empJobs.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                              Floating / Available for dispatch
                            </p>
                          ) : (
                            <div className="space-y-1">
                              {empJobs.map((a) => {
                                const j = jobs.find((item) => item.id === a.job_id)
                                return (
                                  <div
                                    key={a.id}
                                    className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-950 flex items-center justify-between gap-1"
                                  >
                                    <span className="truncate">
                                      {j?.title || 'Job'} ({a.crew_role})
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => openEmployeeEditor(emp)}
                          className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-800"
                        >
                          Edit Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAssignProfileId(emp.id)
                            setAssignCrewRole(
                              emp.job_title === 'Foreman' ? 'Lead Foreman' : 'Crew Member / Laborer'
                            )
                            setActiveTab('dispatch')
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold"
                        >
                          Assign Job
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'dispatch' ? (
          /* TAB 2: DYNAMIC JOB CREW DISPATCH */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white border border-slate-200 border-t-4 border-t-amber-400 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Assign Foreman &amp; Floating Crew
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Build or swap a job&apos;s crew on the fly—workers aren&apos;t locked into rigid static crews.
                </p>
              </div>

              <form onSubmit={handleAssignCrewMember} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    1. Select Target Job *
                  </label>
                  <select
                    value={selectedJobId}
                    onChange={(e) => setSelectedJobId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.job_number ? `#${j.job_number} — ` : ''}
                        {j.title} ({j.job_city || j.location || 'SC'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    2. Select Employee / Foreman *
                  </label>
                  <select
                    value={assignProfileId}
                    onChange={(e) => setAssignProfileId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    <option value="">-- Choose In-House Team Member --</option>
                    {employees
                      .filter((e) => e.is_active !== false)
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.full_name || emp.email} ({emp.job_title || 'Crew Member'})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      3. Role on This Job *
                    </label>
                    <select
                      value={assignCrewRole}
                      onChange={(e) => setAssignCrewRole(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      {CREW_DISPATCH_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Shift / Start Date
                    </label>
                    <input
                      type="date"
                      value={assignShiftDate}
                      onChange={(e) => setAssignShiftDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dispatch Notes (Rig #, Meet Time, etc.)
                  </label>
                  <input
                    type="text"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    placeholder="e.g., Ditch Witch JT25 • Meet yard at 6:30 AM"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingAssignment}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4 text-amber-300" />
                  <span>
                    {savingAssignment ? 'Assigning to Crew...' : 'Assign to Job Crew'}
                  </span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 border-t-4 border-t-blue-600 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-600">
                    Active Job Crew Lineup
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {activeJob
                      ? `${activeJob.job_number ? `#${activeJob.job_number} — ` : ''}${activeJob.title}`
                      : 'Select a Job'}
                  </h3>
                  {activeJob && (
                    <p className="text-xs text-slate-500">
                      {activeJob.location ||
                        [activeJob.job_city, activeJob.job_state].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>
                <span className="px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-extrabold">
                  {activeJobCrew.length} Assigned
                </span>
              </div>

              {activeJobCrew.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                  No individual crew members are assigned to this job yet. Use the form on the left to assign a Lead Foreman and crew members.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeJobCrew.map((member) => {
                    const emp = employees.find((e) => e.id === member.profile_id)
                    const isLead = member.crew_role.toLowerCase().includes('foreman')
                    return (
                      <div
                        key={member.id}
                        className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                          isLead
                            ? 'bg-amber-50/70 border-amber-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900">
                              {emp?.full_name || emp?.email || 'Crew Member'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                                isLead
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {member.crew_role}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            {emp?.phone && <span>{emp.phone}</span>}
                            {member.shift_date && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                {member.shift_date}
                              </span>
                            )}
                          </div>
                          {member.notes && (
                            <p className="text-[11px] text-slate-500 italic">
                              {member.notes}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveCrewAssignment(member.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-red-700 text-xs font-extrabold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* TAB 3: KATHY & KYLE-ONLY DIRECT DEPOSIT PAYROLL VAULT */
          <DirectDepositPayrollPanel />
        )}
      </main>

      {/* EDIT INDIVIDUAL EMPLOYEE MODAL */}
      {editingEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                Edit In-House Employee Profile
              </h3>
              <button
                type="button"
                onClick={() => setEditingEmployee(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mobile Phone
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="(803) 555-0144"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Field Title / Primary Role
                </label>
                <select
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900"
                >
                  {FIELD_TITLES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Portal Access Level
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900"
                >
                  <option value="Subcontractor">Field Crew / Foreman (Standard Access)</option>
                  <option value="Admin">Admin / Dispatch Access</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>Active Employee (available for job crew dispatch)</span>
              </label>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEmployee(null)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEmployee}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4 text-amber-300" />
                  <span>{savingEmployee ? 'Saving...' : 'Save Employee Profile'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / PROMOTE REGISTERED ACCOUNT TO IN-HOUSE TEAM MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                Add Registered User to In-House Team
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Have the employee sign up on the portal login screen first, then select their account below to tag them as K.S. Trenchco In-House Staff.
            </p>

            <form onSubmit={handlePromoteToInHouse} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Select Registered User *
                </label>
                <select
                  value={promoteProfileId}
                  onChange={(e) => setPromoteProfileId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
                >
                  <option value="">-- Select User Account --</option>
                  {nonInHouseProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name || 'Unnamed'} ({p.email || p.id.slice(0, 8)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Field Title / Role *
                </label>
                <select
                  value={promoteTitle}
                  onChange={(e) => setPromoteTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
                >
                  {FIELD_TITLES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-300" />
                  <span>Add to In-House Team</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
