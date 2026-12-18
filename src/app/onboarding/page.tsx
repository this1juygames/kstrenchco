'use client'

import PortalMenuDropdown from '@/components/PortalMenuDropdown'
import ComplianceVault from '@/components/compliance/ComplianceVault'
import { triggerSuccessPopup, triggerErrorPopup } from '@/components/ui/FeedbackPopupProvider'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import MultiSelectDropdown from '@/components/ui/MultiSelectDropdown'
import StateSelectDropdown, { US_STATE_ABBR } from '@/components/ui/StateSelectDropdown'
import type { ComplianceSubmissionSummary } from '@/lib/compliance/submission-status'
import {
  ShieldCheck,
  MapPin,
  Wrench,
  Users,
  CheckCircle2,
  FileCheck2,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
} from 'lucide-react'

const TOTAL_STEPS = 5

const styles = {
  pageWrapper: 'min-h-dvh w-full bg-[rgb(255,255,255)] text-[#1E3A5F] pb-16',
  header: 'bg-[rgb(255,255,255)] border-b border-[#D6E2EE] sticky top-0 z-20',
  headerInner: 'max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-2',
  progressTrack: 'w-full bg-[#E6EEF6] h-1.5',
  progressFill: 'bg-[#1560BD] h-1.5 transition-all duration-300',
  card: 'bg-[rgb(255,255,255)] border border-[#fffb00] rounded-2xl p-5 sm:p-7 shadow-[0_8px_30px_rgba(30,58,95,0.08)] space-y-5',
  stepBadge:
    'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#F2F6FA] text-[#1560BD] border border-[#D6E2EE]',
  stepTitle: 'text-lg sm:text-xl font-extrabold text-[#1560BD] mt-2 tracking-tight',
  stepSub: 'text-xs sm:text-sm text-[#1E3A5F]/80 mt-1 leading-relaxed',
  label: 'block text-xs font-bold uppercase tracking-wider text-[#1E3A5F] mb-1.5',
  input:
    'w-full min-h-[46px] px-3.5 py-2.5 bg-[#F2F6FA] border border-[#D6E2EE] rounded-xl text-sm text-[#1E3A5F] placeholder-[#1E3A5F]/40 focus:outline-none focus:border-[#1560BD] focus:bg-white focus:ring-2 focus:ring-[#1560BD]/15 transition',
  selectDropdown:
    'w-full min-h-[46px] px-3.5 py-2.5 bg-[#F2F6FA] border border-[#D6E2EE] rounded-xl text-sm font-semibold text-[#1E3A5F] focus:outline-none focus:border-[#1560BD] focus:bg-white focus:ring-2 focus:ring-[#1560BD]/15 transition',
  toggleBase:
    'w-full min-h-[48px] px-4 py-3 rounded-xl font-bold text-xs flex items-center justify-between border transition-all duration-150 cursor-pointer',
  toggleActive: 'bg-[#1560BD] text-white border-[#1560BD] shadow-xs',
  toggleInactive:
    'bg-[#F2F6FA] text-[#1E3A5F] font-semibold border-[#D6E2EE] hover:border-[#1560BD]/60',
  errorBanner:
    'p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium flex items-start gap-2',
  footerNav: 'flex items-center justify-between gap-3 pt-4 border-t border-[#D6E2EE]',
  backBtnBase:
    'min-h-[48px] px-5 py-2.5 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition-all duration-150 cursor-pointer',
  backBtnIdle:
    'border-[#D6E2EE] bg-[#F2F6FA] hover:bg-[#E6EEF6] text-[#1560BD]',
  nextBtnBase:
    'flex-1 min-h-[48px] px-6 py-2.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
  nextBtnIdle: 'bg-[#1560BD] hover:bg-[#10468C] text-white',
  secondaryBtnBase:
    'w-full min-h-[46px] rounded-xl border font-bold text-xs transition-all duration-150 cursor-pointer',
  secondaryBtnIdle:
    'border-[#D6E2EE] bg-[#F2F6FA] hover:bg-[#E6EEF6] hover:border-[#1560BD] text-[#1560BD]',
  flashSolid: 'bg-emerald-500 text-white shadow-sm scale-[0.98]',
  flashSoft: 'bg-emerald-500 border-emerald-600 text-white shadow-xs scale-[0.98]',
}

