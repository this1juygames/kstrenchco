'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  triggerSuccessPopup,
  triggerErrorPopup,
} from '@/components/ui/FeedbackPopupProvider'
import {
  User,
  Landmark,
  Lock,
  CheckCircle2,
  Clock,
  Upload,
  FileText,
  HardHat,
  ArrowRight,
  Save,
  Edit3,
} from 'lucide-react'

interface MyProfileAndDirectDepositProps {
  isInHouse: boolean
  orgId: string | null
  orgName?: string | null
  sectionMode?: 'all' | 'profile' | 'deposit'
}

interface CrewAssignmentItem {
  id: string
  crew_role: string
  shift_date: string | null
  notes: string | null
  job: {
    id: string
    title: string
    job_number: string | null
    location: string | null
    job_city: string | null
    job_state: string | null
    status: string | null
  } | null
}

interface DirectDepositRecord {
  id: string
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
}

const IN_HOUSE_TITLES = [
  'Foreman',
  'HDD Operator',
  'Locator',
  'Excavator / Trencher Operator',
  'Laborer / Crew Member',
  'CDL Driver',
  'Project Manager',
]

export default function MyProfileAndDirectDeposit({
  isInHouse,
  orgId,
  orgName,
  sectionMode = 'all',
}: MyProfileAndDirectDepositProps) {
  const supabase = createClient()
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [email, setEmail] = useState('')

  // Profile fields
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [jobTitle, setJobTitle] = useState(isInHouse ? 'Crew Member' : 'Owner / Contact')
  const [savingProfile, setSavingProfile] = useState(false)

  // Dynamic crew assignments (In-House)
  const [assignments, setAssignments] = useState<CrewAssignmentItem[]>([])

  // Direct deposit fields
  const [existingDeposit, setExistingDeposit] = useState<DirectDepositRecord | null>(null)
  const [editingDeposit, setEditingDeposit] = useState(false)
  const [holderName, setHolderName] = useState('')
  const [bankName, setBankName] = useState('')
  const [accountType, setAccountType] = useState<'Checking' | 'Savings'>('Checking')
  const [routingNumber, setRoutingNumber] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('')
  const [voidedCheckFile, setVoidedCheckFile] = useState<File | null>(null)
  const [savingDeposit, setSavingDeposit] = useState(false)
  const [previewingDoc, setPreviewingDoc] = useState(false)

  const loadData = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) return
    setUserId(user.id)
    setEmail(user.email || '')

    const [profileRes, depositRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('full_name, phone, job_title')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('direct_deposit_accounts')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
    ])

    const resolvedName = profileRes.data?.full_name || ''
    setFullName(resolvedName)
    setPhone(profileRes.data?.phone || '')
    setJobTitle(
      profileRes.data?.job_title || (isInHouse ? 'Crew Member' : 'Owner / Primary Contact')
    )

    if (depositRes.data) {
      const rec = depositRes.data as DirectDepositRecord
      setExistingDeposit(rec)
      setHolderName(rec.account_holder_name)
      setBankName(rec.bank_name)
      setAccountType(rec.account_type)
      setRoutingNumber(rec.routing_number)
      setAccountNumber(rec.account_number)
      setConfirmAccountNumber(rec.account_number)
      setEditingDeposit(false)
    } else {
      setHolderName(isInHouse ? resolvedName : orgName || resolvedName)
      setEditingDeposit(true)
    }

    if (isInHouse) {
      const { data: crewRows } = await supabase
        .from('job_crew_assignments')
        .select(
          `
          id,
          crew_role,
          shift_date,
          notes,
          job:jobs (
            id,
            title,
            job_number,
            location,
            job_city,
            job_state,
            status
          )
        `
        )
        .eq('profile_id', user.id)
        .order('shift_date', { ascending: false })

      if (crewRows) {
        const normalized = (crewRows as unknown as CrewAssignmentItem[]).map((row) => ({
          ...row,
          job: Array.isArray(row.job) ? row.job[0] || null : row.job,
        }))
        setAssignments(normalized)
      }
    }

    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [isInHouse, orgName])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId) return

    if (!fullName.trim()) {
      triggerErrorPopup('Please enter your full name before saving.', 'Missing Name')
      return
    }

    setSavingProfile(true)
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        job_title: jobTitle.trim() || null,
        email: email || null,
      })
      .eq('id', userId)

    setSavingProfile(false)

    if (error) {
      triggerErrorPopup(`Could not update profile: ${error.message}`, 'Profile Save Failed')
      return
    }

    if (!existingDeposit && isInHouse && !holderName.trim()) {
      setHolderName(fullName.trim())
    }

    triggerSuccessPopup('Your personal profile details have been saved.', 'Profile Updated')
  }

  const handleSaveDirectDeposit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId) return

    const cleanRouting = routingNumber.replace(/\D/g, '')
    const cleanAccount = accountNumber.replace(/\D/g, '')
    const cleanConfirm = confirmAccountNumber.replace(/\D/g, '')

    if (!holderName.trim()) {
      triggerErrorPopup(
        'Please enter the Account Holder or Legal Business Name.',
        'Missing Account Holder'
      )
      return
    }

    if (!bankName.trim()) {
      triggerErrorPopup('Please enter your Bank Name.', 'Missing Bank Name')
      return
    }

    if (cleanRouting.length !== 9) {
      triggerErrorPopup(
        'Routing Number must be exactly 9 digits.',
        'Invalid Routing Number'
      )
      return
    }

    if (cleanAccount.length < 4 || cleanAccount.length > 17) {
      triggerErrorPopup(
        'Please enter a valid bank Account Number (4 to 17 digits).',
        'Invalid Account Number'
      )
      return
    }

    if (cleanAccount !== cleanConfirm) {
      triggerErrorPopup(
        'Account Number and Confirm Account Number do not match.',
        'Account Numbers Do Not Match'
      )
      return
    }

    setSavingDeposit(true)

    try {
      let voidedCheckPath = existingDeposit?.voided_check_path || null

      if (voidedCheckFile) {
        const ext = voidedCheckFile.name.split('.').pop()?.toLowerCase() || 'pdf'
        const storagePath = `${userId}/voided-check-${Date.now()}.${ext}`
        const { error: uploadErr } = await supabase.storage
          .from('direct-deposit-docs')
          .upload(storagePath, voidedCheckFile, { upsert: true })

        if (uploadErr) {
          throw new Error(`Voided check upload failed: ${uploadErr.message}`)
        }
        voidedCheckPath = storagePath
      }

      const last4 = cleanAccount.slice(-4)
      const scope: 'Individual' | 'Business' = isInHouse ? 'Individual' : 'Business'

      const { error: upsertErr } = await supabase
        .from('direct_deposit_accounts')
        .upsert(
          {
            user_id: userId,
            org_id: orgId || null,
            account_scope: scope,
            account_holder_name: holderName.trim(),
            bank_name: bankName.trim(),
            account_type: accountType,
            routing_number: cleanRouting,
            account_number: cleanAccount,
            account_last4: last4,
            voided_check_path: voidedCheckPath,
            payroll_verified: false,
            payroll_verified_at: null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        )

      if (upsertErr) {
        throw new Error(upsertErr.message)
      }

      setVoidedCheckFile(null)
      await loadData()
      triggerSuccessPopup(
        'Direct deposit details saved securely. Restricted to you, Kathy & Kyle.',
        'Direct Deposit Saved'
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save direct deposit info.'
      triggerErrorPopup(msg, 'Direct Deposit Error')
    } finally {
      setSavingDeposit(false)
    }
  }

  const handlePreviewVoidedCheck = async () => {
    if (!existingDeposit?.voided_check_path) return
    setPreviewingDoc(true)
    const { data, error } = await supabase.storage
      .from('direct-deposit-docs')
      .createSignedUrl(existingDeposit.voided_check_path, 120)
    setPreviewingDoc(false)

    if (error || !data?.signedUrl) {
      triggerErrorPopup(
        'Could not open voided check preview. Please try again.',
        'Preview Unavailable'
      )
      return
    }

    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5 text-xs text-slate-500">
        Loading Profile &amp; Direct Deposit...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* IN-HOUSE CREW SCHEDULE CARD (ONLY FOR IN-HOUSE EMPLOYEES / FOREMEN) */}
      {isInHouse && (
        <section className="bg-white border border-slate-200 border-t-4 border-t-blue-600 rounded-xl p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-extrabold uppercase tracking-wide">
                <HardHat className="w-3.5 h-3.5" />
                K.S. Trenchco In-House Crew
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                My Assigned Jobs &amp; Crew Schedule
              </h2>
              <p className="text-xs text-slate-500">
                Jobs and crew roles assigned to you by K.S. Trenchco dispatch.
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push('/dashboard/jobs')}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <span>Open Field Workspace</span>
              <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
            </button>
          </div>

          {assignments.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              You have no individual crew assignments posted yet. Check{' '}
              <button
                type="button"
                onClick={() => router.push('/dashboard/jobs')}
                className="font-bold text-blue-600 underline"
              >
                My Jobs
              </button>{' '}
              for active K.S. Trenchco crew jobs.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {assignments.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                        Role: {item.crew_role}
                      </span>
                      {item.shift_date && (
                        <span className="text-[11px] font-semibold text-slate-500">
                          Date: {item.shift_date}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-extrabold text-slate-900">
                      {item.job?.title || 'Assigned Job'}
                      {item.job?.job_number ? ` (${String(item.job.job_number).trim().replace(/^#+/, '#')})` : ''}
                    </p>
                    <p className="text-xs text-slate-600">
                      {item.job?.location ||
                        [item.job?.job_city, item.job?.job_state].filter(Boolean).join(', ') ||
                        'Location on file'}
                    </p>
                    {item.notes && (
                      <p className="text-[11px] text-slate-500 italic">Note: {item.notes}</p>
                    )}
                  </div>

                  {item.job?.id && (
                    <button
                      type="button"
                      onClick={() => router.push(`/dashboard/jobs/${item.job!.id}`)}
                      className="min-h-[40px] w-full px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <span>Open Job &amp; Submit Daily Report</span>
                      <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MY PROFILE & DIRECT DEPOSIT GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CARD A: PERSONAL PROFILE */}
        <section className="bg-white border border-slate-200 border-t-4 border-t-slate-800 rounded-xl p-4 sm:p-6 shadow-xs">
          <form noValidate onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <User className="w-5 h-5 text-blue-600" />
                  My Profile
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isInHouse
                    ? 'Your individual K.S. Trenchco employee profile & field role.'
                    : 'Your primary point-of-contact details for K.S. Trenchco.'}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                {isInHouse ? 'In-House Staff' : 'Subcontractor'}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mobile Phone
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(803) 555-0199"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isInHouse ? 'Field Role / Title' : 'Company Role'}
                  </label>
                  {isInHouse ? (
                    <select
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                    >
                      {IN_HOUSE_TITLES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="Owner / Project Manager"
                      className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Login Email
                </label>
                <input
                  type="email"
                  value={email}
                  disabled
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-500 cursor-not-allowed"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 active:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              <Save className="w-4 h-4 text-amber-300" />
              <span>{savingProfile ? 'Saving Profile...' : 'Save My Profile'}</span>
            </button>
          </form>
        </section>

        {/* CARD B: DIRECT DEPOSIT (ENCRYPTED & KATHY/KYLE ONLY) */}
        <section className="bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-xl p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Landmark className="w-5 h-5 text-emerald-600" />
                {isInHouse ? 'My Direct Deposit (Payroll)' : 'Company Direct Deposit (ACH)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>Private &amp; visible only to you, Kathy, and Kyle.</span>
              </p>
            </div>

            {existingDeposit && !editingDeposit && (
              <button
                type="button"
                onClick={() => setEditingDeposit(true)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                <span>Update</span>
              </button>
            )}
          </div>

          {existingDeposit && !editingDeposit ? (
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase">
                    {existingDeposit.bank_name} • {existingDeposit.account_type}
                  </p>
                  <p className="text-base font-extrabold text-slate-900 tracking-wide mt-0.5">
                    Account ••••{existingDeposit.account_last4}
                  </p>
                  <p className="text-xs text-slate-600">
                    Holder: {existingDeposit.account_holder_name}
                  </p>
                </div>

                {existingDeposit.payroll_verified ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-extrabold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Verified in Payroll
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                    <Clock className="w-3.5 h-3.5" />
                    Submitted to Kathy &amp; Kyle
                  </span>
                )}
              </div>

              {existingDeposit.voided_check_path && (
                <button
                  type="button"
                  onClick={handlePreviewVoidedCheck}
                  disabled={previewingDoc}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-emerald-900 flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4 text-emerald-700" />
                  <span>
                    {previewingDoc ? 'Opening Document...' : 'View Uploaded Voided Check'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <form noValidate onSubmit={handleSaveDirectDeposit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isInHouse ? 'Account Holder Name *' : 'Legal Business / Account Name *'}
                </label>
                <input
                  type="text"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  placeholder={isInHouse ? 'Full name on bank account' : 'Company name on bank account'}
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bank Name *
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g., First Citizens, Truist"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Account Type *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Checking', 'Savings'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAccountType(type)}
                        className={`min-h-[44px] rounded-xl text-xs font-extrabold border transition ${
                          accountType === type
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-300'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  9-Digit Routing Number *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={9}
                  value={routingNumber}
                  onChange={(e) => setRoutingNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="9-digit ABA routing number"
                  className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Account Number *
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter account #"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Confirm Account Number *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={confirmAccountNumber}
                    onChange={(e) =>
                      setConfirmAccountNumber(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="Re-enter account #"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Voided Check or Bank Direct Deposit Letter (Optional)
                </label>
                <label className="cursor-pointer min-h-[44px] px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2">
                  <Upload className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="truncate">
                    {voidedCheckFile
                      ? voidedCheckFile.name
                      : existingDeposit?.voided_check_path
                        ? 'Replace Uploaded Voided Check (PDF / Photo)'
                        : 'Upload Voided Check or Bank Letter (PDF / Photo)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    onChange={(e) => setVoidedCheckFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {existingDeposit && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDeposit(false)
                      setVoidedCheckFile(null)
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingDeposit}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 active:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {savingDeposit ? 'Encrypting & Saving...' : 'Save Direct Deposit Info'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  )
}
