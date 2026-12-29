'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  Menu,
  X,
  ChevronDown,
  Briefcase,
  Users,
  Wrench,
  DollarSign,
  FileCheck2,
  ClipboardList,
  AlertTriangle,
  LayoutDashboard,
  UserCheck,
  CreditCard,
  Receipt,
  LogOut,
  LogIn,
  Lock,
  ShieldCheck,
} from 'lucide-react'

type AccountKind = 'loading' | 'admin' | 'in_house' | 'subcontractor' | 'guest'

interface MenuItem {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  group: 'primary' | 'secondary'
  badgeCount?: number
  match: (pathname: string, tab: string, report: string, hash: string) => boolean
}

interface PortalMenuDropdownProps {
  variant?: 'dark' | 'light'
  align?: 'left' | 'right'
}

function getInitials(fullName?: string | null, email?: string | null): string {
  const cleanName = (fullName || '').trim()
  const nameParts = cleanName.split(/\s+/).filter(Boolean)
  if (nameParts.length >= 2) {
    return `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`.toUpperCase()
  }
  const emailLocal = (email || '').split('@')[0].replace(/[._-]+/g, ' ').trim()
  const emailParts = emailLocal.split(/\s+/).filter(Boolean)
  if (emailParts.length >= 2) {
    return `${emailParts[0][0]}${emailParts[emailParts.length - 1][0]}`.toUpperCase()
  }
  if (cleanName.length >= 2) return cleanName.slice(0, 2).toUpperCase()
  return (emailLocal.slice(0, 2) || 'KS').toUpperCase()
}

