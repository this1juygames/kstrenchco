'use client'

import { useEffect, useState, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  CheckCircle2,
  Search,
  MapPin,
  Phone,
  Mail,
  Wrench,
  AlertTriangle,
  Users,
} from 'lucide-react'

interface VerifiedOrg {
  id: string
  name: string
  company_type: string | null
  base_city: string | null
  base_state: string | null
  operating_states: string[] | null
  specialties: string[] | null
  equipment_owned: string[] | null
  crew_count: number | null
  availability_status: string | null
  is_compliant: boolean | null
}

interface VerifiedWorker {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
  job_title: string | null
  worker_classification: string | null
  employment_type: string | null
  org_id: string | null
  is_active: boolean | null
  application_status?: string | null
}

interface ComplianceDocSummary {
  id: string
  org_id: string
  doc_type: string
  status: string
}

export default function VerifiedReadyDirectoryCard() {
  const supabase = createClient()

  const [loading, setLoading] = useState(true)
  const [orgs, setOrgs] = useState<VerifiedOrg[]>([])
  const [workers, setWorkers] = useState<VerifiedWorker[]>([])
  const [docs, setDocs] = useState<ComplianceDocSummary[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [filterType, setFilterType] = useState<'ALL' | 'SUBS' | 'CREW'>('ALL')

  useEffect(() => {
    const loadVerifiedDirectory = async () => {
      setLoading(true)
      const [orgsRes, profRes, docsRes] = await Promise.all([
        supabase.from('organizations').select('*').order('name', { ascending: true }),
        supabase
          .from('profiles')
          .select(
            'id, full_name, email, phone, job_title, worker_classification, employment_type, org_id, is_active, application_status'
          )
          .order('full_name', { ascending: true }),
        supabase.from('compliance_docs').select('id, org_id, doc_type, status'),
      ])

      if (orgsRes.data) setOrgs(orgsRes.data as VerifiedOrg[])
      if (profRes.data) setWorkers(profRes.data as VerifiedWorker[])
      if (docsRes.data) setDocs(docsRes.data as ComplianceDocSummary[])
      setLoading(false)
    }

    loadVerifiedDirectory()
  }, [supabase])

  // Separate Verified & Ready vs Pending Review
  const { verifiedSubs, verifiedCrew, pendingOrgsCount, pendingDocsCount } = useMemo(() => {
    const approvedByOrg: Record<string, Set<string>> = {}
    let pendingDocs = 0

    for (const d of docs) {
      if (d.status === 'Pending') pendingDocs += 1
      if (d.status === 'Approved') {
        if (!approvedByOrg[d.org_id]) approvedByOrg[d.org_id] = new Set()
        approvedByOrg[d.org_id].add(d.doc_type)
      }
    }

    const readySubs: VerifiedOrg[] = []
    let pendingOrgs = 0

    for (const org of orgs) {
      if (org.company_type === 'In_House') continue
      const approvedCount = approvedByOrg[org.id]?.size || 0
      if (org.is_compliant || approvedCount >= 4) {
        readySubs.push(org)
      } else {
        pendingOrgs += 1
      }
    }

    const readyCrew = workers.filter((w) => {
      const isApproved =
        !w.application_status || w.application_status === 'approved'
      const isInHouseWorker =
        w.employment_type === 'In_House' ||
        (w.worker_classification === 'W2_In_House' &&
          w.employment_type !== 'Subcontractor')
      return w.is_active !== false && isApproved && isInHouseWorker
    })

    return {
      verifiedSubs: readySubs,
      verifiedCrew: readyCrew,
      pendingOrgsCount: pendingOrgs,
      pendingDocsCount: pendingDocs,
    }
  }, [orgs, workers, docs])

  const q = searchQuery.trim().toLowerCase()

  const filteredSubs = verifiedSubs.filter((s) => {
    if (filterType === 'CREW') return false
    if (!q) return true
    const haystack = [
      s.name,
      s.base_city,
      s.base_state,
      ...(s.operating_states || []),
      ...(s.specialties || []),
      ...(s.equipment_owned || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })

  const filteredCrew = verifiedCrew.filter((w) => {
    if (filterType === 'SUBS') return false
    if (!q) return true
    const haystack = [
      w.full_name,
      w.email,
      w.phone,
      w.job_title,
      w.worker_classification,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })

  const totalReady = filteredSubs.length + filteredCrew.length

  return (
    <section className="bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-extrabold uppercase">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Verified &amp; Ready to Work ({verifiedSubs.length + verifiedCrew.length})
            </span>
            {(pendingOrgsCount > 0 || pendingDocsCount > 0) && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                <AlertTriangle className="w-3 h-3 text-amber-600" />
                Separated from {pendingOrgsCount} Pending Sub(s) • {pendingDocsCount} Pending Doc(s)
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
            Dispatch-Ready Subcontractors &amp; Verified Crews
          </h2>
          <p className="text-xs text-slate-500">
            Instant lookup of fully verified companies and cleared field crew ready for immediate job assignment.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          {(
            [
              { id: 'ALL', label: `All Ready (${verifiedSubs.length + verifiedCrew.length})` },
              { id: 'SUBS', label: `Subcontractors (${verifiedSubs.length})` },
              { id: 'CREW', label: `In-House / 1099 (${verifiedCrew.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-extrabold transition ${
                filterType === tab.id
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search verified companies, crew names, Flagging, Directional Boring, SC/NC, or equipment..."
          className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
        />
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 py-4">Loading verified directory...</p>
      ) : totalReady === 0 ? (
        <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
          No verified contractors or crew members match &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
          {filteredSubs.map((sub) => {
            const primaryContact = workers.find((w) => w.org_id === sub.id)
            return (
              <div
                key={`sub-${sub.id}`}
                className="p-3.5 rounded-xl bg-emerald-50/40 border border-emerald-200 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                      {sub.name}
                    </h3>
                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase">
                      Verified Sub
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {[sub.base_city, sub.base_state].filter(Boolean).join(', ') || 'Multi-State'}{' '}
                      • {sub.crew_count || 1} Crew(s)
                    </span>
                  </p>

                  {primaryContact && (
                    <div className="text-[11px] text-slate-700 space-y-0.5 pt-1">
                      {primaryContact.full_name && (
                        <p className="font-bold">{primaryContact.full_name}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-slate-600">
                        {primaryContact.phone && (
                          <a
                            href={`tel:${primaryContact.phone}`}
                            className="inline-flex items-center gap-1 hover:text-blue-700"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{primaryContact.phone}</span>
                          </a>
                        )}
                        {primaryContact.email && (
                          <a
                            href={`mailto:${primaryContact.email}`}
                            className="inline-flex items-center gap-1 hover:text-blue-700 truncate"
                          >
                            <Mail className="w-3 h-3" />
                            <span className="truncate">{primaryContact.email}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {sub.specialties && sub.specialties.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-emerald-200/70">
                    {sub.specialties.slice(0, 3).map((sp) => (
                      <span
                        key={sp}
                        className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[10px] font-bold text-slate-700"
                      >
                        {sp}
                      </span>
                    ))}
                    {sub.specialties.length > 3 && (
                      <span className="px-2 py-0.5 rounded bg-white text-[10px] font-bold text-slate-500">
                        +{sub.specialties.length - 3} more
                      </span>
                    )}
                  </div>
                )}
              </div>
            )
          })}

          {filteredCrew.map((member) => (
            <div
              key={`crew-${member.id}`}
              className="p-3.5 rounded-xl bg-blue-50/40 border border-blue-200 flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {member.full_name || member.email || 'Field Crew'}
                  </h3>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      member.worker_classification === '1099_Day_Rate'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {member.worker_classification === '1099_Day_Rate'
                      ? '1099 Day-Rate'
                      : 'W-2 In-House'}
                  </span>
                </div>

                <p className="text-xs font-bold text-blue-800 flex items-center gap-1">
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>{member.job_title || 'Field Crew Member'}</span>
                </p>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 pt-1">
                  {member.phone && (
                    <a
                      href={`tel:${member.phone}`}
                      className="inline-flex items-center gap-1 hover:text-blue-700"
                    >
                      <Phone className="w-3 h-3" />
                      <span>{member.phone}</span>
                    </a>
                  )}
                  {member.email && (
                    <a
                      href={`mailto:${member.email}`}
                      className="inline-flex items-center gap-1 hover:text-blue-700 truncate"
                    >
                      <Mail className="w-3 h-3" />
                      <span className="truncate">{member.email}</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="pt-1 border-t border-blue-200/70 flex items-center justify-between text-[10px] font-extrabold text-emerald-700 uppercase">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  Cleared for Dispatch
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
