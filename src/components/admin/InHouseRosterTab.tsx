'use client'

import { useMemo, useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  triggerErrorPopup,
  triggerSuccessPopup,
} from '@/components/ui/FeedbackPopupProvider'
import {
  FIELD_ROLES,
  PAID_BY_OPTIONS,
  PHONE_LABELS,
  WORKER_TYPES,
  formatMoney,
  formatWorkerAddress,
  getLatestHourlyRate,
  getLatestPaidBy,
  getLocalDateString,
  parseBulkRosterText,
  splitFullName,
  type InHouseCrew,
  type InHouseCrewMember,
  type InHouseWorker,
  type InHouseWorkerPayRate,
  type ProfileOption,
  type WorkerPhone,
  type WorkerType,
} from '@/types/in-house'
import {
  Search,
  UserPlus,
  Upload,
  Phone,
  MapPin,
  Mail,
  X,
  Save,
  Plus,
  Trash2,
  Link2,
  Calendar,
  DollarSign,
  History,
  ChevronDown,
  ChevronUp,
  UserCheck,
} from 'lucide-react'

const styles = {
  filterBar:
    'bg-[rgb(255,255,255)] border border-slate-200 rounded-2xl p-4 shadow-[0_6px_22px_rgba(30,58,95,0.06)] space-y-3',
  card:
    'bg-[rgb(255,255,255)] border border-slate-200 rounded-2xl p-4 shadow-[0_6px_22px_rgba(30,58,95,0.07)] flex flex-col justify-between gap-4',
  label: 'block text-[11px] font-bold uppercase tracking-wide text-[#1E3A5F] mb-1',
  input:
    'w-full min-h-[44px] px-3 py-2 bg-[#F2F6FA] border border-[#D6E2EE] rounded-xl text-xs sm:text-sm text-[#1E3A5F] placeholder-[#1E3A5F]/40 focus:outline-none focus:border-[#1560BD] focus:bg-white transition',
  primaryBtn:
    'min-h-[42px] px-4 py-2 rounded-xl bg-[#1560BD] hover:bg-[#10468C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50',
  secondaryBtn:
    'min-h-[42px] px-4 py-2 rounded-xl bg-[#F2F6FA] hover:bg-[#E6EEF6] border border-[#D6E2EE] text-[#1560BD] text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50',
  modalOverlay:
    'fixed inset-0 z-50 bg-[#1E3A5F]/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4',
  modalSheet:
    'w-full max-w-2xl max-h-[92vh] bg-[rgb(255,255,255)] rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden',
  modalHeader:
    'px-5 py-4 bg-[#1560BD] text-white flex items-center justify-between shrink-0',
}

interface InHouseRosterTabProps {
  workers: InHouseWorker[]
  payRates: InHouseWorkerPayRate[]
  crews: InHouseCrew[]
  crewMembers: InHouseCrewMember[]
  profiles: ProfileOption[]
  canViewPayroll: boolean
  onRefresh: () => Promise<void>
  onOpenScheduleForWorker: (workerId: string) => void
}

