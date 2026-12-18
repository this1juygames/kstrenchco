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
  description?: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  badgeCount?: number
  match: (pathname: string, tab: string, report: string, hash: string) => boolean
}

interface PortalMenuDropdownProps {
  variant?: 'dark' | 'light'
  align?: 'left' | 'right'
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
      description: 'Search, applications, KPIs & quick views',
      href: '/admin',
      icon: LayoutDashboard,
      badgeCount: totalPendingApps,
      match: (p) => p === '/admin',
    },
    {
      label: 'Jobs & Dispatch',
      description: 'Active jobs, 811 tickets & crew dispatch',
      href: '/admin/jobs',
      icon: Briefcase,
      match: (p) => p === '/admin/jobs',
    },
    {
      label: 'Global Reports',
      description: 'Search dailies & damage reports across crews',
      href: '/admin/reports',
      icon: ClipboardList,
      match: (p) => p === '/admin/reports',
    },
    {
      label: 'Verified Companies',
      description: 'Verified & pending subcontractors',
      href: '/admin/subcontractors',
      icon: Users,
      badgeCount: pendingSubApps,
      match: (p) => p === '/admin/subcontractors',
    },
    {
      label: 'Crews & Switching',
      description: 'In-house roster & crew switcher',
      href: '/admin/in-house?tab=roster',
      icon: Wrench,
      badgeCount: pendingInHouseApps,
      match: (p, t) => p === '/admin/in-house' && t !== 'payroll',
    },
    ...(isPayrollAuth
      ? [
          {
            label: 'Switch Payroll',
            description: 'Direct deposit, pay rates & payroll vault',
            href: '/admin/in-house?tab=payroll',
            icon: DollarSign,
            match: (p: string, t: string) =>
              p === '/admin/in-house' && t === 'payroll',
          },
        ]
      : []),
    {
      label: 'Compliance Queue',
      description: 'Review W-9, COI, license & NDA',
      href: '/admin/compliance',
      icon: FileCheck2,
      match: (p) => p === '/admin/compliance',
    },
  ]

  const inHouseItems: MenuItem[] = [
    {
      label: 'My Dashboard',
      description: 'Crew overview & schedule',
      href: '/dashboard',
      icon: LayoutDashboard,
      match: (p, _t, _r, h) => p === '/dashboard' && h !== '#account',
    },
    {
      label: 'Daily Reports (Dailies)',
      description: 'Pick a job to log daily units',
      href: '/dashboard/jobs?report=daily',
      icon: ClipboardList,
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === 'daily',
    },
    {
      label: 'Daily Damage Reports',
      description: 'Pick a job to file a damage report',
      href: '/dashboard/jobs?report=damage',
      icon: AlertTriangle,
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === 'damage',
    },
    {
      label: 'My Assigned Jobs',
      description: 'Active field work & job details',
      href: '/dashboard/jobs',
      icon: Briefcase,
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === '',
    },
    {
      label: 'Account & Direct Deposit',
      description: 'Profile & direct deposit updates',
      href: '/dashboard#account',
      icon: CreditCard,
      match: (p, _t, _r, h) => p === '/dashboard' && h === '#account',
    },
    {
      label: 'Job Board',
      description: 'Browse open listings',
      href: '/jobs',
      icon: Wrench,
      match: (p) => p === '/jobs',
    },
  ]

  const subItems: MenuItem[] = [
    {
      label: 'My Dashboard',
      description: 'Overview, status & quick actions',
      href: '/dashboard',
      icon: LayoutDashboard,
      match: (p, _t, _r, h) =>
        p === '/dashboard' && h !== '#account' && h !== '#compliance',
    },
    {
      label: 'My Jobs',
      description: 'Assigned jobs, waivers & details',
      href: '/dashboard/jobs',
      icon: Briefcase,
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === '',
    },
    {
      label: 'Daily Reports (Dailies)',
      description: 'Submit daily unit logs for a job',
      href: '/dashboard/jobs?report=daily',
      icon: ClipboardList,
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === 'daily',
    },
    {
      label: 'Damage Reports',
      description: 'File a field damage report',
      href: '/dashboard/jobs?report=damage',
      icon: AlertTriangle,
      match: (p, _t, r) => p.startsWith('/dashboard/jobs') && r === 'damage',
    },
    {
      label: 'Compliance Vault',
      description: 'W-9, COI, license & NDA uploads',
      href: '/dashboard#compliance',
      icon: ShieldCheck,
      match: (p, _t, _r, h) => p === '/dashboard' && h === '#compliance',
    },
    {
      label: 'Invoices',
      description: 'Submit & track job invoices',
      href: '/dashboard/invoices',
      icon: Receipt,
      match: (p) => p === '/dashboard/invoices',
    },
    {
      label: 'Account & Direct Deposit',
      description: 'Profile & payment updates',
      href: '/dashboard#account',
      icon: CreditCard,
      match: (p, _t, _r, h) => p === '/dashboard' && h === '#account',
    },
    {
      label: 'Edit Capabilities',
      description: 'Update company profile & gear',
      href: '/onboarding',
      icon: UserCheck,
      match: (p) => p === '/onboarding',
    },
    {
      label: 'Job Board',
      description: 'Open jobs available for bidding',
      href: '/jobs',
      icon: Wrench,
      match: (p) => p === '/jobs',
    },
  ]

  const guestItems: MenuItem[] = [
    {
      label: 'Job Board',
      description: 'Browse open listings',
      href: '/jobs',
      icon: Briefcase,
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

  const triggerClasses =
    variant === 'dark'
      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300'
      : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-800'

  const alignClasses = align === 'left' ? 'left-0' : 'right-0'

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`relative min-h-[42px] px-3 py-2 rounded-xl border font-extrabold text-xs flex items-center gap-1.5 shadow-xs transition ${triggerClasses}`}
      >
        {open ? (
          <X className="w-4 h-4 shrink-0" />
        ) : (
          <Menu className="w-4 h-4 shrink-0" />
        )}
        <span>Menu</span>
        {accountKind === 'admin' && totalPendingApps > 0 && (
          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold leading-none">
            {totalPendingApps}
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute ${alignClasses} mt-2 w-72 max-w-[calc(100vw-1.5rem)] max-h-[calc(100vh-5.5rem)] flex flex-col rounded-2xl bg-slate-950 text-white border border-slate-700 shadow-2xl overflow-hidden z-50`}
        >
          {/* Account Summary */}
          <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 shrink-0">
            <p className="text-xs font-extrabold text-white truncate">
              {displayName || 'K.S. Trenchco Portal'}
            </p>
            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-amber-400/15 border border-amber-400/40 text-amber-300">
              {(isKathy || isPayrollAuth) && <Lock className="w-2.5 h-2.5" />}
              <span>{badgeLabel || 'Loading...'}</span>
            </div>
          </div>

          {/* Role-Specific Navigation Links */}
          <div className="p-2 space-y-1 overflow-y-auto flex-1">
            {menuItems.map((item) => {
              const Icon = item.icon
              const active = item.match(
                pathname,
                currentTab,
                currentReport,
                currentHash
              )
              return (
                <button
                  key={item.href}
                  type="button"
                  role="menuitem"
                  onClick={() => handleNavigate(item.href)}
                  className={`w-full min-h-[46px] px-3 py-2 rounded-xl text-left flex items-center gap-3 transition ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-slate-950' : 'text-amber-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold leading-tight truncate">
                      {item.label}
                    </p>
                    {item.description && (
                      <p
                        className={`text-[10px] leading-tight truncate mt-0.5 ${
                          active ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {item.description}
                      </p>
                    )}
                  </div>
                  {item.badgeCount && item.badgeCount > 0 ? (
                    <span
                      className={`shrink-0 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-extrabold ${
                        active
                          ? 'bg-slate-950 text-amber-400'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          {/* Always-Visible Sign Out / Sign In Footer */}
          <div className="p-2 border-t border-slate-800 bg-slate-900/90 shrink-0">
            {accountKind === 'guest' ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => handleNavigate('/login')}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 transition"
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
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-200 text-xs font-extrabold flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                <LogOut className="w-4 h-4 text-red-300" />
                <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