const US_STATE_OPTIONS = US_STATE_ABBR.map((st) => ({ value: st, label: st }))

const SPECIALTY_OPTIONS = [
  'Directional Boring / HDD',
  'Open-Cut Trenching',
  'Utility / Conduit Installation',
  'Fiber / Low-Voltage Splicing & Pulling',
  'Excavation & Site Grading',
  'Storm Drain & Water Main',
  'Concrete & Asphalt Restoration',
  'Vacuum Potholing & Hydro-Excavation',
  'Hauling & Dump Services',
  'Rock Trenching & Sawing',
  'Flagging / Traffic Control',
].map((s) => ({ value: s, label: s }))

const EQUIPMENT_OPTIONS = [
  'Directional Drill / Boring Rig (HDD)',
  'Mini Excavator',
  'Full-Size Track Excavator',
  'Ride-On Trencher / Plow',
  'Rock Wheel / Chain Trencher',
  'Vacuum Excavator / Potholing Rig',
  'Skid Steer / Compact Track Loader',
  'Dump Truck (Single / Tandem Axle)',
  'Backhoe Loader',
  'Fiber Reel Trailer & Puller',
  'Fluid Mixing System & Mud Vac',
].map((e) => ({ value: e, label: e }))

function OnboardingWizardContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const wantsComplianceStep = searchParams.get('step') === 'compliance'
  const supabase = useMemo(() => createClient(), [])
  const initializedRef = useRef(false)

  const [step, setStep] = useState(1)
  const [userId, setUserId] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [workerClass, setWorkerClass] = useState<string | null>(null)
  const [orgId, setOrgId] = useState<string | null>(null)
  const [companyName, setCompanyName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [phone, setPhone] = useState('')
  const [baseCity, setBaseCity] = useState('')
  const [baseState, setBaseState] = useState('SC')
  const [baseZip, setBaseZip] = useState('')
  const [operatingStates, setOperatingStates] = useState<string[]>(['SC', 'NC'])
  const [willingToTravel, setWillingToTravel] = useState(false)
  const [availability, setAvailability] = useState('Available_Now')
  const [yearsExp, setYearsExp] = useState(5)

  const [specialties, setSpecialties] = useState<string[]>(['Directional Boring / HDD'])
  const [equipmentOwned, setEquipmentOwned] = useState<string[]>([])
  const [equipmentLeased, setEquipmentLeased] = useState<string[]>([])

  const [crewCount, setCrewCount] = useState(1)
  const [avgCrewSize, setAvgCrewSize] = useState(3)
  const [minProjectValue, setMinProjectValue] = useState(5000)
  const [maxProjectValue, setMaxProjectValue] = useState(100000)

  const [complianceSummary, setComplianceSummary] = useState<ComplianceSubmissionSummary>({
    submittedCount: 0,
    approvedCount: 0,
    totalCount: 4,
    missingKeys: ['W-9', 'COI', 'License', 'NDA'],
    rejectedKeys: [],
    allSubmitted: false,
    allApproved: false,
  })

  const [clickedId, setClickedId] = useState<string | null>(null)
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
    }
  }, [])

  function flashClick(id: string) {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
    setClickedId(id)
    clickTimerRef.current = setTimeout(() => {
      setClickedId(null)
    }, 220)
  }

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true

    const loadExistingProfile = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      setUserId(user.id)
      setUserEmail(user.email ?? null)
      if (user.user_metadata?.company_name) {
        setCompanyName(String(user.user_metadata.company_name))
      }
      if (user.user_metadata?.phone) {
        setPhone(String(user.user_metadata.phone))
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id, worker_classification, phone, application_status')
        .eq('id', user.id)
        .maybeSingle()

      if (profile?.worker_classification) {
        setWorkerClass(String(profile.worker_classification))
      } else if (user.user_metadata?.worker_classification) {
        setWorkerClass(String(user.user_metadata.worker_classification))
      }
      if (profile?.phone) {
        setPhone(String(profile.phone))
      }

      if (profile?.org_id) {
        setOrgId(profile.org_id)
        const { data: org } = await supabase
          .from('organizations')
          .select('*')
          .eq('id', profile.org_id)
          .single()

        if (org) {
          if (org.name) setCompanyName(org.name)
          if (org.primary_phone) setPhone(org.primary_phone)
          if (org.base_city) setBaseCity(org.base_city)
          if (org.base_state) setBaseState(org.base_state)
          if (org.base_zip) setBaseZip(org.base_zip)
          if (org.operating_states?.length)
            setOperatingStates(org.operating_states.filter((s: string) => s !== 'ALL'))
          if (org.willing_to_travel !== null) setWillingToTravel(org.willing_to_travel)
          if (org.availability_status) setAvailability(org.availability_status)
          if (org.years_experience) setYearsExp(org.years_experience)
          if (org.specialties?.length) setSpecialties(org.specialties)
          if (org.equipment_owned?.length) setEquipmentOwned(org.equipment_owned)
          if (org.equipment_leased?.length) setEquipmentLeased(org.equipment_leased)
          if (org.crew_count) setCrewCount(org.crew_count)
          if (org.avg_crew_size) setAvgCrewSize(org.avg_crew_size)
          if (org.min_project_value) setMinProjectValue(Number(org.min_project_value))
          if (org.max_project_value) setMaxProjectValue(Number(org.max_project_value))

          if (
            wantsComplianceStep ||
            (org.onboarding_completed && profile.application_status !== 'approved')
          ) {
            setStep(5)
          }
        }
      }
      setLoading(false)
    }

    loadExistingProfile()
  }, [router, supabase, wantsComplianceStep])

  const isDayRateSub = workerClass === '1099_Day_Rate'

  const handleSaveQualification = async (continueToDocs: boolean) => {
    if (!userId) return
    setErrorMsg(null)

    const trimmedCompany = companyName.trim()
    if (!orgId && !trimmedCompany) {
      setErrorMsg('Please enter your Company / Business Name on Step 1 before saving.')
      triggerErrorPopup(
        'Please enter your Company / Business Name on Step 1 before saving.',
        'Missing Company Name'
      )
      return
    }

    setSaving(true)

    const payload = {
      primary_phone: phone,
      base_city: baseCity,
      base_state: baseState,
      base_zip: baseZip,
      operating_states: willingToTravel
        ? Array.from(new Set(['ALL', ...operatingStates]))
        : operatingStates,
      willing_to_travel: willingToTravel,
      availability_status: availability,
      years_experience: yearsExp,
      specialties,
      equipment_owned: equipmentOwned,
      equipment_leased: equipmentLeased,
      crew_count: crewCount,
      avg_crew_size: avgCrewSize,
      min_project_value: minProjectValue,
      max_project_value: maxProjectValue,
      onboarding_completed: true,
    }

    let targetOrgId = orgId

    if (!targetOrgId) {
      const { data: createdOrgId, error: createOrgError } = await supabase.rpc(
        'create_onboarding_organization',
        {
          p_name: trimmedCompany,
          p_contact_email: userEmail,
        }
      )

      if (createOrgError || !createdOrgId) {
        setSaving(false)
        setErrorMsg(
          `Could not create company profile: ${createOrgError?.message || 'Unknown error'}`
        )
        return
      }

      targetOrgId = createdOrgId as string
      setOrgId(targetOrgId)
    }

    const { error: updateOrgError } = await supabase
      .from('organizations')
      .update({
        ...(trimmedCompany ? { name: trimmedCompany } : {}),
        ...payload,
      })
      .eq('id', targetOrgId)

    if (updateOrgError) {
      setSaving(false)
      setErrorMsg(`Could not save qualification profile: ${updateOrgError.message}`)
      triggerErrorPopup(
        `Could not save qualification profile: ${updateOrgError.message}`,
        'Could Not Save Profile'
      )
      return
    }

    setSaving(false)
    if (continueToDocs) {
      triggerSuccessPopup(
        'Profile saved! Now upload your W-9, COI, Trade License, and sign the NDA.',
        'One Step Left'
      )
      setStep(5)
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/onboarding?step=compliance')
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      triggerSuccessPopup('Qualification profile saved!', 'Profile Saved')
      router.push('/jobs')
      router.refresh()
    }
  }

  const handleSubmitApplicationForReview = () => {
    if (!complianceSummary.allSubmitted) {
      triggerErrorPopup(
        `Please upload or sign the remaining document(s) first: ${complianceSummary.missingKeys.join(', ')}.`,
        'Documents Needed'
      )
      return
    }
    triggerSuccessPopup(
      'Application submitted! Our office is reviewing your profile and compliance documents.',
      'Application Under Review'
    )
    router.push('/dashboard')
    router.refresh()
  }

  if (loading) {
    return (
      <div className="min-h-dvh bg-[rgb(255,255,255)] flex items-center justify-center text-[#1E3A5F] text-sm font-semibold">
        Loading Qualification Profile...
      </div>
    )
  }

  return (
    <div className={styles.pageWrapper}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 bg-[#1560BD] rounded-lg text-white shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="font-extrabold text-sm text-[#1E3A5F] truncate">
              Subcontractor Application ({step}/{TOTAL_STEPS})
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                flashClick('browse')
                router.push('/jobs')
              }}
              className="hidden sm:inline text-xs font-bold text-[#1560BD] hover:text-[#10468C] cursor-pointer"
            >
              Browse Jobs →
            </button>
            <PortalMenuDropdown variant="light" align="right" />
          </div>
        </div>
        <div className={styles.progressTrack}>
          <div
            className={styles.progressFill}
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </header>

      <main className={`${step === 5 ? 'max-w-5xl' : 'max-w-xl'} mx-auto px-4 pt-6`}>
        {errorMsg && (
          <div className={`${styles.errorBanner} mb-4`}>
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {step < 5 && (
          <div className={styles.card}>
            {step === 1 && (
              <>
                <div>
                  <span className={styles.stepBadge}>
                    <MapPin className="w-3.5 h-3.5" /> Step 1 of {TOTAL_STEPS} • ~45 Seconds
                  </span>
                  <h1 className={styles.stepTitle}>Home Base &amp; Service Territory</h1>
                  <p className={styles.stepSub}>
                    Select your home base and use the scrollable dropdown to pick all U.S. states you cover.
                  </p>
                </div>

                {!orgId && (
                  <div>
                    <label className={styles.label}>
                      {isDayRateSub
                        ? 'Business / DBA / Full Name *'
                        : 'Company / Business Name *'}
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder={
                        isDayRateSub
                          ? 'e.g. John Smith Contracting'
                          : 'e.g. Palmetto Directional Boring LLC'
                      }
                      className={styles.input}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className={styles.label}>Base City</label>
                    <input
                      type="text"
                      value={baseCity}
                      onChange={(e) => setBaseCity(e.target.value)}
                      placeholder="e.g. Rock Hill"
                      className={styles.input}
                    />
                  </div>
                  <div>
                    <StateSelectDropdown
                      label="Home State"
                      value={baseState}
                      onChange={setBaseState}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={styles.label}>5-Digit ZIP Code</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={baseZip}
                      onChange={(e) => setBaseZip(e.target.value)}
                      placeholder="29730"
                      className={styles.input}
                    />
                  </div>
                  <div>
                    <label className={styles.label}>Primary Cell / Dispatch Phone</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="(803) 555-0199"
                      className={styles.input}
                    />
                  </div>
                </div>

                <MultiSelectDropdown
                  label="Operating States You Cover (Dropdown & Scroll)"
                  placeholder="Tap to select states (SC, NC, TX...)"
                  options={US_STATE_OPTIONS}
                  selected={operatingStates}
                  onChange={setOperatingStates}
                />

                <div>
                  <label className={styles.label}>Nationwide Mobilization</label>
                  <button
                    type="button"
                    onClick={() => {
                      flashClick('travel')
                      setWillingToTravel(!willingToTravel)
                    }}
                    className={`${styles.toggleBase} ${
                      clickedId === 'travel'
                        ? styles.flashSoft
                        : willingToTravel
                        ? styles.toggleActive
                        : styles.toggleInactive
                    }`}
                  >
                    <span>Willing to travel nationwide for qualifying projects</span>
                    <span>{willingToTravel ? 'YES ✓' : 'NO'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={styles.label}>Current Availability</label>
                    <select
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value)}
                      className={styles.selectDropdown}
                    >
                      <option value="Available_Now">🟢 Ready to Mobilize Now</option>
                      <option value="Available_Soon">🟡 Available in 2–3 Weeks</option>
                      <option value="At_Capacity">🔴 Booked / At Capacity</option>
                    </select>
                  </div>

                  <div>
                    <label className={styles.label}>Years in Business</label>
                    <select
                      value={yearsExp}
                      onChange={(e) => setYearsExp(Number(e.target.value))}
                      className={styles.selectDropdown}
                    >
                      <option value={1}>1 – 2 Years</option>
                      <option value={3}>3 – 5 Years</option>
                      <option value={5}>5 – 10 Years</option>
                      <option value={10}>10+ Years Experience</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div>
                  <span className={styles.stepBadge}>
                    <Wrench className="w-3.5 h-3.5" /> Step 2 of {TOTAL_STEPS} • ~45 Seconds
                  </span>
                  <h1 className={styles.stepTitle}>Trades &amp; Equipment Fleet</h1>
                  <p className={styles.stepSub}>
                    Open each dropdown to search and check off your trades and heavy equipment.
                  </p>
                </div>

                <MultiSelectDropdown
                  label="1. Work Specialties & Services"
                  placeholder="Select your trade specialties..."
                  options={SPECIALTY_OPTIONS}
                  selected={specialties}
                  onChange={setSpecialties}
                />

                <MultiSelectDropdown
                  label="2. Heavy Equipment You OWN Outright"
                  placeholder="Select equipment in your owned fleet..."
                  options={EQUIPMENT_OPTIONS}
                  selected={equipmentOwned}
                  onChange={setEquipmentOwned}
                />

                <MultiSelectDropdown
                  label="3. Equipment You Can LEASE / RENT as Needed"
                  placeholder="Select equipment you rent when required..."
                  options={EQUIPMENT_OPTIONS}
                  selected={equipmentLeased}
                  onChange={setEquipmentLeased}
                />
              </>
            )}

            {step === 3 && (
              <>
                <div>
                  <span className={styles.stepBadge}>
                    <Users className="w-3.5 h-3.5" /> Step 3 of {TOTAL_STEPS} • ~30 Seconds
                  </span>
                  <h1 className={styles.stepTitle}>Crew &amp; Project Size Capacity</h1>
                  <p className={styles.stepSub}>
                    Use the dropdowns below to set your workforce capacity and project budget range.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={styles.label}>Active Crews Available</label>
                    <select
                      value={crewCount}
                      onChange={(e) => setCrewCount(Number(e.target.value))}
                      className={styles.selectDropdown}
                    >
                      <option value={1}>1 Crew</option>
                      <option value={2}>2 Crews</option>
                      <option value={3}>3 Crews</option>
                      <option value={4}>4 Crews</option>
                      <option value={5}>5+ Crews (Large Fleet)</option>
                    </select>
                  </div>

                  <div>
                    <label className={styles.label}>Average Crew Size</label>
                    <select
                      value={avgCrewSize}
                      onChange={(e) => setAvgCrewSize(Number(e.target.value))}
                      className={styles.selectDropdown}
                    >
                      <option value={2}>2 Workers per Crew</option>
                      <option value={3}>3 – 4 Workers per Crew</option>
                      <option value={5}>5 – 6 Workers per Crew</option>
                      <option value={8}>8+ Workers per Crew</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={styles.label}>Minimum Project Size</label>
                    <select
                      value={minProjectValue}
                      onChange={(e) => setMinProjectValue(Number(e.target.value))}
                      className={styles.selectDropdown}
                    >
                      <option value={1000}>$1,000 Minimum</option>
                      <option value={2500}>$2,500 Minimum</option>
                      <option value={5000}>$5,000 Minimum</option>
                      <option value={15000}>$15,000 Minimum</option>
                      <option value={25000}>$25,000 Minimum</option>
                      <option value={50000}>$50,000+ Minimum</option>
                    </select>
                  </div>

                  <div>
                    <label className={styles.label}>Maximum Single Project Capacity</label>
                    <select
                      value={maxProjectValue}
                      onChange={(e) => setMaxProjectValue(Number(e.target.value))}
                      className={styles.selectDropdown}
                    >
                      <option value={25000}>Up to $25,000</option>
                      <option value={50000}>Up to $50,000</option>
                      <option value={100000}>Up to $100,000</option>
                      <option value={250000}>Up to $250,000</option>
                      <option value={500000}>Up to $500,000</option>
                      <option value={1000000}>$1,000,000+ Commercial</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <div>
                  <span className={styles.stepBadge}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Step 4 of {TOTAL_STEPS} • Review Profile
                  </span>
                  <h1 className={styles.stepTitle}>Confirm Your Company Profile</h1>
                  <p className={styles.stepSub}>
                    Next, you&apos;ll upload your compliance files (W-9, COI, Trade License, and signed NDA) before submitting for office review.
                  </p>
                </div>

                {!orgId && (
                  <div>
                    <label className={styles.label}>
                      {isDayRateSub
                        ? 'Business / DBA / Full Name *'
                        : 'Company / Business Name *'}
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder={
                        isDayRateSub
                          ? 'e.g. John Smith Contracting'
                          : 'e.g. Palmetto Directional Boring LLC'
                      }
                      className={styles.input}
                    />
                  </div>
                )}

                <div className="max-h-52 overflow-y-auto p-4 rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] space-y-2.5 text-xs text-[#1E3A5F]">
                  <p>
                    <strong className="text-[#1560BD]">Home Base &amp; States:</strong>{' '}
                    {baseCity || 'Base'}, {baseState} • Covers:{' '}
                    {operatingStates.join(', ') || baseState}
                    {willingToTravel ? ' (+ Nationwide Travel)' : ''}
                  </p>
                  <p>
                    <strong className="text-[#1560BD]">Specialties:</strong>{' '}
                    {specialties.join(', ') || 'None selected'}
                  </p>
                  <p>
                    <strong className="text-[#1560BD]">Owned Equipment:</strong>{' '}
                    {equipmentOwned.join(', ') || 'None listed'}
                  </p>
                  <p>
                    <strong className="text-[#1560BD]">Leased Equipment:</strong>{' '}
                    {equipmentLeased.join(', ') || 'None listed'}
                  </p>
                  <p>
                    <strong className="text-[#1560BD]">Crew &amp; Project Range:</strong>{' '}
                    {crewCount} Crew(s) ({avgCrewSize} workers/crew) • $
                    {minProjectValue.toLocaleString()} – ${maxProjectValue.toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      flashClick('save-next')
                      handleSaveQualification(true)
                    }}
                    className={`${styles.nextBtnBase} ${
                      clickedId === 'save-next' ? styles.flashSolid : styles.nextBtnIdle
                    }`}
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Save Profile &amp; Continue to Compliance Docs</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      flashClick('save-jobs')
                      handleSaveQualification(false)
                    }}
                    className={`${styles.secondaryBtnBase} ${
                      clickedId === 'save-jobs' ? styles.flashSoft : styles.secondaryBtnIdle
                    }`}
                  >
                    Save &amp; Finish Uploads Later (Browse Open Jobs)
                  </button>
                </div>
              </>
            )}

            {step < 4 && (
              <div className={styles.footerNav}>
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      flashClick('back')
                      setStep(step - 1)
                    }}
                    className={`${styles.backBtnBase} ${
                      clickedId === 'back' ? styles.flashSoft : styles.backBtnIdle
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                ) : (
                  <div />
                )}

                <button
                  type="button"
                  onClick={() => {
                    flashClick('next')
                    setStep(step + 1)
                  }}
                  className={`${styles.nextBtnBase} ${
                    clickedId === 'next' ? styles.flashSolid : styles.nextBtnIdle
                  }`}
                >
                  <span>Next Step</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {step === 4 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    flashClick('back-4')
                    setStep(3)
                  }}
                  className={`${styles.backBtnBase} ${
                    clickedId === 'back-4' ? styles.flashSoft : styles.backBtnIdle
                  }`}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Step 3</span>
                </button>
              </div>
            )}
          </div>
        )}

        {step === 5 && orgId && (
          <div className="space-y-5">
            <div className={styles.card}>
              <div>
                <span className={styles.stepBadge}>
                  <FileCheck2 className="w-3.5 h-3.5" /> Step 5 of {TOTAL_STEPS} • Final Step
                </span>
                <h1 className={styles.stepTitle}>Upload Your Compliance Documents</h1>
                <p className={styles.stepSub}>
                  Upload your <strong>W-9</strong>, <strong>General Liability COI</strong>,{' '}
                  <strong>Trade License</strong>, and sign the <strong>NDA</strong> online below. Once all 4 are submitted, send your application to K.S. Trenchco for review.
                </p>
              </div>
            </div>

            <ComplianceVault
              orgId={orgId}
              mode="onboarding"
              onSubmissionChange={setComplianceSummary}
            />

            <div className={styles.card}>
              {!complianceSummary.allSubmitted && (
                <p className="text-xs font-semibold text-[#1E3A5F] text-center">
                  Upload or sign all 4 documents above to unlock submission (still needed:{' '}
                  <strong>{complianceSummary.missingKeys.join(', ')}</strong>).
                </p>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    flashClick('back-5')
                    setStep(4)
                  }}
                  className={`${styles.backBtnBase} justify-center ${
                    clickedId === 'back-5' ? styles.flashSoft : styles.backBtnIdle
                  }`}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Edit Profile</span>
                </button>

                <button
                  type="button"
                  disabled={!complianceSummary.allSubmitted}
                  onClick={() => {
                    flashClick('finish-app')
                    handleSubmitApplicationForReview()
                  }}
                  className={`${styles.nextBtnBase} ${
                    clickedId === 'finish-app' ? styles.flashSolid : styles.nextBtnIdle
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Submit Application for Review</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  flashClick('finish-later')
                  router.push('/jobs')
                }}
                className={`${styles.secondaryBtnBase} ${
                  clickedId === 'finish-later' ? styles.flashSoft : styles.secondaryBtnIdle
                }`}
              >
                Save Progress &amp; Browse Open Jobs (Finish Uploads Later)
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default function OnboardingWizardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[rgb(255,255,255)] flex items-center justify-center text-[#1E3A5F] text-sm font-semibold">
          Loading Qualification Profile...
        </div>
      }
    >
      <OnboardingWizardContent />
    </Suspense>
  )
}
