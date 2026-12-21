'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import { NdaDocumentSheet } from '@/components/compliance/NdaDocumentModal'
import {
  isDigitalNdaPath,
  parseDigitalNda,
  serializeDigitalNda,
} from '@/lib/legal/nda-template'
import { syncOrganizationCompliance } from '@/lib/compliance/sync-org-compliance'
import { normalizePhoneNumbers, splitFullName } from '@/types/in-house'
import {
  REQUIRED_COMPLIANCE_GROUPS,
  getSubmittedComplianceSummary,
  pickBestDocForGroup,
} from '@/lib/compliance/submission-status'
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
  FileCheck2,
  MapPin,
  Wrench,
  Users,
  ExternalLink,
  Printer,
  Calendar,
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

interface OrganizationDetails {
  id: string
  name: string | null
  contact_email?: string | null
  primary_phone?: string | null
  base_city?: string | null
  base_state?: string | null
  base_zip?: string | null
  operating_states?: string[] | null
  willing_to_travel?: boolean | null
  availability_status?: string | null
  years_experience?: number | null
  specialties?: string[] | null
  equipment_owned?: string[] | null
  equipment_leased?: string[] | null
  crew_count?: number | null
  avg_crew_size?: number | null
  min_project_value?: number | null
  max_project_value?: number | null
  is_compliant?: boolean | null
  status?: string | null
  onboarding_completed?: boolean | null
}

interface ComplianceDocRow {
  id: string
  org_id: string
  doc_type: string
  file_path: string
  expiration_date: string | null
  status: string
  rejection_reason: string | null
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

function docStatusBadgeClass(status: string | undefined): string {
  if (status === 'Approved') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  }
  if (status === 'Pending') {
    return 'bg-[#E6F0FC] text-[#1560BD] border-[#B8D2F2]'
  }
  if (status === 'Rejected') {
    return 'bg-red-50 text-red-700 border-red-200'
  }
  return 'bg-slate-100 text-slate-600 border-slate-200'
}