export default function PortalMenuDropdown({
  variant = 'dark',
  align = 'right',
}: PortalMenuDropdownProps) {
  const pathname = usePathname()
  const router = useRouter()
  const menuRef = useRef<HTMLDivElement>(null)

  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [currentTab, setCurrentTab] = useState('')
  const [currentReport, setCurrentReport] = useState('')
  const [currentHash, setCurrentHash] = useState('')
  const [accountKind, setAccountKind] = useState<AccountKind>('loading')
  const [displayName, setDisplayName] = useState('')
  const [displayEmail, setDisplayEmail] = useState('')
  const [badgeLabel, setBadgeLabel] = useState('')
  const [isKathy, setIsKathy] = useState(false)
  const [isPayrollAuth, setIsPayrollAuth] = useState(false)
  const [pendingInHouseApps, setPendingInHouseApps] = useState(0)
  const [pendingSubApps, setPendingSubApps] = useState(0)

  const loadPendingCounts = useCallback(async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('profiles')
        .select('role, employment_type, application_status')
        .eq('application_status', 'pending')

      if (error || !data) return

      let inHouse = 0
      let sub = 0
      for (const row of data as {
        role: string | null
        employment_type: string | null
      }[]) {
        if (row.role === 'Admin' || row.role === 'Internal_Admin') continue
        if (row.employment_type === 'In_House') inHouse += 1
        else sub += 1
      }
      setPendingInHouseApps(inHouse)
      setPendingSubApps(sub)
    } catch {
      // Ignore if application_status column is not yet added
    }
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setCurrentTab(params.get('tab') || '')
    setCurrentReport(params.get('report') || '')
    setCurrentHash(window.location.hash || '')
  }, [pathname, open])

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const loadAccount = async () => {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (cancelled) return

      if (!user) {
        setIsKathy(false)
        setIsPayrollAuth(false)
        setPendingInHouseApps(0)
        setPendingSubApps(0)
        setAccountKind('guest')
        setDisplayName('Guest')
        setDisplayEmail('')
        setBadgeLabel('Public Access')
        return
      }

      const { data: prof } = await supabase
        .from('profiles')
        .select('full_name, role, org_id, is_super_admin, can_view_payroll')
        .eq('id', user.id)
        .maybeSingle()

      if (cancelled) return

      const name = prof?.full_name || user.email || 'Account'
      setDisplayName(name)
      setDisplayEmail(user.email || '')

      if (prof?.role === 'Admin' || prof?.role === 'Internal_Admin') {
        let superAdmin = Boolean(prof?.is_super_admin)
        let payAuth = Boolean(superAdmin || prof?.can_view_payroll)

        try {
          const { data: kathyRpc } = await supabase.rpc('is_kathy_super_admin')
          if (kathyRpc) superAdmin = true
        } catch {
          // Keep profile flag fallback
        }

        try {
          const { data: payRpc } = await supabase.rpc('is_payroll_authorized')
          if (payRpc) payAuth = true
        } catch {
          // Keep profile flag fallback
        }

        if (cancelled) return

        setIsKathy(superAdmin)
        setIsPayrollAuth(superAdmin || payAuth)
        setAccountKind('admin')
        setBadgeLabel(
          superAdmin
            ? 'Master Control'
            : payAuth
              ? 'Payroll & Admin'
              : 'Operations Admin'
        )
        await loadPendingCounts()
        return
      }

      setIsKathy(false)
      setIsPayrollAuth(false)
      setPendingInHouseApps(0)
      setPendingSubApps(0)

      let isInHouse = prof?.role === 'Field_Crew'
      if (!isInHouse && prof?.org_id) {
        const { data: org } = await supabase
          .from('organizations')
          .select('company_type')
          .eq('id', prof.org_id)
          .maybeSingle()
        if (org?.company_type === 'In_House') {
          isInHouse = true
        }
      }

      if (cancelled) return

      if (isInHouse) {
        setAccountKind('in_house')
        setBadgeLabel('In-House Crew')
      } else {
        setAccountKind('subcontractor')
        setBadgeLabel('Subcontractor')
      }
    }

    loadAccount()
    return () => {
      cancelled = true
    }
  }, [pathname, loadPendingCounts])

  useEffect(() => {
    if (accountKind !== 'admin') return
    const refresh = () => {
      loadPendingCounts()
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('kstrench:apps-updated', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('kstrench:apps-updated', refresh)
    }
  }, [accountKind, loadPendingCounts])

  const handleNavigate = (href: string) => {
    setOpen(false)
    const [pathWithQuery, rawHash] = href.split('#')
    const [targetPath, rawQuery] = pathWithQuery.split('?')
    const params = new URLSearchParams(rawQuery || '')
    const nextHash = rawHash ? `#${rawHash}` : ''

    setCurrentTab(params.get('tab') || '')
    setCurrentReport(params.get('report') || '')
    setCurrentHash(nextHash)

    if (targetPath === pathname && rawHash) {
      const el = document.getElementById(rawHash)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }

    window.dispatchEvent(
      new CustomEvent('kstrench:menu-nav', {
        detail: {
          path: targetPath,
          tab: params.get('tab') || '',
          report: params.get('report') || '',
          hash: nextHash,
        },
      })
    )

    router.push(href)
  }

  const handleSignOut = async () => {
    setSigningOut(true)
    setOpen(false)
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const totalPendingApps = pendingInHouseApps + pendingSubApps

  const adminItems: MenuItem[] = [
    {
      label: 'Dashboard',
      href: '/admin',
      icon: LayoutDashboard,
      group: 'primary',
      badgeCount: totalPendingApps,
      match: (p) => p === '/admin',
    },
    {
      label: 'Jobs & Dispatch',
      href: '/admin/jobs',
      icon: Briefcase,
      group: 'primary',
      match: (p) => p === '/admin/jobs',
    },
    {
      label: 'Global Reports',
      href: '/admin/reports',
      icon: ClipboardList,
      group: 'primary',
      match: (p) => p === '/admin/reports',
    },
    {
      label: 'Verified Companies',
      href: '/admin/subcontractors',
      icon: Users,
      group: 'primary',
      badgeCount: pendingSubApps,
      match: (p) => p === '/admin/subcontractors',
    },
    {
      label: 'Crews & Switching',
      href: '/admin/in-house?tab=roster',
      icon: Wrench,
      group: 'primary',
      badgeCount: pendingInHouseApps,
      match: (p, t) => p === '/admin/in-house' && t !== 'payroll',
    },
    {
      label: 'Compliance Queue',
      href: '/admin/compliance',
      icon: FileCheck2,
      group: 'primary',
      match: (p) => p === '/admin/compliance',
    },
    ...(isPayrollAuth
      ? [
          {
            label: 'Payroll & Invoices',
            href: '/admin/in-house?tab=payroll',
            icon: DollarSign,
            group: 'secondary' as const,
            match: (p: string, t: string) =>
              p === '/admin/in-house' && t === 'payroll',
          },
        ]
      : []),
  ]

  const inHouseItems: MenuItem[] = [
    {
      label: 'My Dashboard',
      href: '/dashboard',
      icon: LayoutDashboard,
      group: 'primary',
      match: (p, _t, _r, h) => p === '/dashboard' && h !== '#account',
    },
    {
      label: 'My Assigned Jobs',
      href: '/dashboard/jobs',
      icon: Briefcase,
      group: 'primary',
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === '',
    },
    {
      label: 'Daily Reports (Dailies)',
      href: '/dashboard/jobs?report=daily',
      icon: ClipboardList,
      group: 'primary',
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === 'daily',
    },
    {
      label: 'Daily Damage Reports',
      href: '/dashboard/jobs?report=damage',
      icon: AlertTriangle,
      group: 'primary',
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === 'damage',
    },
    {
      label: 'Account & Direct Deposit',
      href: '/dashboard#account',
      icon: CreditCard,
      group: 'secondary',
      match: (p, _t, _r, h) => p === '/dashboard' && h === '#account',
    },
    {
      label: 'Job Board',
      href: '/jobs',
      icon: Wrench,
      group: 'secondary',
      match: (p) => p === '/jobs',
    },
  ]

  const subItems: MenuItem[] = [
    {
      label: 'My Dashboard',
      href: '/dashboard',
      icon: LayoutDashboard,
      group: 'primary',
      match: (p, _t, _r, h) =>
        p === '/dashboard' && h !== '#account' && h !== '#compliance',
    },
    {
      label: 'My Jobs',
      href: '/dashboard/jobs',
      icon: Briefcase,
      group: 'primary',
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === '',
    },
    {
      label: 'Daily Reports (Dailies)',
      href: '/dashboard/jobs?report=daily',
      icon: ClipboardList,
      group: 'primary',
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === 'daily',
    },
    {
      label: 'Damage Reports',
      href: '/dashboard/jobs?report=damage',
      icon: AlertTriangle,
      group: 'primary',
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === 'damage',
    },
    {
      label: 'Compliance Vault',
      href: '/dashboard#compliance',
      icon: ShieldCheck,
      group: 'primary',
      match: (p, _t, _r, h) => p === '/dashboard' && h === '#compliance',
    },
    {
      label: 'Invoices',
      href: '/dashboard/invoices',
      icon: Receipt,
      group: 'secondary',
      match: (p) => p === '/dashboard/invoices',
    },
    {
      label: 'Account & Direct Deposit',
      href: '/dashboard#account',
      icon: CreditCard,
      group: 'secondary',
      match: (p, _t, _r, h) => p === '/dashboard' && h === '#account',
    },
    {
      label: 'Edit Capabilities',
      href: '/onboarding',
      icon: UserCheck,
      group: 'secondary',
      match: (p) => p === '/onboarding',
    },
    {
      label: 'Job Board',
      href: '/jobs',
      icon: Wrench,
      group: 'secondary',
      match: (p) => p === '/jobs',
    },
  ]

  const guestItems: MenuItem[] = [
    {
      label: 'Job Board',
      href: '/jobs',
      icon: Briefcase,
      group: 'primary',
      match: (p) => p === '/jobs',
    },
  ]

  const menuItems =
    accountKind === 'admin'
      ? adminItems
      : accountKind === 'in_house'
        ? inHouseItems
        : accountKind === 'subcontractor'
          ? subItems
          : guestItems

  const primaryItems = menuItems.filter((item) => item.group === 'primary')
  const secondaryItems = menuItems.filter((item) => item.group === 'secondary')

  const triggerClasses =
    variant === 'dark'
      ? 'bg-white hover:bg-slate-100 text-slate-900 border-slate-200'
      : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200'

  const alignClasses = align === 'left' ? 'left-0' : 'right-0'
  const initials = getInitials(displayName, displayEmail)

  const primaryGroupLabel =
    accountKind === 'admin' ? 'Operations' : 'Navigation'
  const secondaryGroupLabel =
    accountKind === 'admin' ? 'Admin & Pay' : 'Account'

  const renderMenuButton = (item: MenuItem) => {
    const Icon = item.icon
    const active = item.match(pathname, currentTab, currentReport, currentHash)
    return (
      <button
        key={item.href}
        type="button"
        role="menuitem"
        onClick={() => handleNavigate(item.href)}
        className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center gap-2.5 transition touch-manipulation ${
          active
            ? 'bg-slate-100 text-slate-900 font-semibold'
            : 'text-slate-700 hover:bg-slate-50 font-medium'
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${
            active ? 'text-[#1560BD]' : 'text-slate-500'
          }`}
        />
        <span className="text-sm leading-tight truncate flex-1">
          {item.label}
        </span>
        {item.badgeCount && item.badgeCount > 0 ? (
          <span className="shrink-0 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold bg-[#1560BD] text-white">
            {item.badgeCount}
          </span>
        ) : active ? (
          <span
            className="h-2 w-2 rounded-full bg-[#1560BD] shrink-0"
            aria-hidden="true"
          />
        ) : null}
      </button>
    )
  }

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`relative min-h-[42px] px-3 py-2 rounded-xl border font-bold text-xs flex items-center gap-1.5 shadow-xs transition touch-manipulation ${triggerClasses}`}
      >
        {open ? (
          <X className="w-4 h-4 shrink-0" />
        ) : (
          <Menu className="w-4 h-4 shrink-0" />
        )}
        <span>Menu</span>
        {accountKind === 'admin' && totalPendingApps > 0 && (
          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#1560BD] text-white text-[10px] font-bold leading-none">
            {totalPendingApps}
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-500 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute ${alignClasses} mt-2 w-72 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-5.5rem)] flex flex-col rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-xl overflow-hidden z-50`}
        >
          {/* Account Header */}
          <div className="px-4 py-3.5 bg-white border-b border-slate-100 shrink-0 flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 border border-slate-200 text-xs font-extrabold text-slate-700"
              aria-hidden="true"
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900 truncate">
                {displayName || 'K.S. Trenchco Portal'}
              </p>
              {displayEmail && (
                <p className="text-xs text-slate-500 truncate">{displayEmail}</p>
              )}
              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-blue-50 border border-blue-100 text-[#1560BD]">
                {(isKathy || isPayrollAuth) && <Lock className="w-2.5 h-2.5" />}
                <span>{badgeLabel || 'Loading...'}</span>
              </div>
            </div>
          </div>

          {/* Grouped Role-Specific Links */}
          <div className="p-2 overflow-y-auto flex-1 space-y-2">
            <div className="space-y-0.5">
              <p className="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {primaryGroupLabel}
              </p>
              {primaryItems.map(renderMenuButton)}
            </div>

            {secondaryItems.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-0.5">
                <p className="px-3 pt-0.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {secondaryGroupLabel}
                </p>
                {secondaryItems.map(renderMenuButton)}
              </div>
            )}
          </div>

          {/* Footer: Sign Out / Sign In */}
          <div className="p-2 border-t border-slate-100 bg-white shrink-0">
            {accountKind === 'guest' ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNavigate('/login')}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#1560BD] hover:bg-[#114e9a] text-white text-sm font-bold flex items-center justify-center gap-2 transition touch-manipulation"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                disabled={signingOut}
                onClick={handleSignOut}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100/80 border border-red-100 text-red-700 text-sm font-bold flex items-center justify-center gap-2 transition disabled:opacity-50 touch-manipulation"
              >
                <LogOut className="w-4 h-4 text-red-600" />
                <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
