'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import {
  CheckCircle2,
  PhoneCall,
  Mail,
  MessageSquare,
  XCircle,
  HardHat,
  Building2,
  X,
  Clock,
  UserCheck,
  ArrowRight,
} from 'lucide-react'

export interface ApplicationProfile {
  id: string
  email: string | null
  full_name: string | null
  phone?: string | null
  role: string | null
  org_id?: string | null
  employment_type?: string | null
  worker_classification?: string | null
  requires_compliance?: boolean | null
  application_status?: string | null
  application_note?: string | null
  application_contacted_at?: string | null
  application_reviewed_at?: string | null
  created_at?: string | null
}

type ReviewStatus = 'pending' | 'contacted' | 'approved' | 'denied'
type EmploymentTrack = 'In_House' | 'Subcontractor'

interface ApplicationsReviewPanelProps {
  profiles: ApplicationProfile[]
  bucket: 'ALL' | 'IN_HOUSE' | 'SUB'
  onBucketChange: (next: 'ALL' | 'IN_HOUSE' | 'SUB') => void
  onUpdated: () => Promise<void>
  onNavigateToDirectory: (track: EmploymentTrack) => void
}

function getEffectiveStatus(p: ApplicationProfile): ReviewStatus {
  const s = (p.application_status || 'approved').toLowerCase()
  if (s === 'pending' || s === 'contacted' || s === 'denied') return s
  return 'approved'
}

function getDefaultTrack(p: ApplicationProfile): EmploymentTrack {
  return p.employment_type === 'In_House' ? 'In_House' : 'Subcontractor'
}

function formatClassification(p: ApplicationProfile): string {
  if (p.worker_classification === 'W2_In_House') return 'W-2 In-House'
  if (p.worker_classification === '1099_Day_Rate') {
    return p.employment_type === 'In_House'
      ? '1099 Day-Rate / Footage (In-House)'
      : '1099 Day-Rate / Footage (Sub)'
  }
  if (p.worker_classification === 'Subcontractor_Company') {
    return 'Subcontractor Company'
  }
  return p.employment_type === 'In_House' ? 'In-House Crew' : 'Subcontractor'
}

