'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import PortalMenuDropdown from '@/components/PortalMenuDropdown'
import { ShieldCheck, Lock } from 'lucide-react'

interface AdminCommandHeaderProps {
  title: string
  subtitle?: string
  rightActions?: React.ReactNode
}

function formatDashboardHeading(
  fullName?: string | null,
  email?: string | null
): string {
  const fromName = (fullName || '').trim()
  const fromEmail = email
    ? email.split('@')[0].replace(/[._-]+/g, ' ').trim()
    : ''
  const firstWord = (fromName || fromEmail).split(/\s+/)[0] || ''

  if (!firstWord) return 'Dashboard'

  const capitalized =
    firstWord.charAt(0).toUpperCase() + firstWord.slice(1)

  return /[sS]$/.test(capitalized)
    ? `${capitalized}' Dashboard`
    : `${capitalized}'s Dashboard`
}

export default function AdminCommandHeader({
  title,
  subtitle,
  rightActions,
}: AdminCommandHeaderProps) {
  const [dashboardHeading, setDashboardHeading] = useState('Dashboard')
  const [roleLoaded, setRoleLoaded] = useState(false)
  const [isKathy, setIsKathy] = useState(false)
  const [isPayrollAuth, setIsPayrollAuth] = useState(false)

  useEffect(() => {
    let cancelled = false

    const loadRoleBadges = async () => {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user || cancelled) return

      const [{ data: prof }, { data: kathyRpc }, { data: payAllow }] =
        await Promise.all([
          supabase
            .from('profiles')
            .select('full_name, is_super_admin, can_view_payroll')
            .eq('id', user.id)
            .maybeSingle(),
          supabase.rpc('is_kathy_super_admin'),
          user.email
            ? supabase
                .rpc('is_payroll_authorized')
                .then(({ data }) => ({
                  data: data ? { email: 'authorized' } : null,
                }))
            : Promise.resolve({ data: null }),
        ])

      if (cancelled) return

      const metaName =
        typeof user.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name
          : null

      setDashboardHeading(
        formatDashboardHeading(prof?.full_name || metaName, user.email)
      )

      const superAdmin = Boolean(kathyRpc || prof?.is_super_admin)
      setIsKathy(superAdmin)
      setIsPayrollAuth(
        Boolean(superAdmin || prof?.can_view_payroll || payAllow?.email)
      )
      setRoleLoaded(true)
    }

    loadRoleBadges()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <header className="sticky top-0 z-30 bg-slate-950 text-white border-b-2 border-amber-400 shadow-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
        <div className="flex items-start sm:items-center justify-between gap-3">
          {/* Top-Left: KS Trenchco Command Center + User's Dashboard */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="p-2 rounded-xl bg-amber-400 text-slate-950 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400 whitespace-nowrap">
                  KS Trench Command Center
                </span>
                {roleLoaded && (
                  isKathy ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[10px] font-extrabold uppercase whitespace-nowrap">
                      <Lock className="w-2.5 h-2.5" />
                      Master Control
                    </span>
                  ) : isPayrollAuth ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-extrabold uppercase whitespace-nowrap">
                      <Lock className="w-2.5 h-2.5" />
                      Payroll &amp; Admin
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-bold uppercase whitespace-nowrap">
                      Operations Admin
                    </span>
                  )
                )}
              </div>
              <h1 className="text-base sm:text-lg font-extrabold text-white leading-tight truncate mt-0.5">
                {dashboardHeading}
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                {title}
                {subtitle ? ` • ${subtitle}` : ''}
              </p>
            </div>
          </div>

          {/* Right: Desktop Page Actions + Top-Right Menu Dropdown */}
          <div className="flex items-center gap-2 shrink-0">
            {rightActions && (
              <div className="hidden sm:flex items-center gap-2">
                {rightActions}
              </div>
            )}
            <PortalMenuDropdown variant="dark" align="right" />
          </div>
        </div>

        {/* Mobile row for page-specific actions so Menu stays pinned top-right */}
        {rightActions && (
          <div className="flex sm:hidden flex-wrap items-center gap-2 mt-2.5 pt-2.5 border-t border-slate-800">
            {rightActions}
          </div>
        )}
      </div>
    </header>
  )
}