export default function ApplicationsReviewPanel({
  profiles,
  bucket,
  onBucketChange,
  onUpdated,
  onNavigateToDirectory,
}: ApplicationsReviewPanelProps) {
  const supabase = useMemo(() => createClient(), [])

  const [statusFilter, setStatusFilter] = useState<ReviewStatus>('pending')
  const [trackOverrides, setTrackOverrides] = useState<
    Record<string, EmploymentTrack>
  >({})
  const [savingId, setSavingId] = useState<string | null>(null)

  const [orgsById, setOrgsById] = useState<Record<string, OrganizationDetails>>({})
  const [docsByOrgId, setDocsByOrgId] = useState<Record<string, ComplianceDocRow[]>>({})

  const [reviewTarget, setReviewTarget] = useState<ApplicationProfile | null>(null)
  const [selectedDocKey, setSelectedDocKey] = useState<string>('W-9')
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [docExpDate, setDocExpDate] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [savingDoc, setSavingDoc] = useState(false)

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

  const applicantOrgIds = useMemo(
    () =>
      Array.from(
        new Set(
          nonAdminProfiles
            .map((p) => p.org_id)
            .filter((id): id is string => Boolean(id))
        )
      ),
    [nonAdminProfiles]
  )

  const loadApplicantDetails = useCallback(async () => {
    if (applicantOrgIds.length === 0) {
      setOrgsById({})
      setDocsByOrgId({})
      return
    }

    const [orgsRes, docsRes] = await Promise.all([
      supabase.from('organizations').select('*').in('id', applicantOrgIds),
      supabase.from('compliance_docs').select('*').in('org_id', applicantOrgIds),
    ])

    if (orgsRes.data) {
      const nextOrgs: Record<string, OrganizationDetails> = {}
      for (const row of orgsRes.data as OrganizationDetails[]) {
        nextOrgs[row.id] = row
      }
      setOrgsById(nextOrgs)
    }

    if (docsRes.data) {
      const nextDocs: Record<string, ComplianceDocRow[]> = {}
      for (const row of docsRes.data as ComplianceDocRow[]) {
        if (!nextDocs[row.org_id]) nextDocs[row.org_id] = []
        nextDocs[row.org_id].push(row)
      }
      setDocsByOrgId(nextDocs)
    }
  }, [applicantOrgIds, supabase])

  useEffect(() => {
    loadApplicantDetails()
  }, [loadApplicantDetails])

  const activeOrg = reviewTarget?.org_id ? orgsById[reviewTarget.org_id] : undefined
  const activeOrgDocs = reviewTarget?.org_id
    ? docsByOrgId[reviewTarget.org_id] || []
    : []
  const activeGroup =
    REQUIRED_COMPLIANCE_GROUPS.find((g) => g.key === selectedDocKey) ||
    REQUIRED_COMPLIANCE_GROUPS[0]
  const activeDoc = pickBestDocForGroup(activeOrgDocs, activeGroup.matchTypes)
  const activeDigitalNda = activeDoc ? parseDigitalNda(activeDoc.file_path) : null
  const activeDocIsImage = Boolean(
    activeDoc?.file_path.match(/\.(jpg|jpeg|png|webp|gif|heic)$/i)
  )

  useEffect(() => {
    let cancelled = false

    async function fetchPreview() {
      if (!reviewTarget || !activeDoc) {
        setSignedUrl(null)
        setDocExpDate('')
        setRejectReason('')
        setShowRejectBox(false)
        setLoadingPreview(false)
        return
      }

      setDocExpDate(activeDoc.expiration_date || '')
      setRejectReason(activeDoc.rejection_reason || '')
      setShowRejectBox(false)

      if (isDigitalNdaPath(activeDoc.file_path)) {
        setSignedUrl(null)
        setLoadingPreview(false)
        return
      }

      setLoadingPreview(true)
      const { data } = await supabase.storage
        .from('compliance-files')
        .createSignedUrl(activeDoc.file_path, 300)

      if (!cancelled) {
        setSignedUrl(data?.signedUrl || null)
        setLoadingPreview(false)
      }
    }

    fetchPreview()
    return () => {
      cancelled = true
    }
  }, [reviewTarget, activeDoc, supabase])

  const openReviewModal = (p: ApplicationProfile, initialDocKey?: string) => {
    setReviewTarget(p)
    if (initialDocKey) {
      setSelectedDocKey(initialDocKey)
      return
    }
    const orgDocs = p.org_id ? docsByOrgId[p.org_id] || [] : []
    const firstPending = REQUIRED_COMPLIANCE_GROUPS.find(
      (g) => pickBestDocForGroup(orgDocs, g.matchTypes)?.status === 'Pending'
    )
    const firstAny = REQUIRED_COMPLIANCE_GROUPS.find((g) =>
      Boolean(pickBestDocForGroup(orgDocs, g.matchTypes))
    )
    setSelectedDocKey(firstPending?.key || firstAny?.key || 'W-9')
  }

  const handleDocDecision = async (decision: 'Approved' | 'Rejected') => {
    if (!reviewTarget?.org_id || !activeDoc) return
    if (decision === 'Rejected' && !rejectReason.trim()) {
      triggerErrorPopup(
        'Please enter a short reason so the subcontractor knows what to fix.',
        'Reason Needed'
      )
      return
    }

    setSavingDoc(true)

    if (decision === 'Approved' && activeDigitalNda) {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      let adminName = 'Authorized Officer'
      if (user) {
        const { data: myProfile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .maybeSingle()
        if (myProfile?.full_name) {
          adminName = myProfile.full_name
        }
      }

      const countersignedPath = serializeDigitalNda({
        ...activeDigitalNda,
        adminSignerName: adminName,
        adminSignedAt: new Date().toISOString(),
        adminUserId: user?.id || '',
      })

      const { error } = await supabase
        .from('compliance_docs')
        .update({
          file_path: countersignedPath,
          status: 'Approved',
          rejection_reason: '',
        })
        .eq('id', activeDoc.id)

      setSavingDoc(false)

      if (error) {
        triggerErrorPopup(error.message, 'NDA Countersign Failed')
        return
      }

      const syncRes = await syncOrganizationCompliance(supabase, reviewTarget.org_id)
      triggerSuccessPopup(
        syncRes.isCompliant
          ? `Countersigned NDA — all 4 docs approved for ${activeOrg?.name || 'applicant'}!`
          : `Countersigned NDA (still waiting on: ${syncRes.missingOrUnapproved.join(', ')}).`,
        'NDA Approved'
      )
      setShowRejectBox(false)
      await loadApplicantDetails()
      await onUpdated()
      return
    }

    const { error } = await supabase
      .from('compliance_docs')
      .update({
        status: decision,
        expiration_date: docExpDate || null,
        rejection_reason: decision === 'Rejected' ? rejectReason.trim() : '',
      })
      .eq('id', activeDoc.id)

    setSavingDoc(false)

    if (error) {
      triggerErrorPopup(error.message, 'Could Not Update Document')
      return
    }

    const syncRes = await syncOrganizationCompliance(supabase, reviewTarget.org_id)
    triggerSuccessPopup(
      decision === 'Approved'
        ? syncRes.isCompliant
          ? `Approved ${activeGroup.key} — all 4 docs approved for ${activeOrg?.name || 'applicant'}!`
          : `Approved ${activeGroup.key} (still waiting on: ${syncRes.missingOrUnapproved.join(', ')}).`
        : `Rejected ${activeGroup.key}. The subcontractor will see your note.`,
      decision === 'Approved' ? 'Document Approved' : 'Document Rejected'
    )
    setShowRejectBox(false)
    await loadApplicantDetails()
    await onUpdated()
  }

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

    if (error || !updatedRow) {
      setSavingId(null)
      triggerErrorPopup(
        error?.message ||
          'Update blocked by Supabase permissions. Confirm admins have an UPDATE policy on public.profiles.',
        'Approval Failed'
      )
      return
    }

    let rosterSyncNote = 'In-House Roster'
    let rosterSyncWarning: string | null = null

    if (chosenTrack === 'In_House') {
      const normalizedFullName = (p.full_name || p.email || 'New Worker').trim().replace(/\s+/g, ' ')
      const nameParts = splitFullName(normalizedFullName)
      const incomingPhone = p.phone?.trim() || ''

      const { data: alreadyLinked, error: linkedCheckErr } = await supabase
        .from('in_house_workers')
        .select('id, email, phone_numbers')
        .eq('profile_id', p.id)
        .maybeSingle()

      if (linkedCheckErr) {
        rosterSyncWarning = linkedCheckErr.message
      } else if (alreadyLinked) {
        const existingPhones = normalizePhoneNumbers(alreadyLinked.phone_numbers)
        const patch: Record<string, unknown> = { is_active: true }
        if (!alreadyLinked.email && p.email) patch.email = p.email
        if (existingPhones.length === 0 && incomingPhone) {
          patch.phone_numbers = [{ label: 'Primary Cell', number: incomingPhone }]
        }
        await supabase.from('in_house_workers').update(patch).eq('id', alreadyLinked.id)
        rosterSyncNote = 'existing In-House Roster profile'
      } else {
        const { data: unlinkedRows } = await supabase
          .from('in_house_workers')
          .select('id, full_name, email, phone_numbers')
          .is('profile_id', null)

        const matchedRow = (unlinkedRows || []).find(
          (row) =>
            (row.full_name || '').trim().replace(/\s+/g, ' ').toLowerCase() ===
            normalizedFullName.toLowerCase()
        )

        if (matchedRow) {
          const existingPhones = normalizePhoneNumbers(matchedRow.phone_numbers)
          const linkPatch: Record<string, unknown> = {
            profile_id: p.id,
            is_active: true,
          }
          if (!matchedRow.email && p.email) linkPatch.email = p.email
          if (existingPhones.length === 0 && incomingPhone) {
            linkPatch.phone_numbers = [{ label: 'Primary Cell', number: incomingPhone }]
          }
          const { error: linkErr } = await supabase
            .from('in_house_workers')
            .update(linkPatch)
            .eq('id', matchedRow.id)
          if (linkErr) rosterSyncWarning = linkErr.message
          else rosterSyncNote = 'matched In-House Roster profile (login linked)'
        } else {
          const mappedWorkerType =
            p.worker_classification === 'W2_In_House'
              ? 'W-2'
              : p.worker_classification === '1099_Day_Rate'
              ? '1099'
              : 'TBD'
          const { error: insertErr } = await supabase
            .from('in_house_workers')
            .insert({
              first_name: nameParts.first_name || normalizedFullName,
              last_name: nameParts.last_name || null,
              full_name: normalizedFullName,
              email: p.email || null,
              phone_numbers: incomingPhone
                ? [{ label: 'Primary Cell', number: incomingPhone }]
                : [],
              worker_type: mappedWorkerType,
              profile_id: p.id,
              is_active: true,
              created_by: user?.id || null,
            })
          if (insertErr) rosterSyncWarning = insertErr.message
          else rosterSyncNote = 'new In-House Roster profile'
        }
      }
    }

    setSavingId(null)

    if (rosterSyncWarning) {
      triggerErrorPopup(
        `Account approved, but adding to the In-House Roster failed: ${rosterSyncWarning}. You can import them manually from /admin/in-house.`,
        'Approved (Roster Sync Warning)'
      )
    } else {
      const destLabel =
        chosenTrack === 'In_House'
          ? rosterSyncNote
          : 'Subcontractor track (compliance & bidding)'

      triggerSuccessPopup(
        `${p.full_name || p.email || 'Applicant'} approved and added to ${destLabel}.`,
        'Application Approved'
      )
    }
    if (reviewTarget?.id === p.id) {
      setReviewTarget(null)
    }
    await loadApplicantDetails()
    await onUpdated()
  }

  const handleSaveContacted = async () => {
    if (!contactTarget) return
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

  const activeDocSummary = getSubmittedComplianceSummary(activeOrgDocs)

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
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold border transition cursor-pointer ${
                bucket === opt.id
                  ? 'bg-[#1560BD] border-[#1560BD] text-white'
                  : 'bg-[#F2F6FA] border-[#D6E2EE] text-[#1E3A5F] hover:bg-[#E6EEF6]'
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
          className="text-xs font-extrabold text-[#1560BD] hover:text-[#10468C] inline-flex items-center gap-1 cursor-pointer"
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
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#D6E2EE] pb-3">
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
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
              statusFilter === tab.id
                ? tab.id === 'pending'
                  ? 'bg-[#1560BD] text-white'
                  : tab.id === 'denied'
                  ? 'bg-red-600 text-white'
                  : tab.id === 'approved'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#1E3A5F] text-white'
                : 'bg-[#F2F6FA] text-[#1E3A5F] hover:bg-[#E6EEF6]'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* List */}
      {visibleProfiles.length === 0 ? (
        <div className="rounded-xl bg-[#F2F6FA] border border-dashed border-[#D6E2EE] p-8 text-center">
          <p className="text-sm font-bold text-[#1E3A5F]">
            No {statusFilter} applications in this view
          </p>
          <p className="text-xs text-[#1E3A5F]/70 mt-1">
            New sign-ups from /invite appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleProfiles.map((p) => {
            const effStatus = getEffectiveStatus(p)
            const chosenTrack = trackOverrides[p.id] || getDefaultTrack(p)
            const isInHouse = chosenTrack === 'In_House'
            const isSub = !isInHouse
            const is1099 = p.worker_classification === '1099_Day_Rate'
            const isSaving = savingId === p.id
            const org = p.org_id ? orgsById[p.org_id] : undefined
            const orgDocs = p.org_id ? docsByOrgId[p.org_id] || [] : []
            const docSummary = getSubmittedComplianceSummary(orgDocs)

            return (
              <article
                key={p.id}
                className="rounded-2xl border border-[#fffb00] bg-[rgb(255,255,255)] shadow-[0_6px_22px_rgba(30,58,95,0.07)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-[#1560BD] truncate">
                        {p.full_name || 'Unnamed Applicant'}
                      </h3>
                      {org?.name && (
                        <p className="text-xs font-bold text-[#1E3A5F] truncate">
                          {org.name}
                        </p>
                      )}
                      <p className="text-xs text-[#1E3A5F]/75 truncate">
                        {p.email || 'No email listed'}
                      </p>
                      {(p.phone || org?.primary_phone) && (
                        <p className="text-xs text-[#1E3A5F]/75 mt-0.5">
                          {p.phone || org?.primary_phone}
                        </p>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 border ${
                        isInHouse
                          ? 'bg-[#F2F6FA] text-[#1560BD] border-[#D6E2EE]'
                          : 'bg-[#E6F0FC] text-[#1E3A5F] border-[#B8D2F2]'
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
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#1E3A5F]/65">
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

                  {/* Subcontractor Qualification Snapshot */}
                  {isSub && (
                    org ? (
                      <div className="rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] p-3 space-y-1.5 text-[11px] text-[#1E3A5F]">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3 h-3 text-[#1560BD] shrink-0" />
                          <span>
                            <strong>{org.base_city || 'City'}, {org.base_state || 'ST'}</strong>
                            {org.base_zip ? ` ${org.base_zip}` : ''}
                            {org.operating_states?.length
                              ? ` • Covers: ${org.operating_states.join(', ')}`
                              : ''}
                          </span>
                        </p>
                        {org.specialties && org.specialties.length > 0 && (
                          <p className="flex items-start gap-1.5">
                            <Wrench className="w-3 h-3 text-[#1560BD] shrink-0 mt-0.5" />
                            <span className="line-clamp-2">
                              <strong>Trades:</strong> {org.specialties.join(', ')}
                            </span>
                          </p>
                        )}
                        <p className="flex items-center gap-1.5">
                          <Users className="w-3 h-3 text-[#1560BD] shrink-0" />
                          <span>
                            {org.crew_count || 1} Crew(s) ({org.avg_crew_size || 2}/crew)
                            {org.min_project_value || org.max_project_value
                              ? ` • $${Number(org.min_project_value || 0).toLocaleString()}–$${Number(org.max_project_value || 0).toLocaleString()}`
                              : ''}
                          </span>
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-semibold text-amber-900">
                        Qualification profile &amp; compliance docs have not been submitted yet.
                      </div>
                    )
                  )}

                  {/* Live 4-Doc Compliance Strip for Subcontractors */}
                  {isSub && org && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-extrabold uppercase tracking-wide text-[#1E3A5F]">
                          Compliance Uploads
                        </span>
                        <span className="font-bold text-[#1560BD]">
                          {docSummary.submittedCount}/4 uploaded • {docSummary.approvedCount}/4 approved
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {REQUIRED_COMPLIANCE_GROUPS.map((g) => {
                          const found = pickBestDocForGroup(orgDocs, g.matchTypes)
                          return (
                            <button
                              key={g.key}
                              type="button"
                              onClick={() => openReviewModal(p, g.key)}
                              className={`min-h-[34px] px-1.5 rounded-lg border text-[10px] font-extrabold flex flex-col items-center justify-center transition cursor-pointer hover:opacity-85 ${docStatusBadgeClass(found?.status)}`}
                            >
                              <span>{g.key}</span>
                              <span className="font-semibold text-[9px]">
                                {found ? found.status : 'Missing'}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {p.application_note && (
                    <p className="text-xs text-[#1E3A5F] bg-[#F2F6FA] border border-[#D6E2EE] rounded-lg px-2.5 py-1.5">
                      {p.application_note}
                    </p>
                  )}

                  {/* Track Switcher for 1099 Day-Rate / Footage */}
                  {is1099 && effStatus !== 'approved' && (
                    <div className="bg-[#F2F6FA] border border-[#D6E2EE] rounded-lg p-2.5 space-y-1.5">
                      <p className="text-[10px] font-extrabold uppercase text-[#1E3A5F]/75">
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
                          className={`min-h-[32px] rounded-md text-[11px] font-bold border transition cursor-pointer ${
                            chosenTrack === 'In_House'
                              ? 'bg-[#1560BD] border-[#1560BD] text-white'
                              : 'bg-white border-[#D6E2EE] text-[#1E3A5F]'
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
                          className={`min-h-[32px] rounded-md text-[11px] font-bold border transition cursor-pointer ${
                            chosenTrack === 'Subcontractor'
                              ? 'bg-[#1E3A5F] border-[#1E3A5F] text-white'
                              : 'bg-white border-[#D6E2EE] text-[#1E3A5F]'
                          }`}
                        >
                          Subcontractor
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-2 border-t border-[#E6EEF6]">
                  {isSub && org && (
                    <button
                      type="button"
                      onClick={() => openReviewModal(p)}
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#1560BD] hover:bg-[#10468C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>
                        Review Profile &amp; Docs ({docSummary.approvedCount}/4 Approved)
                      </span>
                    </button>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    {effStatus !== 'approved' ? (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleApprove(p)}
                        className="min-h-[38px] px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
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
                        className="min-h-[38px] px-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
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
                      className="min-h-[38px] px-2 rounded-lg bg-[#F2F6FA] hover:bg-[#E6EEF6] border border-[#D6E2EE] disabled:opacity-50 text-[#1560BD] text-xs font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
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
                        className="min-h-[38px] px-2 rounded-lg bg-white hover:bg-red-50 border border-red-300 disabled:opacity-50 text-red-700 text-xs font-extrabold flex items-center justify-center gap-1 transition cursor-pointer"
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
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Full Applicant Profile & Compliance Document Review Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#1E3A5F]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={() => setReviewTarget(null)}
        >
          <div
            className="w-full max-w-6xl max-h-[92vh] bg-[rgb(255,255,255)] rounded-2xl border border-[#fffb00] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-[#1560BD] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                  Subcontractor Application &amp; Compliance Review
                </p>
                <h3 className="text-base sm:text-lg font-extrabold truncate">
                  {activeOrg?.name || reviewTarget.full_name || 'Applicant'} —{' '}
                  {reviewTarget.full_name || reviewTarget.email}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="min-h-[38px] min-w-[38px] rounded-lg bg-[#10468C] hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Full Account + Qualification Info + 4 Doc Tabs */}
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] p-4 space-y-1.5 text-xs text-[#1E3A5F]">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1560BD]">
                    Applicant Account
                  </p>
                  <p><strong>Name:</strong> {reviewTarget.full_name || 'N/A'}</p>
                  <p><strong>Email:</strong> {reviewTarget.email || 'N/A'}</p>
                  <p><strong>Phone:</strong> {reviewTarget.phone || activeOrg?.primary_phone || 'N/A'}</p>
                  <p><strong>Track:</strong> {formatClassification(reviewTarget)}</p>
                  {reviewTarget.created_at && (
                    <p><strong>Applied:</strong> {reviewTarget.created_at.slice(0, 10)}</p>
                  )}
                </div>

                {activeOrg && (
                  <div className="rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] p-4 space-y-1.5 text-xs text-[#1E3A5F]">
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1560BD]">
                      Qualification Profile
                    </p>
                    <p><strong>Company:</strong> {activeOrg.name || 'N/A'}</p>
                    <p>
                      <strong>Home Base:</strong> {activeOrg.base_city || '—'},{' '}
                      {activeOrg.base_state || '—'} {activeOrg.base_zip || ''}
                    </p>
                    <p>
                      <strong>States:</strong>{' '}
                      {activeOrg.operating_states?.join(', ') || 'None listed'}
                      {activeOrg.willing_to_travel ? ' (Nationwide)' : ''}
                    </p>
                    <p>
                      <strong>Availability:</strong>{' '}
                      {(activeOrg.availability_status || 'Unknown').replace(/_/g, ' ')}
                    </p>
                    <p>
                      <strong>Years Exp:</strong> {activeOrg.years_experience ?? '—'}
                    </p>
                    <p>
                      <strong>Specialties:</strong>{' '}
                      {activeOrg.specialties?.join(', ') || 'None listed'}
                    </p>
                    <p>
                      <strong>Owned Equip:</strong>{' '}
                      {activeOrg.equipment_owned?.join(', ') || 'None listed'}
                    </p>
                    <p>
                      <strong>Leased Equip:</strong>{' '}
                      {activeOrg.equipment_leased?.join(', ') || 'None listed'}
                    </p>
                    <p>
                      <strong>Capacity:</strong> {activeOrg.crew_count || 1} Crew(s),{' '}
                      {activeOrg.avg_crew_size || 2} workers/crew • $
                      {Number(activeOrg.min_project_value || 0).toLocaleString()} – $
                      {Number(activeOrg.max_project_value || 0).toLocaleString()}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1560BD]">
                      Compliance Documents
                    </p>
                    <span className="text-[11px] font-bold text-[#1E3A5F]">
                      {activeDocSummary.approvedCount}/4 Approved
                    </span>
                  </div>
                  {REQUIRED_COMPLIANCE_GROUPS.map((g) => {
                    const doc = pickBestDocForGroup(activeOrgDocs, g.matchTypes)
                    const active = g.key === selectedDocKey
                    return (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => setSelectedDocKey(g.key)}
                        className={`w-full text-left rounded-xl p-3 border transition cursor-pointer flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-[#E6F0FC] border-[#1560BD] shadow-xs'
                            : 'bg-white border-[#D6E2EE] hover:border-[#1560BD]/50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#1E3A5F] truncate">
                            {g.label}
                          </p>
                          <p className="text-[11px] text-[#1E3A5F]/65">
                            {doc?.expiration_date
                              ? `Expires: ${doc.expiration_date}`
                              : g.isDigitalNda && doc
                              ? 'Digital Agreement'
                              : doc
                              ? 'No expiration set'
                              : 'Not uploaded yet'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${docStatusBadgeClass(doc?.status)}`}
                        >
                          {doc ? doc.status : 'Missing'}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {activeDocSummary.allApproved &&
                  getEffectiveStatus(reviewTarget) !== 'approved' && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-900">
                      All 4 compliance documents are approved! Approve this applicant&apos;s account below to activate full portal access.
                    </div>
                  )}

                {getEffectiveStatus(reviewTarget) !== 'approved' && (
                  <button
                    type="button"
                    disabled={savingId === reviewTarget.id}
                    onClick={() => handleApprove(reviewTarget)}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {savingId === reviewTarget.id
                        ? 'Approving...'
                        : 'Approve Applicant Account'}
                    </span>
                  </button>
                )}
              </div>

              {/* Right Column: Embedded Preview + Approve / Reject */}
              <div className="lg:col-span-8 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6E2EE] pb-3">
                  <div>
                    <h4 className="text-base font-extrabold text-[#1560BD]">
                      {activeGroup.label}
                    </h4>
                    <p className="text-xs text-[#1E3A5F]/70">
                      Status: {activeDoc ? activeDoc.status : 'Not uploaded yet'}
                    </p>
                  </div>

                  {activeDoc && activeDigitalNda ? (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1560BD] hover:underline cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Agreement</span>
                    </button>
                  ) : (
                    signedUrl && (
                      <a
                        href={signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1560BD] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Fullscreen</span>
                      </a>
                    )
                  )}
                </div>

                {!activeDoc ? (
                  <div className="h-[360px] rounded-xl bg-[#F2F6FA] border border-dashed border-[#D6E2EE] flex items-center justify-center p-6 text-center text-sm text-[#1E3A5F]/70">
                    The applicant has not uploaded {activeGroup.label} yet.
                  </div>
                ) : activeDigitalNda ? (
                  <div className="max-h-[460px] overflow-y-auto rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] p-3 sm:p-4">
                    <NdaDocumentSheet
                      companyName={
                        activeDigitalNda.companyName ||
                        activeOrg?.name ||
                        'Subcontractor'
                      }
                      subSignerName={activeDigitalNda.subSignerName}
                      subSignedAt={activeDigitalNda.subSignedAt}
                      adminSignerName={activeDigitalNda.adminSignerName}
                      adminSignedAt={activeDigitalNda.adminSignedAt}
                    />
                  </div>
                ) : (
                  <div className="w-full h-[380px] sm:h-[460px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] overflow-hidden flex items-center justify-center">
                    {loadingPreview ? (
                      <p className="text-sm text-[#1E3A5F]/70 font-semibold">
                        Loading secure document preview...
                      </p>
                    ) : !signedUrl ? (
                      <p className="text-sm text-red-700 font-semibold">
                        Unable to load document preview.
                      </p>
                    ) : activeDocIsImage ? (
                      <img
                        src={signedUrl}
                        alt={activeGroup.label}
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <iframe
                        src={signedUrl}
                        title={activeGroup.label}
                        className="w-full h-full border-0"
                      />
                    )}
                  </div>
                )}

                {activeDoc && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="flex items-center gap-1 text-[11px] font-bold uppercase text-[#1E3A5F] mb-1">
                          <Calendar className="w-3.5 h-3.5 text-[#1560BD]" />
                          <span>Expiration Date</span>
                        </label>
                        <input
                          type="date"
                          value={docExpDate}
                          disabled={Boolean(activeDigitalNda)}
                          onChange={(e) => setDocExpDate(e.target.value)}
                          className="w-full min-h-[44px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] disabled:opacity-40 px-3 text-xs font-semibold text-[#1E3A5F] focus:outline-none focus:border-[#1560BD]"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={savingDoc}
                        onClick={() => handleDocDecision('Approved')}
                        className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer"
                      >
                        {savingDoc
                          ? 'Saving...'
                          : activeDigitalNda
                          ? 'Approve & Countersign NDA ✓'
                          : 'Approve Document ✓'}
                      </button>

                      <button
                        type="button"
                        disabled={savingDoc}
                        onClick={() => setShowRejectBox((prev) => !prev)}
                        className="min-h-[44px] rounded-xl bg-white hover:bg-red-50 border border-red-300 text-red-700 font-extrabold text-xs cursor-pointer"
                      >
                        Reject Document ✕
                      </button>
                    </div>

                    {showRejectBox && (
                      <div className="rounded-xl bg-red-50 border border-red-200 p-4 space-y-3">
                        <label className="block text-xs font-bold text-red-900">
                          Reason for Rejection (shown directly to the subcontractor)
                        </label>
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="e.g., COI is missing K.S. Trenchco as Certificate Holder"
                          className="w-full min-h-[44px] rounded-xl bg-white border border-red-300 px-3 text-xs text-[#1E3A5F] focus:outline-none focus:border-red-500"
                        />
                        <button
                          type="button"
                          disabled={savingDoc}
                          onClick={() => handleDocDecision('Rejected')}
                          className="min-h-[40px] px-5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer"
                        >
                          Confirm Rejection
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contact Modal */}
      {contactTarget && (
        <div className="fixed inset-0 z-50 bg-[#1E3A5F]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#fffb00] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#1560BD] text-white flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold truncate">
                  Contact {contactTarget.full_name || 'Applicant'}
                </h3>
                <p className="text-[11px] text-blue-100 truncate">
                  {contactTarget.email || 'No email'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContactTarget(null)}
                className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-[#10468C] cursor-pointer"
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
                      className="min-h-[42px] rounded-xl bg-[#1E3A5F] hover:bg-[#1560BD] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>
                    <a
                      href={`sms:${contactTarget.phone}`}
                      className="min-h-[42px] rounded-xl bg-[#1560BD] hover:bg-[#10468C] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Text</span>
                    </a>
                  </>
                ) : (
                  <div className="col-span-2 min-h-[42px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] text-[#1E3A5F]/60 text-xs font-semibold flex items-center justify-center">
                    No phone provided
                  </div>
                )}

                {contactTarget.email ? (
                  <a
                    href={`mailto:${contactTarget.email}?subject=K.S.%20Trenchco%20Application`}
                    className="min-h-[42px] rounded-xl bg-white border border-[#D6E2EE] hover:bg-[#F2F6FA] text-[#1560BD] text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email</span>
                  </a>
                ) : (
                  <div className="min-h-[42px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] text-[#1E3A5F]/60 text-xs font-semibold flex items-center justify-center">
                    No email
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E3A5F] mb-1">
                  Outreach Note (optional)
                </label>
                <textarea
                  rows={3}
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  placeholder="Left voicemail, waiting on callback..."
                  className="w-full rounded-xl border border-[#D6E2EE] bg-[#F2F6FA] px-3 py-2 text-xs text-[#1E3A5F] focus:outline-none focus:border-[#1560BD] focus:bg-white"
                />
              </div>

              <p className="text-[11px] text-[#1E3A5F]/70">
                Marking as Contacted clears the alert badge and moves this person to the Contacted tab until you Approve or Deny.
              </p>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setContactTarget(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#D6E2EE] text-[#1560BD] text-xs font-bold hover:bg-[#F2F6FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingId === contactTarget.id}
                  onClick={handleSaveContacted}
                  className="min-h-[40px] px-4 rounded-xl bg-[#1560BD] hover:bg-[#10468C] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-[#1E3A5F]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-red-200 shadow-2xl overflow-hidden">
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
                className="p-1.5 rounded-lg text-red-100 hover:text-white hover:bg-red-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#1E3A5F] mb-1">
                  Reason / Internal Note (optional)
                </label>
                <textarea
                  rows={3}
                  value={denyNote}
                  onChange={(e) => setDenyNote(e.target.value)}
                  placeholder="Missing required certs, no current openings..."
                  className="w-full rounded-xl border border-[#D6E2EE] bg-[#F2F6FA] px-3 py-2 text-xs text-[#1E3A5F] focus:outline-none focus:border-red-500 focus:bg-white"
                />
              </div>

              <p className="text-[11px] text-[#1E3A5F]/70">
                Denying clears the alert count and keeps a record under the Denied tab. You can still approve them later if needed.
              </p>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDenyTarget(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#D6E2EE] text-[#1E3A5F] text-xs font-bold hover:bg-[#F2F6FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingId === denyTarget.id}
                  onClick={handleConfirmDeny}
                  className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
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