export default function ApplicationsReviewPanel({
  profiles,
  bucket,
  onBucketChange,
  onUpdated,
  onNavigateToDirectory,
}: ApplicationsReviewPanelProps) {
  const [statusFilter, setStatusFilter] = useState<ReviewStatus>('pending')
  const [trackOverrides, setTrackOverrides] = useState<
    Record<string, EmploymentTrack>
  >({})
  const [savingId, setSavingId] = useState<string | null>(null)

  const [contactTarget, setContactTarget] =
    useState<ApplicationProfile | null>(null)
  const [contactNote, setContactNote] = useState('')

  const [denyTarget, setDenyTarget] = useState<ApplicationProfile | null>(null)
  const [denyNote, setDenyNote] = useState('')

  const nonAdminProfiles = useMemo(
    () =>
      profiles.filter(
        (p) => p.role !== 'Admin' && p.role !== 'Internal_Admin'
      ),
    [profiles]
  )

  const bucketProfiles = useMemo(() => {
    return nonAdminProfiles.filter((p) => {
      if (bucket === 'ALL') return true
      const isInHouse = p.employment_type === 'In_House'
      return bucket === 'IN_HOUSE' ? isInHouse : !isInHouse
    })
  }, [nonAdminProfiles, bucket])

  const counts = useMemo(() => {
    const out: Record<ReviewStatus, number> = {
      pending: 0,
      contacted: 0,
      approved: 0,
      denied: 0,
    }
    for (const p of bucketProfiles) {
      out[getEffectiveStatus(p)] += 1
    }
    return out
  }, [bucketProfiles])

  const visibleProfiles = useMemo(() => {
    return bucketProfiles.filter((p) => getEffectiveStatus(p) === statusFilter)
  }, [bucketProfiles, statusFilter])

  const handleApprove = async (p: ApplicationProfile) => {
    const supabase = createClient()
    const chosenTrack: EmploymentTrack =
      trackOverrides[p.id] || getDefaultTrack(p)
    const requiresCompliance = chosenTrack === 'Subcontractor'

    setSavingId(p.id)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const nextRole =
      p.role === 'Admin' || p.role === 'Internal_Admin'
        ? p.role
        : chosenTrack === 'In_House'
        ? 'Field_Crew'
        : 'Sub_Owner'

    const { data: updatedRow, error } = await supabase
      .from('profiles')
      .update({
        role: nextRole,
        application_status: 'approved',
        employment_type: chosenTrack,
        requires_compliance: requiresCompliance,
        application_reviewed_at: new Date().toISOString(),
        application_reviewed_by: user?.id || null,
      })
      .eq('id', p.id)
      .select('id')
      .maybeSingle()

    setSavingId(null)

    if (error || !updatedRow) {
      triggerErrorPopup(
        error?.message ||
          'Update blocked by Supabase permissions. Confirm admins have an UPDATE policy on public.profiles.',
        'Approval Failed'
      )
      return
    }

    const destLabel =
      chosenTrack === 'In_House'
        ? 'In-House Roster & Crew Switcher'
        : 'Subcontractor track (compliance & bidding)'

    triggerSuccessPopup(
      `${p.full_name || p.email || 'Applicant'} approved and added to ${destLabel}.`,
      'Application Approved'
    )
    await onUpdated()
  }

  const handleSaveContacted = async () => {
    if (!contactTarget) return
    const supabase = createClient()
    setSavingId(contactTarget.id)

    const { data: updatedRow, error } = await supabase
      .from('profiles')
      .update({
        application_status: 'contacted',
        application_contacted_at: new Date().toISOString(),
        application_note: contactNote.trim() || null,
      })
      .eq('id', contactTarget.id)
      .select('id')
      .maybeSingle()

    setSavingId(null)

    if (error || !updatedRow) {
      triggerErrorPopup(
        error?.message ||
          'Update blocked by Supabase permissions. Confirm admins have an UPDATE policy on public.profiles.',
        'Could Not Update'
      )
      return
    }

    triggerSuccessPopup(
      `${contactTarget.full_name || contactTarget.email || 'Applicant'} moved to Contacted.`,
      'Marked Contacted'
    )
    setContactTarget(null)
    setContactNote('')
    await onUpdated()
  }

  const handleConfirmDeny = async () => {
    if (!denyTarget) return
    const supabase = createClient()
    setSavingId(denyTarget.id)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { data: updatedRow, error } = await supabase
      .from('profiles')
      .update({
        application_status: 'denied',
        application_note: denyNote.trim() || null,
        application_reviewed_at: new Date().toISOString(),
        application_reviewed_by: user?.id || null,
      })
      .eq('id', denyTarget.id)
      .select('id')
      .maybeSingle()

    setSavingId(null)

    if (error || !updatedRow) {
      triggerErrorPopup(
        error?.message ||
          'Update blocked by Supabase permissions. Confirm admins have an UPDATE policy on public.profiles.',
        'Could Not Deny'
      )
      return
    }

    triggerSuccessPopup(
      `${denyTarget.full_name || denyTarget.email || 'Applicant'} marked as Denied.`,
      'Application Denied'
    )
    setDenyTarget(null)
    setDenyNote('')
    await onUpdated()
  }

  const pendingInHouseTotal = nonAdminProfiles.filter(
    (p) =>
      getEffectiveStatus(p) === 'pending' && p.employment_type === 'In_House'
  ).length
  const pendingSubTotal = nonAdminProfiles.filter(
    (p) =>
      getEffectiveStatus(p) === 'pending' && p.employment_type !== 'In_House'
  ).length

  return (
    <div className="space-y-4">
      {/* Header & Track Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              {
                id: 'ALL',
                label: `All (${pendingInHouseTotal + pendingSubTotal} new)`,
              },
              {
                id: 'IN_HOUSE',
                label: `In-House (${pendingInHouseTotal} new)`,
              },
              {
                id: 'SUB',
                label: `Subcontractors (${pendingSubTotal} new)`,
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onBucketChange(opt.id)}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold border transition ${
                bucket === opt.id
                  ? 'bg-slate-950 border-slate-950 text-amber-400'
                  : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            onNavigateToDirectory(
              bucket === 'IN_HOUSE' ? 'In_House' : 'Subcontractor'
            )
          }
          className="text-xs font-extrabold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1"
        >
          <span>
            {bucket === 'IN_HOUSE'
              ? 'Open In-House Roster'
              : 'Open Subcontractor Directory'}
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Status Chips */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
        {(
          [
            { id: 'pending', label: 'New', count: counts.pending },
            { id: 'contacted', label: 'Contacted', count: counts.contacted },
            { id: 'approved', label: 'Approved', count: counts.approved },
            { id: 'denied', label: 'Denied', count: counts.denied },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition ${
              statusFilter === tab.id
                ? tab.id === 'pending'
                  ? 'bg-amber-400 text-slate-950'
                  : tab.id === 'denied'
                  ? 'bg-red-600 text-white'
                  : tab.id === 'approved'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* List */}
      {visibleProfiles.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-8 text-center">
          <p className="text-sm font-bold text-slate-700">
            No {statusFilter} applications in this view
          </p>
          <p className="text-xs text-slate-500 mt-1">
            New sign-ups from /invite appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleProfiles.map((p) => {
            const effStatus = getEffectiveStatus(p)
            const chosenTrack = trackOverrides[p.id] || getDefaultTrack(p)
            const isInHouse = chosenTrack === 'In_House'
            const is1099 = p.worker_classification === '1099_Day_Rate'
            const isSaving = savingId === p.id

            return (
              <article
                key={p.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-900 truncate">
                        {p.full_name || 'Unnamed Applicant'}
                      </h3>
                      <p className="text-xs text-slate-600 truncate">
                        {p.email || 'No email listed'}
                      </p>
                      {p.phone && (
                        <p className="text-xs text-slate-600 mt-0.5">
                          {p.phone}
                        </p>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                        isInHouse
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-amber-100 text-amber-950 border border-amber-300'
                      }`}
                    >
                      {isInHouse ? (
                        <HardHat className="w-3 h-3" />
                      ) : (
                        <Building2 className="w-3 h-3" />
                      )}
                      {formatClassification(p)}
                    </span>
                  </div>

                  {/* Timestamp & Note */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    {p.created_at && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Applied {p.created_at.slice(0, 10)}
                      </span>
                    )}
                    {p.application_contacted_at && (
                      <span>
                        Contacted {p.application_contacted_at.slice(0, 10)}
                      </span>
                    )}
                  </div>

                  {p.application_note && (
                    <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                      {p.application_note}
                    </p>
                  )}

                  {/* Track Switcher for 1099 Day-Rate / Footage */}
                  {is1099 && effStatus !== 'approved' && (
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                      <p className="text-[10px] font-extrabold uppercase text-slate-500">
                        Assign 1099 Track Before Approving
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setTrackOverrides((prev) => ({
                              ...prev,
                              [p.id]: 'In_House',
                            }))
                          }
                          className={`min-h-[32px] rounded-md text-[11px] font-bold border transition ${
                            chosenTrack === 'In_House'
                              ? 'bg-blue-600 border-blue-700 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          In-House Crew
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTrackOverrides((prev) => ({
                              ...prev,
                              [p.id]: 'Subcontractor',
                            }))
                          }
                          className={`min-h-[32px] rounded-md text-[11px] font-bold border transition ${
                            chosenTrack === 'Subcontractor'
                              ? 'bg-amber-400 border-amber-500 text-slate-950'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                        >
                          Subcontractor
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Buttons: Approve / Contact / Deny */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200">
                  {effStatus !== 'approved' ? (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleApprove(p)}
                      className="min-h-[38px] px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Approve</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateToDirectory(
                          p.employment_type === 'In_House'
                            ? 'In_House'
                            : 'Subcontractor'
                        )
                      }
                      className="min-h-[38px] px-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>View</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      setContactTarget(p)
                      setContactNote(p.application_note || '')
                    }}
                    className="min-h-[38px] px-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1 transition"
                  >
                    <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                    <span>Contact</span>
                  </button>

                  {effStatus !== 'denied' ? (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        setDenyTarget(p)
                        setDenyNote(p.application_note || '')
                      }}
                      className="min-h-[38px] px-2 rounded-lg bg-white hover:bg-red-50 border border-red-300 disabled:opacity-50 text-red-700 text-xs font-extrabold flex items-center justify-center gap-1 transition"
                    >
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Deny</span>
                    </button>
                  ) : (
                    <div className="min-h-[38px] px-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center justify-center">
                      Denied
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Contact Modal */}
      {contactTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold truncate">
                  Contact {contactTarget.full_name || 'Applicant'}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {contactTarget.email || 'No email'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContactTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {contactTarget.phone ? (
                  <>
                    <a
                      href={`tel:${contactTarget.phone}`}
                      className="min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>
                    <a
                      href={`sms:${contactTarget.phone}`}
                      className="min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Text</span>
                    </a>
                  </>
                ) : (
                  <div className="col-span-2 min-h-[42px] rounded-xl bg-slate-100 border border-slate-200 text-slate-500 text-xs font-semibold flex items-center justify-center">
                    No phone provided
                  </div>
                )}

                {contactTarget.email ? (
                  <a
                    href={`mailto:${contactTarget.email}?subject=K.S.%20Trenchco%20Application`}
                    className="min-h-[42px] rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email</span>
                  </a>
                ) : (
                  <div className="min-h-[42px] rounded-xl bg-slate-100 border border-slate-200 text-slate-500 text-xs font-semibold flex items-center justify-center">
                    No email
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Outreach Note (optional)
                </label>
                <textarea
                  rows={3}
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  placeholder="Left voicemail, waiting on callback..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <p className="text-[11px] text-slate-500">
                Marking as Contacted clears the alert badge and moves this
                person to the Contacted tab until you Approve or Deny.
              </p>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setContactTarget(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingId === contactTarget.id}
                  onClick={handleSaveContacted}
                  className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold"
                >
                  {savingId === contactTarget.id
                    ? 'Saving...'
                    : 'Save & Mark Contacted'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Deny Modal */}
      {denyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-red-600 text-white flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold truncate">
                  Deny {denyTarget.full_name || 'Applicant'}
                </h3>
                <p className="text-[11px] text-red-100 truncate">
                  {denyTarget.email || 'No email'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDenyTarget(null)}
                className="p-1.5 rounded-lg text-red-100 hover:text-white hover:bg-red-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reason / Internal Note (optional)
                </label>
                <textarea
                  rows={3}
                  value={denyNote}
                  onChange={(e) => setDenyNote(e.target.value)}
                  placeholder="Missing required certs, no current openings..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-500 focus:bg-white"
                />
              </div>

              <p className="text-[11px] text-slate-500">
                Denying clears the alert count and keeps a record under the
                Denied tab. You can still approve them later if needed.
              </p>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDenyTarget(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingId === denyTarget.id}
                  onClick={handleConfirmDeny}
                  className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-extrabold"
                >
                  {savingId === denyTarget.id ? 'Saving...' : 'Confirm Deny'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
