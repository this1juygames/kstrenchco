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

function getInitials(fullName?: string | null, email?: string | null): string {
  const cleanName = (fullName || "").trim();
  const nameParts = cleanName.split(/\s+/).filter(Boolean);
  if (nameParts.length >= 2) {
    return `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase();
  }
  const emailLocal = (email || "").split("@")[0].replace(/[._-]+/g, " ").trim();
  const emailParts = emailLocal.split(/\s+/).filter(Boolean);
  if (emailParts.length >= 2) {
    return `${emailParts[0][0]}${emailParts[emailParts.length - 1][0]}`.toUpperCase();
  }
  if (cleanName.length >= 2) return cleanName.slice(0, 2).toUpperCase();
  return (emailLocal.slice(0, 2) || "KS").toUpperCase();
}

export default function AdminCommandHeader({
  title,
  subtitle,
  rightActions,
}: AdminCommandHeaderProps) {
  const [dashboardHeading, setDashboardHeading] = useState('Dashboard')
  const [initials, setInitials] = useState('KS')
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

      const resolvedName = prof?.full_name || metaName
      setDashboardHeading(formatDashboardHeading(resolvedName, user.email))
      setInitials(getInitials(resolvedName, user.email))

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

  const roleBadgeText = !roleLoaded
    ? null
    : isKathy
      ? 'MASTER CONTROL'
      : isPayrollAuth
        ? 'PAYROLL & ADMIN'
        : 'OPERATIONS'

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-800/80 bg-[#0B1220] text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1560BD] text-white shadow-sm ring-1 ring-white/15">
            {isKathy ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <span className="text-xs font-extrabold tracking-tight">KS</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300">
                KS Trench Command Center
              </span>
              {roleBadgeText && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#1560BD]/30 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-blue-200">
                  {isPayrollAuth && !isKathy && (
                    <Lock className="h-2.5 w-2.5" />
                  )}
                  {roleBadgeText}
                </span>
              )}
            </div>
            <h1 className="truncate text-base font-bold leading-tight text-white sm:text-lg">
              {title || dashboardHeading}
            </h1>
            {subtitle && (
              <p className="hidden truncate text-xs text-slate-400 sm:block">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {rightActions}
          <div
            className="hidden h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-slate-800 text-xs font-bold text-slate-100 sm:flex"
            aria-hidden="true"
          >
            {initials}
          </div>
          <PortalMenuDropdown />
        </div>
      </div>
    </header>
  )
}
