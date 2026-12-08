'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import {
  Landmark,
  Lock,
  Eye,
  EyeOff,
  FileText,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from 'lucide-react'

export interface AdminDirectDepositRow {
  id: string
  user_id: string
  org_id: string | null
  account_scope: 'Individual' | 'Business'
  account_holder_name: string
  bank_name: string
  account_type: 'Checking' | 'Savings'
  routing_number: string
  account_number: string
  account_last4: string
  voided_check_path: string | null
  payroll_verified: boolean
  payroll_verified_at: string | null
  updated_at: string
  profile?: {
    full_name: string | null
    email: string | null
    job_title: string | null
    employment_type: string | null
  } | null
  organization?: {
    name: string | null
    company_type: string | null
  } | null
}

interface DirectDepositPayrollPanelProps {
  /** Optional: filter to a single organization (e.g., inside Subcontractor Dossier) */
  filterOrgId?: string | null
  /** Optional: filter to a single user (e.g., inside Employee Dossier) */
  filterUserId?: string | null
  /** Compact embedded mode for inside modals */
  compact?: boolean
}

export default function DirectDepositPayrollPanel({
  filterOrgId,
  filterUserId,
  compact = false,
}: DirectDepositPayrollPanelProps) {
  const supabase = createClient()

  const [checkingAccess, setCheckingAccess] = useState(true)
  const [isAuthorized, setIsAuthorized] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [rows, setRows] = useState<AdminDirectDepositRow[]>([])
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'Individual' | 'Business'>('ALL')
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({})
  const [verifyingId, setVerifyingId] = useState<string | null>(null)
  const [openingDocId, setOpeningDocId] = useState<string | null>(null)

  const checkAccessAndLoad = async () => {
    setCheckingAccess(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setIsAuthorized(false)
      setCheckingAccess(false)
      return
    }
    setCurrentUserId(user.id)

    const [{ data: profile }, { data: allowRow }] = await Promise.all([
      supabase
        .from('profiles')
        .select('can_view_payroll')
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

    const allowed = Boolean(profile?.can_view_payroll || allowRow?.email)
    setIsAuthorized(allowed)

    if (!allowed) {
      setRows([])
      setCheckingAccess(false)
      return
    }

    let query = supabase
      .from('direct_deposit_accounts')
      .select(
        `
        *,
        organization:organizations (
          name,
          company_type
        )
      `
      )
      .order('updated_at', { ascending: false })

    if (filterOrgId) {
      query = query.eq('org_id', filterOrgId)
    }
    if (filterUserId) {
      query = query.eq('user_id', filterUserId)
    }

    const { data: ddRows, error } = await query

    if (error) {
      triggerErrorPopup(`Could not load direct deposit records: ${error.message}`, 'Payroll Load Error')
      setCheckingAccess(false)
      return
    }

    const rawList = (ddRows || []) as AdminDirectDepositRow[]
    const userIds = Array.from(new Set(rawList.map((r) => r.user_id).filter(Boolean)))

    let profileMap: Record<
      string,
      {
        full_name: string | null
        email: string | null
        job_title: string | null
        employment_type: string | null
      }
    > = {}

    if (userIds.length > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, full_name, email, job_title, employment_type')
        .in('id', userIds)

      if (profs) {
        for (const p of profs) {
          profileMap[p.id] = {
            full_name: p.full_name,
            email: p.email,
            job_title: p.job_title,
            employment_type: p.employment_type,
          }
        }
      }
    }

    const merged = rawList.map((r) => ({
      ...r,
      organization: Array.isArray(r.organization) ? r.organization[0] || null : r.organization,
      profile: profileMap[r.user_id] || null,
    }))

    setRows(merged)
    setCheckingAccess(false)
  }

  useEffect(() => {
    checkAccessAndLoad()
  }, [filterOrgId, filterUserId])

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleViewVoidedCheck = async (row: AdminDirectDepositRow) => {
    if (!row.voided_check_path) return
    setOpeningDocId(row.id)
    const { data, error } = await supabase.storage
      .from('direct-deposit-docs')
      .createSignedUrl(row.voided_check_path, 120)
    setOpeningDocId(null)

    if (error || !data?.signedUrl) {
      triggerErrorPopup(
        'Unable to generate secure link for this voided check.',
        'Document Access Failed'
      )
      return
    }

    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  const handleMarkPayrollVerified = async (row: AdminDirectDepositRow) => {
    if (!currentUserId) return
    setVerifyingId(row.id)
    const nextVerified = !row.payroll_verified
    const { error } = await supabase
      .from('direct_deposit_accounts')
      .update({
        payroll_verified: nextVerified,
        payroll_verified_by: nextVerified ? currentUserId : null,
        payroll_verified_at: nextVerified ? new Date().toISOString() : null,
      })
      .eq('id', row.id)

    setVerifyingId(null)

    if (error) {
      triggerErrorPopup(`Could not update payroll status: ${error.message}`, 'Update Failed')
      return
    }

    setRows((prev) =>
      prev.map((item) =>
        item.id === row.id
          ? {
              ...item,
              payroll_verified: nextVerified,
              payroll_verified_at: nextVerified ? new Date().toISOString() : null,
            }
          : item
      )
    )

    triggerSuccessPopup(
      nextVerified
        ? `Marked ${row.account_holder_name} as verified in payroll.`
        : `Reset ${row.account_holder_name} to pending payroll entry.`,
      nextVerified ? 'Payroll Verified' : 'Status Updated'
    )
  }

  // Strictly render nothing for unauthorized admins (e.g., Will)
  if (checkingAccess || !isAuthorized) {
    return null
  }

  const visibleRows = rows.filter((r) =>
    scopeFilter === 'ALL' ? true : r.account_scope === scopeFilter
  )

  return (
    <section
      className={
        compact
          ? 'p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3 print:hidden'
          : 'bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-xl p-4 sm:p-6 shadow-xs space-y-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-extrabold uppercase tracking-wide">
            <Lock className="w-3 h-3" />
            Kathy &amp; Kyle Restricted Vault
          </span>
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 mt-1 flex items-center gap-2">
            <Landmark className="w-4 h-4 text-emerald-600" />
            <span>
              {compact
                ? 'Direct Deposit / ACH Banking Info'
                : 'Direct Deposit & Payroll Routing Vault'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Protected by database row-level security. Only Kathy, Kyle, and the account holder can view these numbers.
          </p>
        </div>

        {!compact && !filterOrgId && !filterUserId && (
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(['ALL', 'Individual', 'Business'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setScopeFilter(tab)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  scopeFilter === tab
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'ALL'
                  ? `All (${rows.length})`
                  : tab === 'Individual'
                    ? `In-House (${rows.filter((r) => r.account_scope === 'Individual').length})`
                    : `Subcontractors (${rows.filter((r) => r.account_scope === 'Business').length})`}
              </button>
            ))}
          </div>
        )}
      </div>

      {visibleRows.length === 0 ? (
        <div className="p-4 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
          <span>No direct deposit information has been submitted here yet.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRows.map((row) => {
            const isRevealed = Boolean(revealedIds[row.id])
            const displayOwner =
              row.account_scope === 'Business'
                ? row.organization?.name || row.account_holder_name
                : row.profile?.full_name || row.account_holder_name

            return (
              <div
                key={row.id}
                className="p-4 rounded-xl bg-white border border-slate-200 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900">
                        {displayOwner}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          row.account_scope === 'Individual'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {row.account_scope === 'Individual'
                          ? row.profile?.job_title || 'In-House Employee'
                          : 'Subcontractor ACH'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Account Holder: <strong>{row.account_holder_name}</strong> •{' '}
                      {row.bank_name} ({row.account_type})
                    </p>
                  </div>

                  {row.payroll_verified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Entered in Payroll
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                      <Clock className="w-3.5 h-3.5" />
                      Needs Payroll Entry
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs">
                  <div>
                    <span className="block font-sans text-[10px] font-bold uppercase text-slate-500">
                      9-Digit Routing Number
                    </span>
                    <span className="text-sm font-extrabold text-slate-900">
                      {isRevealed ? row.routing_number : `•••••${row.routing_number.slice(-4)}`}
                    </span>
                  </div>

                  <div>
                    <span className="block font-sans text-[10px] font-bold uppercase text-slate-500">
                      Bank Account Number
                    </span>
                    <span className="text-sm font-extrabold text-slate-900">
                      {isRevealed ? row.account_number : `••••••••${row.account_last4}`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleReveal(row.id)}
                    className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-800 flex items-center gap-1.5"
                  >
                    {isRevealed ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                        <span>Mask Numbers</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-blue-600" />
                        <span>Reveal Routing &amp; Account #</span>
                      </>
                    )}
                  </button>

                  {row.voided_check_path && (
                    <button
                      type="button"
                      disabled={openingDocId === row.id}
                      onClick={() => handleViewVoidedCheck(row)}
                      className="min-h-[40px] px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-extrabold text-blue-800 flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>
                        {openingDocId === row.id ? 'Opening...' : 'View Voided Check'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={verifyingId === row.id}
                    onClick={() => handleMarkPayrollVerified(row)}
                    className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 ml-auto transition ${
                      row.payroll_verified
                        ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {row.payroll_verified
                        ? 'Unmark Verified'
                        : 'Mark Entered in Payroll'}
                    </span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
