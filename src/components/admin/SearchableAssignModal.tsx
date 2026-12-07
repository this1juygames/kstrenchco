'use client'

import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  Search,
  X,
  ShieldCheck,
  AlertCircle,
  MapPin,
  Users,
  Wrench,
  CheckCircle2,
  Building2,
} from 'lucide-react'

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
  orgs: AssignableOrg[]
  onClose: () => void
  onAssigned: (assignedOrgName: string | null) => Promise<void>
}

export default function SearchableAssignModal({
  jobId,
  jobTitle,
  jobNumber,
  jobState,
  currentAssignedOrgId,
  orgs,
  onClose,
  onAssigned,
}: SearchableAssignModalProps) {
  const supabase = createClient()
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'IN_HOUSE' | 'VERIFIED_SUBS'>('ALL')
  const [stateOnly, setStateOnly] = useState(false)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const filteredOrgs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return orgs.filter((org) => {
      const isInHouse = org.company_type === 'In_House'
      if (typeFilter === 'IN_HOUSE' && !isInHouse) return false
      if (typeFilter === 'VERIFIED_SUBS' && (isInHouse || !org.is_compliant)) return false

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
  }, [orgs, searchQuery, typeFilter, stateOnly, jobState])

  const handleSelectOrg = async (org: AssignableOrg | null) => {
    setSavingId(org ? org.id : 'UNASSIGN')
    setErrorMsg(null)

    const { error } = await supabase
      .from('jobs')
      .update({
        assigned_org_id: org ? org.id : null,
        status: org ? 'Assigned' : 'Open',
      })
      .eq('id', jobId)

    setSavingId(null)

    if (error) {
      setErrorMsg(`Assignment failed: ${error.message}`); triggerErrorPopup(`Assignment failed: ${error.message}`, "Assignment Failed")
      return
    }

    await onAssigned(org ? org.name : null)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92vh] bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
              Admin Dispatch • Searchable Crew &amp; Subcontractor Database
            </span>
            <h3 className="text-base sm:text-lg font-extrabold mt-0.5">
              Assign: {jobTitle} {jobNumber ? `(#${jobNumber})` : ''}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Search by company name, city, state, trade specialty, or equipment to dispatch this job.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, city, state, HDD boring, trenching, excavator..."
              className="w-full min-h-[46px] pl-10 pr-4 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTypeFilter('ALL')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  typeFilter === 'ALL'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                All Crews &amp; Subs ({orgs.length})
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter('IN_HOUSE')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  typeFilter === 'IN_HOUSE'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                In-House Crews
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter('VERIFIED_SUBS')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  typeFilter === 'VERIFIED_SUBS'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                Approved Subcontractors
              </button>
            </div>

            {jobState && (
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stateOnly}
                  onChange={(e) => setStateOnly(e.target.checked)}
                  className="w-4 h-4 rounded"
                />
                <span>Licensed / Operating in {jobState}</span>
              </label>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Scrollable Contractor & Crew Database List */}
        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          {currentAssignedOrgId && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-950">
                Currently assigned. Need to return this job to the open bid board?
              </span>
              <button
                type="button"
                disabled={savingId === 'UNASSIGN'}
                onClick={() => handleSelectOrg(null)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-amber-400 text-amber-950 font-extrabold text-xs hover:bg-amber-100 shrink-0"
              >
                {savingId === 'UNASSIGN' ? 'Updating...' : 'Unassign (Re-Open)'}
              </button>
            </div>
          )}

          {filteredOrgs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              No crews or subcontractors match your search filters.
            </div>
          ) : (
            filteredOrgs.map((org) => {
              const isInHouse = org.company_type === 'In_House'
              const isCurrent = org.id === currentAssignedOrgId
              const allEquip = [...(org.equipment_owned || []), ...(org.equipment_leased || [])]

              return (
                <div
                  key={org.id}
                  className={`p-4 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isCurrent
                      ? 'bg-emerald-50/70 border-emerald-400'
                      : 'bg-white border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-extrabold ${
                          isInHouse
                            ? 'bg-slate-900 text-amber-300'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {isInHouse ? 'IN-HOUSE CREW' : 'SUBCONTRACTOR'}
                      </span>

                      <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span>{org.name}</span>
                      </h4>

                      {org.is_compliant ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          <ShieldCheck className="w-3 h-3" /> Approved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                          <AlertCircle className="w-3 h-3" /> Docs Pending
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-blue-600" />
                        {org.base_city || 'HQ'}, {org.base_state || 'SC'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-blue-600" />
                        {org.crew_count || 1} Crew(s)
                      </span>
                      {allEquip.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Wrench className="w-3.5 h-3.5 text-blue-600" />
                          {allEquip.slice(0, 2).join(', ')}
                          {allEquip.length > 2 ? ` +${allEquip.length - 2}` : ''}
                        </span>
                      )}
                    </div>

                    {org.specialties && org.specialties.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {org.specialties.slice(0, 4).map((sp) => (
                          <span
                            key={sp}
                            className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium text-slate-700"
                          >
                            {sp}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={savingId === org.id}
                    onClick={() => handleSelectOrg(org)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 shrink-0 transition ${
                      isCurrent
                        ? 'bg-emerald-600 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 text-amber-300" />
                    <span>
                      {savingId === org.id
                        ? 'Assigning...'
                        : isCurrent
                        ? 'Assigned ✓'
                        : 'Assign to Job'}
                    </span>
                  </button>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
