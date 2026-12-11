'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  ShieldCheck,
  Briefcase,
  Users,
  Wrench,
  FileCheck2,
  LogOut,
  Lock,
} from 'lucide-react'

interface AdminCommandHeaderProps {
  title: string
  subtitle?: string
  rightActions?: React.ReactNode
}

export default function AdminCommandHeader({
  title,
  subtitle,
  rightActions,
}: AdminCommandHeaderProps) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  const [adminName, setAdminName] = useState('Admin')
  const [isKathy, setIsKathy] = useState(false)
  const [isPayrollAuth, setIsPayrollAuth] = useState(false)

  useEffect(() => {
    const loadRoleBadges = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const [{ data: prof }, { data: kathyRpc }, { data: payAllow }] = await Promise.all([
        supabase
          .from('profiles')
          .select('full_name, is_super_admin, can_view_payroll')
          .eq('id', user.id)
          .maybeSingle(),
        supabase.rpc('is_kathy_super_admin'),
        user.email
          ? supabase.rpc('is_payroll_authorized').then(({ data }) => ({ data: data ? { email: 'authorized' } : null }))
          : Promise.resolve({ data: null }),
      ])

      if (prof?.full_name) setAdminName(prof.full_name)
      const superAdmin = Boolean(kathyRpc || prof?.is_super_admin)
      setIsKathy(superAdmin)
      setIsPayrollAuth(Boolean(superAdmin || prof?.can_view_payroll || payAllow?.email))
    }

    loadRoleBadges()
  }, [supabase])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const navItems = [
    {
      href: '/admin/jobs',
      label: 'Jobs & 811 Dispatch',
      icon: Briefcase,
    },
    {
      href: '/admin/subcontractors',
      label: 'Verified & Pending Subs',
      icon: Users,
    },
    {
      href: '/admin/in-house',
      label: 'Crews, Switching & Payroll',
      icon: Wrench,
    },
    {
      href: '/admin/compliance',
      label: 'Compliance Queue',
      icon: FileCheck2,
    },
  ]

  return (
    <header className="sticky top-0 z-30 bg-slate-950 text-white border-b-2 border-amber-400 shadow-md">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 space-y-3">
        {/* Top Row: Command Title, Authority Badge & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-400 text-slate-950 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400">
                  K.S. Trenchco Command Center
                </span>
                {isKathy ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[10px] font-extrabold uppercase">
                    <Lock className="w-2.5 h-2.5" />
                    Kathy • Master Control
                  </span>
                ) : isPayrollAuth ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-extrabold uppercase">
                    <Lock className="w-2.5 h-2.5" />
                    {adminName} • Payroll &amp; Admin
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold uppercase">
                    {adminName} • Operations Admin
                  </span>
                )}
              </div>
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-[11px] text-slate-400 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rightActions}
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5 text-amber-400" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Bottom Row: Admin Command Navigation Tabs */}
        <nav className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = pathname === item.href
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => router.push(item.href)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition ${
                  active
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