export default function InHouseRosterTab({
  workers,
  payRates,
  crews,
  crewMembers,
  profiles,
  canViewPayroll,
  onRefresh,
  onOpenScheduleForWorker,
}: InHouseRosterTabProps) {
  const supabase = useMemo(() => createClient(), [])

  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [crewFilter, setCrewFilter] = useState('ALL')
  const [loginFilter, setLoginFilter] = useState<'ALL' | 'ADMIN_ONLY' | 'LINKED'>('ALL')
  const [showInactive, setShowInactive] = useState(false)

  const [canTerminateWorker, setCanTerminateWorker] = useState(false)
  const [terminatingId, setTerminatingId] = useState<string | null>(null)
  const [showTerminateBar, setShowTerminateBar] = useState(false)
  const [terminateReason, setTerminateReason] = useState('')

  useEffect(() => {
    let active = true
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || !active) return
      const { data: prof } = await supabase
        .from('profiles')
        .select('full_name, email, is_super_admin')
        .eq('id', user.id)
        .single()
      if (!active || !prof) return
      const checkStr = `${prof.full_name || ''} ${prof.email || ''}`.toLowerCase()
      const allowed =
        Boolean(prof.is_super_admin) ||
        checkStr.includes('kathy') ||
        checkStr.includes('destiney') ||
        checkStr.includes('destiny') ||
        checkStr.includes('kyle')
      setCanTerminateWorker(allowed)
    })()
    return () => { active = false }
  }, [supabase])

  const getTerminationInfo = (notesText: string | null | undefined) => {
    if (!notesText) return null
    const matches = Array.from(notesText.matchAll(/\[TERMINATED\s+(\d{4}-\d{2}-\d{2})\]\s*(.*)/gi))
    if (matches.length === 0) return null
    const last = matches[matches.length - 1]
    const dateStr = last[1]
    const reason = (last[2] || '').trim() || 'No reason recorded'
    const termDate = new Date(dateStr + 'T00:00:00Z')
    const deleteDate = new Date(termDate.getTime() + 180 * 24 * 60 * 60 * 1000)
    const daysLeft = Math.max(0, Math.ceil((deleteDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
    return {
      date: dateStr,
      reason,
      deleteDate: deleteDate.toISOString().slice(0, 10),
      daysLeft,
    }
  }

  const handleToggleActiveWorker = async (
    w: typeof workers[number],
    nextActive: boolean,
    reason?: string
  ) => {
    setTerminatingId(w.id)
    const today = new Date().toISOString().slice(0, 10)
    const cleanReason = (reason || '').trim()
    const appendedNote = nextActive
      ? `[REACTIVATED ${today}]${cleanReason ? ` ${cleanReason}` : ''}`
      : `[TERMINATED ${today}]${cleanReason ? ` ${cleanReason}` : ' No reason recorded'}`
    const nextNotes = w.notes ? `${w.notes}\n${appendedNote}` : appendedNote

    const { error } = await supabase
      .from('in_house_workers')
      .update({ is_active: nextActive, notes: nextNotes })
      .eq('id', w.id)

    if (error) {
      triggerErrorPopup(error.message, nextActive ? 'Reactivate Failed' : 'Terminate Failed')
      setTerminatingId(null)
      return
    }

    if (w.profile_id) {
      await supabase
        .from('profiles')
        .update({ is_active: nextActive })
        .eq('id', w.profile_id)
    }

    setTerminatingId(null)
    setShowTerminateBar(false)
    setTerminateReason('')
    setIsActive(nextActive)
    setNotes(nextNotes)
    await onRefresh()
  }
  const [showLegacyProfiles, setShowLegacyProfiles] = useState(false)

  const [editorOpen, setEditorOpen] = useState(false)
  const [editingWorker, setEditingWorker] = useState<InHouseWorker | null>(null)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [primaryPhone, setPrimaryPhone] = useState('')
  const [extraPhones, setExtraPhones] = useState<WorkerPhone[]>([])
  const [streetAddress, setStreetAddress] = useState('')
  const [city, setCity] = useState('')
  const [stateCode, setStateCode] = useState('')
  const [zip, setZip] = useState('')
  const [email, setEmail] = useState('')
  const [roleTitle, setRoleTitle] = useState('')
  const [workerType, setWorkerType] = useState<WorkerType>('TBD')
  const [paidByInput, setPaidByInput] = useState('')
  const [profileId, setProfileId] = useState('')
  const [portalAccessRole, setPortalAccessRole] = useState('Field_Crew')
  const [initialCrewId, setInitialCrewId] = useState('')
  const [selectedCrewId, setSelectedCrewId] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [notes, setNotes] = useState('')
  const [externalPayrollId, setExternalPayrollId] = useState('')
  const [quickbooksRefId, setQuickbooksRefId] = useState('')
  const [hourlyRateInput, setHourlyRateInput] = useState('')
  const [rateEffectiveDate, setRateEffectiveDate] = useState('')
  const [rateNotes, setRateNotes] = useState('')
  const [showFutureIds, setShowFutureIds] = useState(false)
  const [saving, setSaving] = useState(false)

  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [importingBulk, setImportingBulk] = useState(false)

  const parsedBulkRows = useMemo(() => parseBulkRosterText(bulkText), [bulkText])

  const linkedProfileIds = useMemo(
    () => new Set(workers.map((w) => w.profile_id).filter(Boolean) as string[]),
    [workers]
  )

  const unlinkedInHouseProfiles = useMemo(
    () =>
      profiles.filter((p) => {
        if (linkedProfileIds.has(p.id)) return false
        const isApproved = !p.application_status || p.application_status === 'approved'
        if (!isApproved) return false
        return (
          p.employment_type === 'In_House' ||
          p.role === 'Admin' ||
          p.role === 'Internal_Admin'
        )
      }),
    [profiles, linkedProfileIds]
  )

  const workerCrewsMap = useMemo(() => {
    const map = new Map<string, { crew: InHouseCrew; isForeman: boolean }[]>()
    for (const cm of crewMembers) {
      const crew = crews.find((c) => c.id === cm.crew_id)
      if (!crew) continue
      const existing = map.get(cm.worker_id) || []
      existing.push({ crew, isForeman: cm.is_foreman })
      map.set(cm.worker_id, existing)
    }
    return map
  }, [crews, crewMembers])

  const openAddModal = () => {
    setEditingWorker(null)
    setFirstName('')
    setLastName('')
    setPrimaryPhone('')
    setExtraPhones([])
    setStreetAddress('')
    setCity('')
    setStateCode('')
    setZip('')
    setEmail('')
    setRoleTitle('')
    setWorkerType('TBD')
    setPaidByInput('')
    setProfileId('')
    setPortalAccessRole('Field_Crew')
    setInitialCrewId('')
    setSelectedCrewId('')
    setIsActive(true)
    setNotes('')
    setExternalPayrollId('')
    setQuickbooksRefId('')
    setHourlyRateInput('')
    setRateEffectiveDate(getLocalDateString())
    setRateNotes('')
    setShowFutureIds(false)
    setEditorOpen(true)
  }

  const openEditModal = (worker: InHouseWorker) => {
    setEditingWorker(worker)
    const fallbackSplit = splitFullName(worker.full_name)
    setFirstName(worker.first_name?.trim() || fallbackSplit.first_name)
    setLastName(worker.last_name?.trim() || fallbackSplit.last_name)

    const primaryIdx = worker.phone_numbers.findIndex(
      (p) => p.label.toLowerCase() === 'primary cell'
    )
    if (primaryIdx >= 0) {
      setPrimaryPhone(worker.phone_numbers[primaryIdx].number)
      setExtraPhones(
        worker.phone_numbers
          .filter((_, idx) => idx !== primaryIdx)
          .map((p) => ({ ...p }))
      )
    } else if (worker.phone_numbers.length > 0) {
      setPrimaryPhone(worker.phone_numbers[0].number)
      setExtraPhones(worker.phone_numbers.slice(1).map((p) => ({ ...p })))
    } else {
      setPrimaryPhone('')
      setExtraPhones([])
    }

    setStreetAddress(worker.street_address || '')
    setCity(worker.city || '')
    setStateCode(worker.state || '')
    setZip(worker.zip || '')
    setEmail(worker.email || '')
    setRoleTitle(worker.role_title || '')
    setWorkerType(worker.worker_type || 'TBD')
    setProfileId(worker.profile_id || '')

    const linkedProfile = profiles.find((p) => p.id === worker.profile_id)
    setPortalAccessRole(linkedProfile?.role || 'Field_Crew')

    const assignedCrew = crewMembers.find((cm) => cm.worker_id === worker.id)
    const assignedId = assignedCrew?.crew_id || ''
    setInitialCrewId(assignedId)
    setSelectedCrewId(assignedId)

    setIsActive(worker.is_active)
    setNotes(worker.notes || '')
    setExternalPayrollId(worker.external_payroll_id || '')
    setQuickbooksRefId(worker.quickbooks_ref_id || '')

    const latestRate = getLatestHourlyRate(payRates, worker.id)
    setHourlyRateInput(
      latestRate && latestRate.hourly_rate !== null
        ? String(latestRate.hourly_rate)
        : ''
    )
    setPaidByInput(getLatestPaidBy(payRates, worker.id) || '')
    setRateEffectiveDate(getLocalDateString())
    setRateNotes('')
    setShowFutureIds(false)
    setEditorOpen(true)
  }

  const handleImportProfileToRoster = async (p: ProfileOption) => {
    const parts = splitFullName(p.full_name || p.email || '')
    const combinedName = [parts.first_name, parts.last_name].filter(Boolean).join(' ')
    const initialPhones: WorkerPhone[] = p.phone?.trim()
      ? [{ label: 'Primary Cell', number: p.phone.trim() }]
      : []
    const { error } = await supabase.from('in_house_workers').insert({
      first_name: parts.first_name || p.email || 'Member',
      last_name: parts.last_name || null,
      full_name: combinedName || p.email || 'Unnamed Team Member',
      email: p.email || null,
      phone_numbers: initialPhones,
      role_title: p.job_title || null,
      worker_type: 'TBD',
      profile_id: p.id,
      is_active: p.is_active !== false,
    })
    if (error) {
      triggerErrorPopup(error.message, 'Import Failed')
      return
    }
    triggerSuccessPopup(
      `${combinedName || p.email} added to In-House Roster.`,
      'Imported'
    )
    await onRefresh()
  }

  const handleSaveWorker = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanFirst = firstName.trim()
    const cleanLast = lastName.trim()
    if (!cleanFirst) {
      triggerErrorPopup('Enter at least a first name to create or save this profile.', 'First Name Required')
      return
    }

    const combinedFullName = [cleanFirst, cleanLast].filter(Boolean).join(' ')
    const cleanedPhones: WorkerPhone[] = []
    if (primaryPhone.trim()) {
      cleanedPhones.push({ label: 'Primary Cell', number: primaryPhone.trim() })
    }
    for (const p of extraPhones) {
      if (p.number.trim()) {
        cleanedPhones.push({
          label: p.label.trim() || 'Secondary',
          number: p.number.trim(),
        })
      }
    }

    const workerPayload: Record<string, unknown> = {
      first_name: cleanFirst,
      last_name: cleanLast || null,
      full_name: combinedFullName,
      street_address: streetAddress.trim() || null,
      city: city.trim() || null,
      state: stateCode.trim() ? stateCode.trim().toUpperCase() : null,
      zip: zip.trim() || null,
      phone_numbers: cleanedPhones,
      email: email.trim() || null,
      role_title: roleTitle.trim() || null,
      profile_id: profileId || null,
      is_active: isActive,
      notes: notes.trim() || null,
    }

    if (canViewPayroll) {
      workerPayload.worker_type = workerType
      workerPayload.external_payroll_id = externalPayrollId.trim() || null
      workerPayload.quickbooks_ref_id = quickbooksRefId.trim() || null
    }

    setSaving(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    let targetWorkerId = editingWorker?.id || ''

    if (editingWorker) {
      const { error } = await supabase
        .from('in_house_workers')
        .update(workerPayload)
        .eq('id', editingWorker.id)
      if (error) {
        setSaving(false)
        triggerErrorPopup(error.message, 'Save Failed')
        return
      }
    } else {
      const { data: inserted, error } = await supabase
        .from('in_house_workers')
        .insert({
          ...workerPayload,
          worker_type: canViewPayroll ? workerType : 'TBD',
          created_by: user?.id || null,
        })
        .select('id')
        .single()
      if (error || !inserted) {
        setSaving(false)
        triggerErrorPopup(error?.message || 'Could not create worker profile.', 'Save Failed')
        return
      }
      targetWorkerId = inserted.id
    }

    if (canViewPayroll && targetWorkerId) {
      const trimmedRate = hourlyRateInput.trim()
      const trimmedPaidBy = paidByInput.trim() || null
      const effDate = rateEffectiveDate || getLocalDateString()
      const existingOnDate = payRates.find(
        (r) => r.worker_id === targetWorkerId && r.effective_date === effDate
      )

      if (trimmedRate !== '') {
        const numericRate = Number(trimmedRate)
        if (Number.isNaN(numericRate) || numericRate < 0) {
          setSaving(false)
          triggerErrorPopup('Hourly rate must be a valid non-negative number.', 'Invalid Rate')
          return
        }
        const { error: rateErr } = await supabase
          .from('in_house_worker_pay_rates')
          .upsert(
            {
              worker_id: targetWorkerId,
              hourly_rate: numericRate,
              paid_by: trimmedPaidBy,
              effective_date: effDate,
              notes: rateNotes.trim() || null,
              updated_by: user?.id || null,
            },
            { onConflict: 'worker_id,effective_date' }
          )
        if (rateErr) {
          setSaving(false)
          triggerErrorPopup(`Profile saved, but pay update failed: ${rateErr.message}`, 'Pay Update Error')
          return
        }
      } else if (trimmedPaidBy || existingOnDate) {
        const { error: metaErr } = await supabase
          .from('in_house_worker_pay_rates')
          .upsert(
            {
              worker_id: targetWorkerId,
              hourly_rate: null,
              paid_by: trimmedPaidBy,
              effective_date: effDate,
              notes: rateNotes.trim() || existingOnDate?.notes || null,
              updated_by: user?.id || null,
            },
            { onConflict: 'worker_id,effective_date' }
          )
        if (metaErr) {
          setSaving(false)
          triggerErrorPopup(`Profile saved, but pay group update failed: ${metaErr.message}`, 'Pay Update Error')
          return
        }
      }
    }

    if (targetWorkerId && selectedCrewId !== initialCrewId) {
      if (initialCrewId) {
        await supabase
          .from('in_house_crew_members')
          .delete()
          .eq('crew_id', initialCrewId)
          .eq('worker_id', targetWorkerId)
      }
      if (selectedCrewId) {
        const isForemanPick = roleTitle.toLowerCase() === 'foreman'
        const crewHasForeman = crewMembers.some(
          (cm) => cm.crew_id === selectedCrewId && cm.is_foreman
        )
        await supabase.from('in_house_crew_members').upsert(
          {
            crew_id: selectedCrewId,
            worker_id: targetWorkerId,
            is_foreman: isForemanPick && !crewHasForeman,
            crew_role: roleTitle.trim() || null,
          },
          { onConflict: 'crew_id,worker_id' }
        )
      }
    }

    if (profileId) {
      const linkedProfile = profiles.find((p) => p.id === profileId)
      const isSuperAdminAccount = Boolean(linkedProfile?.is_super_admin)
      const allowedRole =
        portalAccessRole === 'Admin' ||
        portalAccessRole === 'Internal_Admin' ||
        portalAccessRole === 'Field_Crew' ||
        portalAccessRole === 'Field_Tech'
          ? portalAccessRole
          : 'Field_Crew'

      const profileUpdate: Record<string, unknown> = {
        full_name: combinedFullName,
        phone: primaryPhone.trim() || linkedProfile?.phone || null,
        job_title: roleTitle.trim() || linkedProfile?.job_title || null,
        employment_type: 'In_House',
        is_active: isActive,
      }
      if (!isSuperAdminAccount && linkedProfile?.role !== allowedRole) {
        profileUpdate.role = allowedRole
      }
      await supabase.from('profiles').update(profileUpdate).eq('id', profileId)
    }

    setSaving(false)
    setEditorOpen(false)
    triggerSuccessPopup(
      editingWorker
        ? `Updated ${combinedFullName}'s profile.`
        : `${combinedFullName} added to the In-House Roster.`,
      'Profile Saved'
    )
    await onRefresh()
  }

  const handleBulkImport = async () => {
    if (parsedBulkRows.length === 0) {
      triggerErrorPopup('No valid worker rows detected yet.', 'Nothing to Import')
      return
    }
    setImportingBulk(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const payload = parsedBulkRows.map((row) => ({
      first_name: row.first_name,
      last_name: row.last_name,
      full_name: row.full_name,
      phone_numbers: row.phone_numbers,
      street_address: row.street_address,
      city: row.city,
      state: row.state,
      zip: row.zip,
      email: row.email,
      role_title: row.role_title,
      worker_type: 'TBD',
      is_active: true,
      created_by: user?.id || null,
    }))

    const { error } = await supabase.from('in_house_workers').insert(payload)
    setImportingBulk(false)

    if (error) {
      triggerErrorPopup(error.message, 'Import Failed')
      return
    }

    setBulkOpen(false)
    setBulkText('')
    triggerSuccessPopup(
      `Imported ${payload.length} worker profile${payload.length === 1 ? '' : 's'}.`,
      'Bulk Import Complete'
    )
    await onRefresh()
  }

  const availableRoles = useMemo(() => {
    const set = new Set<string>(FIELD_ROLES)
    for (const w of workers) {
      if (w.role_title) set.add(w.role_title)
    }
    return Array.from(set)
  }, [workers])

  const visibleWorkers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return workers
      .filter((w) => {
      if (!w.is_active) return false
      if (roleFilter === 'UNASSIGNED' && w.role_title) return false
      if (roleFilter !== 'ALL' && roleFilter !== 'UNASSIGNED' && w.role_title !== roleFilter) {
        return false
      }
      if (crewFilter === 'NONE' && (workerCrewsMap.get(w.id) || []).length > 0) return false
      if (
        crewFilter !== 'ALL' &&
        crewFilter !== 'NONE' &&
        !(workerCrewsMap.get(w.id) || []).some((entry) => entry.crew.id === crewFilter)
      ) {
        return false
      }
      if (loginFilter === 'ADMIN_ONLY' && w.profile_id) return false
      if (loginFilter === 'LINKED' && !w.profile_id) return false
      if (!q) return true
      const phonesBlob = w.phone_numbers.map((p) => `${p.label} ${p.number}`).join(' ').toLowerCase()
      const addrBlob = formatWorkerAddress(w).toLowerCase()
      const paidByBlob = canViewPayroll ? (getLatestPaidBy(payRates, w.id) || '').toLowerCase() : ''
      return (
        w.full_name.toLowerCase().includes(q) ||
        (w.first_name || '').toLowerCase().includes(q) ||
        (w.last_name || '').toLowerCase().includes(q) ||
        (w.role_title || '').toLowerCase().includes(q) ||
        (w.email || '').toLowerCase().includes(q) ||
        phonesBlob.includes(q) ||
        addrBlob.includes(q) ||
        paidByBlob.includes(q)
      )
    })
      .sort((a, b) => {
        const firstCmp = (a.first_name || '').localeCompare(b.first_name || '', undefined, { sensitivity: 'base' })
        if (firstCmp !== 0) return firstCmp
        return (a.last_name || '').localeCompare(b.last_name || '', undefined, { sensitivity: 'base' })
      })
  }, [workers, searchQuery, roleFilter, crewFilter, loginFilter, showInactive, workerCrewsMap, canViewPayroll, payRates])

  const editingRateHistory = useMemo(() => {
    if (!editingWorker) return []
    return payRates
      .filter((r) => r.worker_id === editingWorker.id)
      .sort((a, b) => b.effective_date.localeCompare(a.effective_date))
  }, [editingWorker, payRates])

  const linkableProfiles = useMemo(
    () =>
      profiles.filter(
        (p) => !linkedProfileIds.has(p.id) || p.id === editingWorker?.profile_id
      ),
    [profiles, linkedProfileIds, editingWorker]
  )

  return (
    <div className="space-y-4">
      <div className={styles.filterBar}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#1E3A5F]">
              In-House Worker Profiles ({workers.filter((w) => w.is_active).length} active)
            </h2>
            <p className="text-xs text-[#1E3A5F]/75">
              Start with just a first and last name — fill in phones, address, roles, crews, and pay anytime as you go. Approved in-house applicants are added automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className={styles.secondaryBtn}
            >
              <Upload className="w-4 h-4" />
              <span>Bulk Paste / CSV</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className={styles.primaryBtn}
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Worker Profile</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center pt-1">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#1E3A5F]/45 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, address, city, role..."
              className={`${styles.input} pl-9`}
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className={styles.input}
          >
            <option value="ALL">All Roles</option>
            <option value="UNASSIGNED">Role Not Set</option>
            {availableRoles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={crewFilter}
            onChange={(e) => setCrewFilter(e.target.value)}
            className={styles.input}
          >
            <option value="ALL">All Standing Crews</option>
            <option value="NONE">Unassigned / Floater</option>
            {crews.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={loginFilter}
            onChange={(e) => setLoginFilter(e.target.value as 'ALL' | 'ADMIN_ONLY' | 'LINKED')}
            className={styles.input}
          >
            <option value="ALL">All Login Types</option>
            <option value="ADMIN_ONLY">Admin-Only (No Login)</option>
            <option value="LINKED">Portal Login Linked</option>
          </select>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1E3A5F] cursor-pointer">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="w-4 h-4 rounded border-[#D6E2EE] text-[#1560BD]"
          />
          <span>Show inactive / former workers</span>
        </label>
      </div>

      {unlinkedInHouseProfiles.length > 0 && (
        <div className="rounded-2xl bg-[#F2F6FA] border border-[#D6E2EE] p-4 space-y-2.5">
          <button
            type="button"
            onClick={() => setShowLegacyProfiles((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div>
              <p className="text-xs font-extrabold text-[#1560BD]">
                {unlinkedInHouseProfiles.length} existing in-house account
                {unlinkedInHouseProfiles.length === 1 ? '' : 's'} not yet linked to a profile card
              </p>
              <p className="text-[11px] text-[#1E3A5F]/70">
                New approvals sync automatically. Click here to pull in older accounts created before this roster existed.
              </p>
            </div>
            {showLegacyProfiles ? (
              <ChevronUp className="w-4 h-4 text-[#1560BD] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#1560BD] shrink-0" />
            )}
          </button>

          {showLegacyProfiles && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
              {unlinkedInHouseProfiles.map((p) => (
                <div
                  key={p.id}
                  className="bg-white border border-[#D6E2EE] rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#1E3A5F] truncate">
                      {p.full_name || p.email || 'Account'}
                    </p>
                    <p className="text-[11px] text-[#1E3A5F]/65 truncate">
                      {p.email} • {p.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleImportProfileToRoster(p)}
                    className="shrink-0 min-h-[34px] px-3 rounded-lg bg-[#1560BD] hover:bg-[#10468C] text-white text-[11px] font-extrabold cursor-pointer"
                  >
                    Import
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {visibleWorkers.length === 0 ? (
        <div className="rounded-2xl bg-[rgb(255,255,255)] border border-dashed border-[#D6E2EE] p-8 text-center space-y-2">
          <p className="text-sm font-extrabold text-[#1E3A5F]">
            No worker profiles match this view
          </p>
          <p className="text-xs text-[#1E3A5F]/70">
            Tap <strong>Add Worker Profile</strong> to enter just a first and last name, or use <strong>Bulk Paste / CSV</strong> to load a batch.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleWorkers.map((w) => {
            const addr = formatWorkerAddress(w)
            const myCrews = workerCrewsMap.get(w.id) || []
            const latestRate = canViewPayroll ? getLatestHourlyRate(payRates, w.id) : null
            const paidBy = canViewPayroll ? getLatestPaidBy(payRates, w.id) : null
            return (
              <article key={w.id} className={styles.card}>
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-[#1560BD] truncate">
                        {w.full_name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="px-2 py-0.5 rounded-full bg-[#F2F6FA] border border-[#D6E2EE] text-[#1E3A5F] text-[10px] font-bold">
                          {w.role_title || 'Role not set'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            w.profile_id
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {w.profile_id ? 'Login Linked' : 'Admin-Only'}
                        </span>
                        {canViewPayroll && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-slate-200 text-[10px] font-extrabold">
                            {w.worker_type}
                          </span>
                        )}
                      </div>
                    </div>

                    {!w.is_active && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-extrabold uppercase shrink-0">
                        Inactive
                      </span>
                    )}
                  </div>

                  {canViewPayroll && (
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3 py-2 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-emerald-900 flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5" />
                          Hourly Rate
                        </span>
                        <span className="font-extrabold text-emerald-950">
                          {latestRate && latestRate.hourly_rate !== null
                            ? `${formatMoney(latestRate.hourly_rate)}/hr`
                            : 'Rate not set'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-emerald-900/80">Paid By</span>
                        <span className="font-bold text-emerald-950">
                          {paidBy || 'TBD'}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 text-xs text-[#1E3A5F]">
                    {w.phone_numbers.length > 0 ? (
                      w.phone_numbers.map((p, idx) => (
                        <p key={`${w.id}-phone-${idx}`} className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-[#1560BD] shrink-0" />
                          <span className="font-semibold text-[#1E3A5F]/75">{p.label}:</span>
                          <a href={`tel:${p.number}`} className="font-bold text-[#1560BD] hover:underline">
                            {p.number}
                          </a>
                        </p>
                      ))
                    ) : (
                      <p className="text-[11px] text-[#1E3A5F]/50 italic">No phone added yet</p>
                    )}

                    {addr ? (
                      <p className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#1560BD] shrink-0 mt-0.5" />
                        <span>{addr}</span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#1E3A5F]/50 italic">No address added yet</p>
                    )}

                    {w.email && (
                      <p className="flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-[#1560BD] shrink-0" />
                        <span className="truncate">{w.email}</span>
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#E6EEF6]">
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#1E3A5F]/60 mb-1">
                      Standing Crew
                    </p>
                    {myCrews.length === 0 ? (
                      <p className="text-[11px] text-[#1E3A5F]/55 italic">Unassigned / Floater</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {myCrews.map(({ crew, isForeman }) => (
                          <span
                            key={crew.id}
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                              isForeman
                                ? 'bg-[#1560BD] text-white border-[#1560BD]'
                                : 'bg-[#F2F6FA] text-[#1E3A5F] border-[#D6E2EE]'
                            }`}
                          >
                            {crew.name}
                            {isForeman ? ' (Foreman)' : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#E6EEF6]">
                  <button
                    type="button"
                    onClick={() => openEditModal(w)}
                    className={`flex-1 ${styles.secondaryBtn}`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Open / Edit Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenScheduleForWorker(w.id)}
                    className={styles.primaryBtn}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Assign</span>
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {editorOpen && (
        <div className={styles.modalOverlay} onClick={() => setEditorOpen(false)}>
          <div className={styles.modalSheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100">
                  Admin Worker Profile
                </p>
                <h3 className="text-base font-extrabold">
                  {editingWorker ? editingWorker.full_name : 'New In-House Worker Profile'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#10468C] hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWorker} className="overflow-y-auto p-5 space-y-5">
              <div className="space-y-3">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#1560BD]">
                    Name
                  </h4>
                  <p className="text-[11px] text-[#1E3A5F]/65">
                    Only a name is needed to save — leave everything else blank until you have it.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={styles.label}>First Name *</label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="e.g., Mac"
                      className={styles.input}
                    />
                  </div>
                  <div>
                    <label className={styles.label}>Last Name</label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="e.g., Gladden"
                      className={styles.input}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-[#E6EEF6]">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#1560BD]">
                  Contact Info &amp; Address (optional)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={styles.label}>Primary Phone / Cell</label>
                    <input
                      type="tel"
                      value={primaryPhone}
                      onChange={(e) => setPrimaryPhone(e.target.value)}
                      placeholder="(803) 555-0199"
                      className={styles.input}
                    />
                  </div>
                  <div>
                    <label className={styles.label}>Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="worker@email.com"
                      className={styles.input}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#1E3A5F]/80">
                      Additional Phones / Emergency Contact
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExtraPhones((prev) => [
                          ...prev,
                          { label: 'Secondary', number: '' },
                        ])
                      }
                      className="text-xs font-extrabold text-[#1560BD] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Number</span>
                    </button>
                  </div>

                  {extraPhones.map((p, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-5 sm:col-span-4">
                        <select
                          value={
                            PHONE_LABELS.includes(p.label as (typeof PHONE_LABELS)[number])
                              ? p.label
                              : 'Other'
                          }
                          onChange={(e) => {
                            const nextVal = e.target.value
                            setExtraPhones((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, label: nextVal } : row
                              )
                            )
                          }}
                          className={styles.input}
                        >
                          {PHONE_LABELS.map((lbl) => (
                            <option key={lbl} value={lbl}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-6 sm:col-span-7">
                        <input
                          type="tel"
                          value={p.number}
                          onChange={(e) => {
                            const val = e.target.value
                            setExtraPhones((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, number: val } : row
                              )
                            )
                          }}
                          placeholder="(803) 555-0144"
                          className={styles.input}
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setExtraPhones((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="min-h-[38px] min-w-[34px] rounded-lg border border-[#D6E2EE] hover:bg-red-50 text-red-600 flex items-center justify-center cursor-pointer"
                          title="Remove phone"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label className={styles.label}>Street Address</label>
                  <input
                    type="text"
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="123 Main St"
                    className={styles.input}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                  <div className="sm:col-span-3">
                    <label className={styles.label}>City</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Rock Hill"
                      className={styles.input}
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className={styles.label}>State</label>
                    <input
                      type="text"
                      maxLength={2}
                      value={stateCode}
                      onChange={(e) => setStateCode(e.target.value.toUpperCase())}
                      placeholder="SC"
                      className={styles.input}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={styles.label}>ZIP Code</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={zip}
                      onChange={(e) => setZip(e.target.value)}
                      placeholder="29730"
                      className={styles.input}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-[#E6EEF6]">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#1560BD]">
                  Role, Standing Crew &amp; Optional Login
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={styles.label}>Role / Title</label>
                    <input
                      type="text"
                      list="inhouse-role-suggestions"
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      placeholder="Leave blank or pick role..."
                      className={styles.input}
                    />
                    <datalist id="inhouse-role-suggestions">
                      {FIELD_ROLES.map((r) => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className={styles.label}>Standing Crew</label>
                    <select
                      value={selectedCrewId}
                      onChange={(e) => setSelectedCrewId(e.target.value)}
                      className={styles.input}
                    >
                      <option value="">-- Unassigned / Floater --</option>
                      {crews.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className={styles.label}>
                    <span className="inline-flex items-center gap-1">
                      <Link2 className="w-3 h-3 text-[#1560BD]" />
                      Link Portal Login (optional — auto-links on In-House approval)
                    </span>
                  </label>
                  <select
                    value={profileId}
                    onChange={(e) => {
                      const nextId = e.target.value
                      setProfileId(nextId)
                      const matched = profiles.find((p) => p.id === nextId)
                      if (matched?.role) setPortalAccessRole(matched.role)
                    }}
                    className={styles.input}
                  >
                    <option value="">Admin-Only (No Login Account)</option>
                    {linkableProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name || 'Unnamed'} ({p.email || p.id.slice(0, 8)})
                      </option>
                    ))}
                  </select>
                </div>

                {profileId && (
                  <div>
                    <label className={styles.label}>Portal Access Level (Linked Account)</label>
                    <select
                      value={portalAccessRole}
                      onChange={(e) => setPortalAccessRole(e.target.value)}
                      className={styles.input}
                    >
                      <option value="Field_Crew">Field Crew / Foreman (Standard Access)</option>
                      <option value="Field_Tech">Field Tech</option>
                      <option value="Internal_Admin">Internal Admin / Operations</option>
                      <option value="Admin">Admin</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className={styles.label}>Admin Notes</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add anything as you go (certs, CDL info, emergency note...)"
                    className={styles.input}
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#1E3A5F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded border-[#D6E2EE] text-[#1560BD]"
                  />
                  <span>Active worker (available for crews &amp; job assignments)</span>
                </label>
              </div>

              {canViewPayroll && (
                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-3">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                      Kathy &amp; Kyle Only — Hourly Pay &amp; Pay Group
                    </p>
                    <p className="text-[11px] text-emerald-900/80">
                      Hidden from Will and crew accounts. Update anytime as Kyle&apos;s list and pay rates come in.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={styles.label}>Hourly Rate ($/hr)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={hourlyRateInput}
                        onChange={(e) => setHourlyRateInput(e.target.value)}
                        placeholder="Not set yet"
                        className={styles.input}
                      />
                    </div>
                    <div>
                      <label className={styles.label}>Paid By / Pay Group</label>
                      <input
                        type="text"
                        list="inhouse-paid-by-options"
                        value={paidByInput}
                        onChange={(e) => setPaidByInput(e.target.value)}
                        placeholder="TBD, Kyle, Kathy..."
                        className={styles.input}
                      />
                      <datalist id="inhouse-paid-by-options">
                        {PAID_BY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={styles.label}>Effective Date</label>
                      <input
                        type="date"
                        value={rateEffectiveDate}
                        onChange={(e) => setRateEffectiveDate(e.target.value)}
                        className={styles.input}
                      />
                    </div>
                    <div>
                      <label className={styles.label}>W-2 / 1099 Status</label>
                      <select
                        value={workerType}
                        onChange={(e) => setWorkerType(e.target.value as WorkerType)}
                        className={styles.input}
                      >
                        {WORKER_TYPES.map((wt) => (
                          <option key={wt} value={wt}>
                            {wt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className={styles.label}>Rate / Pay Note (optional)</label>
                    <input
                      type="text"
                      value={rateNotes}
                      onChange={(e) => setRateNotes(e.target.value)}
                      placeholder="e.g., Initial rate or annual raise"
                      className={styles.input}
                    />
                  </div>

                  {editingRateHistory.length > 0 && (
                    <div className="pt-2 border-t border-emerald-200/80 space-y-1">
                      <p className="text-[10px] font-extrabold uppercase text-emerald-900 flex items-center gap-1">
                        <History className="w-3 h-3" />
                        <span>Pay History</span>
                      </p>
                      {editingRateHistory.map((r) => (
                        <div
                          key={r.id}
                          className="text-[11px] text-emerald-950 flex items-center justify-between gap-2"
                        >
                          <span>
                            {r.effective_date}
                            {r.paid_by ? ` • ${r.paid_by}` : ''}
                          </span>
                          <span className="font-extrabold">
                            {r.hourly_rate !== null
                              ? `${formatMoney(r.hourly_rate)}/hr`
                              : 'Rate not set'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-emerald-200/80">
                    <button
                      type="button"
                      onClick={() => setShowFutureIds((prev) => !prev)}
                      className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1 cursor-pointer"
                    >
                      {showFutureIds ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                      <span>Future Integrations (Auris / QuickBooks — parked for later)</span>
                    </button>
                    {showFutureIds && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5">
                        <div>
                          <label className={styles.label}>Auris Employee ID</label>
                          <input
                            type="text"
                            value={externalPayrollId}
                            onChange={(e) => setExternalPayrollId(e.target.value)}
                            placeholder="Optional — parked for later"
                            className={styles.input}
                          />
                        </div>
                        <div>
                          <label className={styles.label}>QuickBooks Ref ID</label>
                          <input
                            type="text"
                            value={quickbooksRefId}
                            onChange={(e) => setQuickbooksRefId(e.target.value)}
                            placeholder="Optional — parked for later"
                            className={styles.input}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              
              {canTerminateWorker && editingWorker && (
                <div className="mt-4 pt-4 border-t border-slate-200 space-y-2.5">
                  {!showTerminateBar ? (
                    <button
                      type="button"
                      onClick={() => {
                        setTerminateReason('')
                        setShowTerminateBar(true)
                      }}
                      className={`w-full min-h-[40px] px-4 rounded-xl text-xs font-bold border transition ${
                        editingWorker.is_active
                          ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {editingWorker.is_active
                        ? 'Terminate / Move to Terminations'
                        : 'Reactivate Worker'}
                    </button>
                  ) : (
                    <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 space-y-2.5">
                      <p className="text-xs font-extrabold text-red-800">
                        {editingWorker.is_active
                          ? 'Reason for termination / leaving (auto-deletes in 6 months):'
                          : 'Optional note for reactivating worker:'}
                      </p>
                      <input
                        type="text"
                        value={terminateReason}
                        onChange={(e) => setTerminateReason(e.target.value)}
                        placeholder="e.g., Fired, Quit, No-call no-show, Seasonal..."
                        className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-white border border-red-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-red-400"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowTerminateBar(false)
                            setTerminateReason('')
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={terminatingId === editingWorker.id}
                          onClick={() =>
                            handleToggleActiveWorker(
                              editingWorker,
                              !editingWorker.is_active,
                              terminateReason
                            )
                          }
                          className={`min-h-[34px] px-3.5 rounded-lg text-xs font-bold text-white transition disabled:opacity-50 ${
                            editingWorker.is_active
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-emerald-600 hover:bg-emerald-700'
                          }`}
                        >
                          {terminatingId === editingWorker.id
                            ? 'Saving...'
                            : editingWorker.is_active
                              ? 'Confirm Terminate'
                              : 'Confirm Reactivate'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
<div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className={styles.secondaryBtn}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`flex-1 ${styles.primaryBtn}`}
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Profile'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {bulkOpen && (
        <div className={styles.modalOverlay} onClick={() => setBulkOpen(false)}>
          <div className={styles.modalSheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100">
                  Quick Roster Loader
                </p>
                <h3 className="text-base font-extrabold">Bulk Paste / CSV Import</h3>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#10468C] hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              <div className="rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] p-3.5 text-xs text-[#1E3A5F] space-y-1">
                <p className="font-extrabold text-[#1560BD]">
                  Paste just names, or include contact columns from Excel / Sheets:
                </p>
                <p>
                  Works with <strong>First Name, Last Name</strong> or{' '}
                  <strong>Full Name, Primary Cell, Home Phone, Street Address, City, State, ZIP</strong>.
                </p>
                <p className="text-[11px] text-[#1E3A5F]/75">
                  Any phone, cell, or mobile column saves as its own labeled number. Everything else stays editable inside each profile.
                </p>
              </div>

              <textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'First Name, Last Name, Primary Cell, Street Address, City, State, ZIP\nJorge, Rendon, 803-579-3471, 3787 Celanese Rd, Rock Hill, SC, 29732'}
                className={`${styles.input} font-mono text-xs`}
              />

              {parsedBulkRows.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#1560BD]">
                    Preview: {parsedBulkRows.length} profile{parsedBulkRows.length === 1 ? '' : 's'} ready
                  </p>
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-[#D6E2EE] divide-y divide-[#E6EEF6]">
                    {parsedBulkRows.map((row, idx) => (
                      <div key={idx} className="p-2.5 text-xs bg-white space-y-0.5">
                        <p className="font-extrabold text-[#1E3A5F]">{row.full_name}</p>
                        <p className="text-[11px] text-[#1E3A5F]/75">
                          {row.phone_numbers.length > 0
                            ? row.phone_numbers.map((p) => `${p.label}: ${p.number}`).join(' • ')
                            : 'No phone yet'}
                        </p>
                        {formatWorkerAddress(row) && (
                          <p className="text-[11px] text-[#1E3A5F]/65">
                            {formatWorkerAddress(row)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className={styles.secondaryBtn}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importingBulk || parsedBulkRows.length === 0}
                  onClick={handleBulkImport}
                  className={`flex-1 ${styles.primaryBtn}`}
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {importingBulk
                      ? 'Importing...'
                      : `Import ${parsedBulkRows.length} Profile${parsedBulkRows.length === 1 ? '' : 's'}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    
      {workers.filter((w) => !w.is_active).length > 0 && (
        <section className="mt-8 pt-6 border-t border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Terminations ({workers.filter((w) => !w.is_active).length})
              </h3>
              <p className="text-xs text-slate-500">
                Former workers are kept here with their reason for leaving. Profiles auto-delete 6 months after termination unless reactivated.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {workers
              .filter((w) => !w.is_active)
              .sort((a, b) => {
                const firstCmp = (a.first_name || '').localeCompare(b.first_name || '', undefined, { sensitivity: 'base' })
                if (firstCmp !== 0) return firstCmp
                return (a.last_name || '').localeCompare(b.last_name || '', undefined, { sensitivity: 'base' })
              })
              .map((w) => {
                const info = getTerminationInfo(w.notes)
                return (
                  <div
                    key={w.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold text-slate-900">
                            {w.first_name} {w.last_name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {w.role_title || 'Role not set'}
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[10px] font-extrabold uppercase shrink-0">
                          Terminated
                        </span>
                      </div>

                      <div className="rounded-xl bg-red-50/70 border border-red-100 p-2.5 space-y-1">
                        <p className="text-[11px] font-bold text-red-800">
                          Reason: {info ? info.reason : 'No reason recorded'}
                        </p>
                        {info && (
                          <p className="text-[10px] text-red-600">
                            Terminated {info.date} • Auto-deletes {info.deleteDate} ({info.daysLeft}d left)
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(w)}
                        className="flex-1 min-h-[36px] px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
                      >
                        Open / Edit Profile
                      </button>
                      {canTerminateWorker && (
                        <button
                          type="button"
                          disabled={terminatingId === w.id}
                          onClick={() => handleToggleActiveWorker(w, true, 'Rehired')}
                          className="min-h-[36px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                        >
                          {terminatingId === w.id ? '...' : 'Reactivate'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
          </div>
        </section>
      )}
    </div>
  )
}
