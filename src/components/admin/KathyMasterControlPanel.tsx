'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import {
  ShieldCheck,
  Lock,
  UserCog,
  Trash2,
  Search,
  AlertTriangle,
  X,
} from 'lucide-react'

interface PortalUserRow {
  id: string
  full_name: string | null
  email: string | null
  role: string | null
  worker_classification: string | null
  is_super_admin: boolean | null
  can_view_payroll: boolean | null
  is_active: boolean | null
}

export default function KathyMasterControlPanel() {
  const supabase = createClient()

  const [checking, setChecking] = useState(true)
  const [isKathy, setIsKathy] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [users, setUsers] = useState<PortalUserRow[]>([])
  const [search, setSearch] = useState('')
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null)

  // Delete confirmation modal state
  const [userToDelete, setUserToDelete] = useState<PortalUserRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadMasterData = async () => {
    setChecking(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setIsKathy(false)
      setChecking(false)
      return
    }
    setCurrentUserId(user.id)

    const [{ data: kathyRpc }, { data: myProf }] = await Promise.all([
      supabase.rpc('is_kathy_super_admin'),
      supabase
        .from('profiles')
        .select('is_super_admin')
        .eq('id', user.id)
        .maybeSingle(),
    ])

    const allowed = Boolean(kathyRpc || myProf?.is_super_admin)
    setIsKathy(allowed)

    if (!allowed) {
      setChecking(false)
      return
    }

    const { data: allUsers } = await supabase
      .from('profiles')
      .select(
        'id, full_name, email, role, worker_classification, is_super_admin, can_view_payroll, is_active'
      )
      .order('full_name', { ascending: true })

    if (allUsers) {
      setUsers(allUsers as PortalUserRow[])
    }
    setChecking(false)
  }

  useEffect(() => {
    loadMasterData()
  }, [])

  const handleRoleChange = async (targetUser: PortalUserRow, newRole: string) => {
    setUpdatingRoleId(targetUser.id)
    const { error } = await supabase.rpc('kathy_set_user_role', {
      target_user_id: targetUser.id,
      new_role: newRole,
    })
    setUpdatingRoleId(null)

    if (error) {
      triggerErrorPopup(`Role update blocked: ${error.message}`, 'Master Control Error')
      return
    }

    triggerSuccessPopup(
      `${targetUser.full_name || targetUser.email} role updated to ${newRole}.`,
      'Role Assigned'
    )
    await loadMasterData()
  }

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return
    setDeleting(true)

    const { error } = await supabase.rpc('kathy_delete_user', {
      target_user_id: userToDelete.id,
    })

    setDeleting(false)

    if (error) {
      triggerErrorPopup(`Could not delete user: ${error.message}`, 'Deletion Failed')
      return
    }

    const deletedName = userToDelete.full_name || userToDelete.email || 'User'
    setUserToDelete(null)
    triggerSuccessPopup(
      `${deletedName} was permanently deleted from K.S. Trenchco Portal & Auth.`,
      'User Account Deleted'
    )
    await loadMasterData()
  }

  if (checking || !isKathy) {
    return null
  }

  const q = search.trim().toLowerCase()
  const filteredUsers = users.filter((u) => {
    if (!q) return true
    return [u.full_name, u.email, u.role, u.worker_classification]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q)
  })

  return (
    <section className="bg-white text-slate-900 border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE] text-[11px] font-extrabold uppercase">
            <Lock className="w-3 h-3" />
            Kathy Exclusive • Master Control
          </span>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1.5 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1560BD]" />
            <span>Portal Role Assignment &amp; Account Deletion</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Only Kathy can promote new hires to Admin, change user access roles, or permanently delete user accounts.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users by name, email, or role..."
            className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#1560BD]"
          />
        </div>
      </div>

      <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
        {filteredUsers.map((u) => {
          const isSelf = u.id === currentUserId
          return (
            <div
              key={u.id}
              className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold text-slate-900 truncate">
                    {u.full_name || 'Unnamed User'}
                  </p>
                  {u.is_super_admin && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-[10px] font-extrabold uppercase">
                      Master Control
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-600 text-[10px] font-bold">
                    {u.worker_classification || 'Subcontractor'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5">{u.email}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="flex items-center gap-1.5">
                  <UserCog className="w-4 h-4 text-[#1560BD] shrink-0" />
                  <select
                    aria-label={`Role for ${u.full_name || u.email}`}
                    disabled={isSelf || updatingRoleId === u.id}
                    value={u.role || 'Subcontractor'}
                    onChange={(e) => handleRoleChange(u, e.target.value)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-200 text-xs font-extrabold text-slate-900 focus:border-amber-400 disabled:opacity-60"
                  >
                    <option value="Admin">Admin (Full Dispatch &amp; Compliance)</option>
                    <option value="Internal_Admin">Internal Admin</option>
                    <option value="Field_Crew">Field Crew</option>
                    <option value="Subcontractor">Subcontractor</option>
                  </select>
                </div>

                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => setUserToDelete(u)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-red-300 hover:text-slate-900 text-xs font-extrabold flex items-center gap-1.5 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete User</span>
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Centered User Deletion Confirmation Modal */}
      {userToDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deleting && setUserToDelete(null)}
        >
          <div
            className="w-full max-w-md bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-red-600 text-slate-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="text-base font-extrabold">Permanently Delete User</h3>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setUserToDelete(null)}
                className="min-h-[34px] min-w-[34px] rounded-lg bg-red-700 hover:bg-red-800 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs sm:text-sm">
              <p className="text-slate-700 leading-relaxed">
                Are you sure you want to permanently delete{' '}
                <strong className="text-slate-950">
                  {userToDelete.full_name || userToDelete.email}
                </strong>{' '}
                ({userToDelete.email})? This removes their login credentials, profile, and crew assignments immediately.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setUserToDelete(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDeleteUser}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-slate-900 text-xs font-extrabold"
                >
                  {deleting ? 'Deleting Account...' : 'Yes, Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
