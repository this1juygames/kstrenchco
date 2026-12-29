'use client'

import PortalMenuDropdown from '@/components/PortalMenuDropdown'

import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { Suspense, useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { reportStyles } from '@/styles/reports.styles'
import {
  JobHeaderContext,
  DailyReportRecord,
  DamageReportRecord,
  GalleryItem,
} from '@/components/reports/types'
import DailyUnitReportForm from '@/components/reports/DailyUnitReportForm'
import DamageReportForm from '@/components/reports/DamageReportForm'
import ReportPdfModal from '@/components/reports/ReportPdfModal'
import JobSharedFolderTab, { JobFolderCountBadge } from '@/components/dashboard/JobSharedFolderTab'
import { OUT_OF_TOWN_WAIVER_TEXT, resolve811Link } from '@/lib/legal/out-of-town-waiver'
import {
  ArrowLeft,
  MapPin,
  Navigation,
  MessageSquare,
  Camera,
  Send,
  Wrench,
  DollarSign,
  CheckCircle2,
  FileText,
  FileSpreadsheet,
  AlertTriangle,
  FolderOpen,
} from 'lucide-react'

const styles = {
  pageWrapper: 'min-h-screen bg-slate-50 text-slate-900 pb-16',
  header: 'sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur',
  headerInner: 'max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-2',
  secondaryBtn:
    'min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white active:bg-slate-100 md:hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition',
  mapsBtn:
    'min-h-[44px] px-4 py-2 rounded-xl bg-white active:bg-slate-100 md:hover:bg-blue-50 border border-[#FCA5A5] text-[#1560BD] text-xs font-bold flex items-center gap-1.5 shadow-xs transition',
  primaryBtn:
    'min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1560BD] active:bg-[#0C356B] md:hover:bg-[#10468C] border border-[#FCA5A5] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition',
  container: 'max-w-5xl mx-auto px-4 pt-5 space-y-5',
  card: 'bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-4',
}

interface JobDetail extends JobHeaderContext {
  description: string | null
  required_specialties: string[] | null
  required_equipment: string[] | null
  min_crews_needed: number | null
  estimated_budget: number | null
  status: string
}

interface JobMessage {
  id: string
  job_id: string
  sender_id: string | null
  message_type: string
  content: string
  created_at: string
}

function ActiveJobWorkspaceContent() {
  const params = useParams<{ id: string }>()
  const jobId = params?.id
  const router = useRouter()
  const supabase = createClient()

  const [job, setJob] = useState<JobDetail | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [orgId, setOrgId] = useState<string | null>(null)
  const [crewType, setCrewType] = useState<'In_House' | 'Subcontractor'>('Subcontractor')
  const [activeTab, setActiveTab] = useState<'daily' | 'damage' | 'overview' | 'folder'>('daily')

  useEffect(() => {
    const applyReportTab = (rep: string | null) => {
      if (rep === 'daily' || rep === 'damage' || rep === 'overview' || rep === 'folder') {
        setActiveTab(rep)
      }
    }
    applyReportTab(new URLSearchParams(window.location.search).get('report'))
    const onMenuNav = (e: Event) => {
      const detail = (e as CustomEvent<{ path?: string; report?: string }>).detail
      if (detail?.report === 'daily' || detail?.report === 'damage' || detail?.report === 'overview' || detail?.report === 'folder') {
        setActiveTab(detail.report)
      }
    }
    window.addEventListener('kstrench:menu-nav', onMenuNav)
    return () => window.removeEventListener('kstrench:menu-nav', onMenuNav)
  }, [])

  const [dailyReports, setDailyReports] = useState<DailyReportRecord[]>([])
  const [damageReports, setDamageReports] = useState<DamageReportRecord[]>([])
  const [messages, setMessages] = useState<JobMessage[]>([])
  const [jobGallery, setJobGallery] = useState<GalleryItem[]>([])
  const [loading, setLoading] = useState(true)

  // Out-of-Town Per Diem Waiver State
  const [jobWaiver, setJobWaiver] = useState<{
    id: string
    status: 'Pending' | 'Signed'
    waiver_text: string
    signer_name: string | null
    signer_title: string | null
    signed_at: string | null
  } | null>(null)
  const [waiverModalOpen, setWaiverModalOpen] = useState(false)
  const [waiverSignerName, setWaiverSignerName] = useState('')
  const [waiverSignerTitle, setWaiverSignerTitle] = useState('Owner / Authorized Representative')
  const [signingWaiver, setSigningWaiver] = useState(false)

  // PDF Preview Modal State
  const [pdfDaily, setPdfDaily] = useState<DailyReportRecord | null>(null)
  const [pdfDamage, setPdfDamage] = useState<DamageReportRecord | null>(null)

  // RFI Form State
  const [rfiText, setRfiText] = useState('')
  const [sendingRfi, setSendingRfi] = useState(false)

  // General Site Photo Upload
  const [photoCaption, setPhotoCaption] = useState('')
  const [photoStage, setPhotoStage] = useState<'Before' | 'In-Progress' | 'After'>('In-Progress')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const loadWorkspace = useCallback(async () => {
    if (!jobId) return

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.push('/login')
      return
    }
    setUserId(user.id)

    const { data: profile } = await supabase
      .from('profiles')
      .select('org_id, role')
      .eq('id', user.id)
      .maybeSingle()

    const currentOrgId = profile?.org_id || null
    setOrgId(currentOrgId)

    if (currentOrgId) {
      const { data: orgData } = await supabase
        .from('organizations')
        .select('company_type')
        .eq('id', currentOrgId)
        .maybeSingle()

      if (orgData?.company_type === 'In_House' || profile?.role === 'Field_Crew') {
        setCrewType('In_House')
      }
    }

    const { data: jobData, error: jobErr } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .single()

    if (jobErr || !jobData) {
      router.push('/dashboard/jobs')
      return
    }

    const typedJob = jobData as JobDetail
    const isAdmin = profile?.role === 'Admin' || profile?.role === 'Internal_Admin'
    const { data: crewAssign } = await supabase
      .from('job_crew_assignments')
      .select('id')
      .eq('job_id', jobId)
      .eq('profile_id', user.id)
      .maybeSingle()

    let inActiveCrewDay = false
    if (!isAdmin && !crewAssign && typedJob.assigned_org_id !== currentOrgId) {
      const { data: workerRow } = await supabase
        .from('in_house_workers')
        .select('id')
        .eq('profile_id', user.id)
        .maybeSingle()

      if (workerRow?.id) {
        const { data: dayMembers } = await supabase
          .from('job_crew_day_members')
          .select('id, job_crew_days!inner(job_id)')
          .eq('worker_id', workerRow.id)
          .eq('job_crew_days.job_id', jobId)
          .is('released_at', null)
          .limit(1)
        inActiveCrewDay = (dayMembers?.length || 0) > 0
      }
    }

    if (!isAdmin && typedJob.assigned_org_id !== currentOrgId && !crewAssign && !inActiveCrewDay) {
      router.push('/dashboard/jobs')
      return
    }

    setJob(typedJob)

    const [dailyRes, damageRes, msgRes] = await Promise.all([
      supabase
        .from('daily_reports')
        .select('*')
        .eq('job_id', jobId)
        .order('created_at', { ascending: false }),
      supabase
        .from('damage_reports')
        .select('*')
        .eq('job_id', jobId)
        .order('created_at', { ascending: false }),
      supabase
        .from('job_messages')
        .select('*')
        .eq('job_id', jobId)
        .order('created_at', { ascending: true }),
    ])

    const dReports = (dailyRes.data || []) as DailyReportRecord[]
    const dmgReports = (damageRes.data || []) as DamageReportRecord[]
    setDailyReports(dReports)
    setDamageReports(dmgReports)
    if (msgRes.data) setMessages(msgRes.data as JobMessage[])

    const targetWaiverOrg = typedJob.assigned_org_id || currentOrgId
    if (targetWaiverOrg) {
      const { data: waiverData } = await supabase
        .from('job_waivers')
        .select('*')
        .eq('job_id', jobId)
        .eq('org_id', targetWaiverOrg)
        .maybeSingle()
      setJobWaiver(waiverData || null)
    }

    // Build Job-Isolated Visual Gallery across Daily, Damage, and General Site folders
    const folderOrg = typedJob.assigned_org_id || currentOrgId
    if (folderOrg) {
      const subfolders: { prefix: string; category: 'Daily' | 'Damage' | 'Site' }[] = [
        { prefix: `${folderOrg}/${jobId}/daily`, category: 'Daily' },
        { prefix: `${folderOrg}/${jobId}/damage`, category: 'Damage' },
        { prefix: `${folderOrg}/${jobId}`, category: 'Site' },
      ]

      const items: GalleryItem[] = []
      for (const sf of subfolders) {
        const { data: files } = await supabase.storage
          .from('job-media')
          .list(sf.prefix, { sortBy: { column: 'created_at', order: 'desc' } })

        if (files) {
          for (const f of files) {
            if (!f.id || f.name === '.emptyFolderPlaceholder') continue
            const fullPath = `${sf.prefix}/${f.name}`
            const { data: signed } = await supabase.storage
              .from('job-media')
              .createSignedUrl(fullPath, 3600)

            if (signed?.signedUrl) {
              items.push({
                path: fullPath,
                url: signed.signedUrl,
                label: `[${sf.category}] ${f.name.replace(/^\d+_/, '')}`,
                category: sf.category,
                createdAt: f.created_at || '',
              })
            }
          }
        }
      }
      setJobGallery(items)
    }

    setLoading(false)
  }, [jobId, router, supabase])

  useEffect(() => {
    loadWorkspace()
  }, [loadWorkspace])

  const handleSignJobWaiver = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!jobWaiver || !userId || !waiverSignerName.trim()) {
      triggerErrorPopup('Please type your full legal name to sign the waiver.', 'Signature Required')
      return
    }

    setSigningWaiver(true)
    const { error } = await supabase
      .from('job_waivers')
      .update({
        status: 'Signed',
        signed_by: userId,
        signer_name: waiverSignerName.trim(),
        signer_title: waiverSignerTitle.trim() || 'Authorized Representative',
        signed_at: new Date().toISOString(),
      })
      .eq('id', jobWaiver.id)

    setSigningWaiver(false)

    if (error) {
      triggerErrorPopup(`Could not save waiver signature: ${error.message}`, 'Signature Failed')
      return
    }

    setWaiverModalOpen(false)
    triggerSuccessPopup(
      'Out-of-Town Per Diem & Travel Waiver signed and filed on this job.',
      'Waiver Signed'
    )
    await loadWorkspace()
  }

  const handleSendRfi = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!jobId || !userId || !rfiText.trim()) return

    setSendingRfi(true)
    setToast(null)

    const { error } = await supabase.from('job_messages').insert({
      job_id: jobId,
      sender_id: userId,
      message_type: 'RFI',
      content: rfiText.trim(),
    })

    setSendingRfi(false)

    if (error) {
      const errText = `Could not post RFI: ${error.message}`
      setToast({ type: 'err', text: errText })
      triggerErrorPopup(errText, "Could Not Post RFI")
      return
    }

    setRfiText('')
    setToast({ type: 'ok', text: 'RFI posted to the job thread.' })
    triggerSuccessPopup("RFI posted to the job thread.", "RFI Sent")
    await loadWorkspace()
  }

  const handleSitePhotoUpload = async (file: File | undefined) => {
    if (!file || !jobId || !orgId || !userId) return

    setUploadingPhoto(true)
    setToast(null)

    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const cleanNote = (photoCaption || photoStage)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40)

      const storagePath = `${orgId}/${jobId}/${Date.now()}_${photoStage.toLowerCase()}_${cleanNote || 'site'}.${ext}`

      const { error: upErr } = await supabase.storage
        .from('job-media')
        .upload(storagePath, file, { upsert: true })

      if (upErr) throw upErr

      await supabase.from('job_messages').insert({
        job_id: jobId,
        sender_id: userId,
        message_type: 'Photo_Log',
        content: `[${photoStage} Site Photo] ${photoCaption.trim() || file.name}`,
      })

      setPhotoCaption('')
      setToast({ type: 'ok', text: 'Site photo saved to this job gallery.' })
      triggerSuccessPopup("Site photo saved to this job gallery.", "Photo Saved")
      await loadWorkspace()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Photo upload failed.'
      setToast({ type: 'err', text: msg })
      triggerErrorPopup(msg, "Photo Upload Failed")
    } finally {
      setUploadingPhoto(false)
    }
  }

  if (loading || !job || !userId) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading Field Job Workspace...
      </div>
    )
  }

  const siteAddress =
    job.street_address ||
    job.location ||
    [job.job_city, job.job_state].filter(Boolean).join(', ') ||
    'Project Site'

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${siteAddress} ${job.job_city || ''} ${job.job_state || ''}`
  )}`

  return (
    <div className={styles.pageWrapper}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <button
            type="button"
            onClick={() => router.push('/dashboard/jobs')}
            className={styles.secondaryBtn}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>My Jobs</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.mapsBtn}
            >
              <Navigation className="w-4 h-4" />
              <span className="hidden sm:inline">Open in Maps</span>
            </a>
            <PortalMenuDropdown variant="light" align="right" />
          </div>
        </div>
      </header>

      <main className={styles.container}>
        {toast && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
              toast.type === 'err'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
        )}

        {/* Compact Job Header Banner */}
        <section className="bg-white border border-slate-200 border-t-4 border-t-blue-600 rounded-xl p-4 sm:p-5 shadow-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">
                {job.status}
              </span>
              {job.job_number && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  Job {String(job.job_number || '').trim().replace(/^#+/, '#')}
                </span>
              )}
              {job.warehouse_number && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                  WH #{job.warehouse_number}
                </span>
              )}
            </div>

            {job.estimated_budget != null && (
              <span className="text-xs sm:text-sm font-extrabold text-[#1560BD] flex items-center">
                <DollarSign className="w-4 h-4 text-[#1560BD]" />
                Est. ${Number(job.estimated_budget).toLocaleString()}
              </span>
            )}
          </div>

          {(() => {
            const ticketInfo = resolve811Link(job.ticket_811_url, job.job_state)
            return (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900">
                    {job.job_number ? `Job ${String(job.job_number || '').trim().replace(/^#+/, '#')}` : job.title}
                  </h1>
                  {job.title &&
                    job.job_number &&
                    job.title.replace(/^Job\s*#*/i, '').trim().toLowerCase() !== String(job.job_number || '').replace(/^#+/, '').trim().toLowerCase() && (
                      <p className="text-xs font-bold text-slate-600">{job.title}</p>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {job.ticket_811_number && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold">
                      811 #{job.ticket_811_number}
                    </span>
                  )}
                  <a
                    href={ticketInfo.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 border border-[#FCA5A5] text-[#1560BD] text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{ticketInfo.label} ↗</span>
                  </a>
                </div>
              </div>
            )
          })()}
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>
              {siteAddress}
              {job.job_city ? `, ${job.job_city}` : ''}
              {job.job_county ? ` (${job.job_county} County)` : ''}
              {job.job_state ? `, ${job.job_state}` : ''}
            </span>
          </a>
        </section>

        {/* Per-Job Out-of-Town Per Diem Waiver Banner */}
        {jobWaiver && (
          <section
            className={`rounded-xl border p-4 shadow-xs flex flex-wrap items-center justify-between gap-3 ${
              jobWaiver.status === 'Signed'
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-indigo-50/75 border border-[#FCA5A5]'
            }`}
          >
            <div className="space-y-0.5">
              <span
                className={`text-[11px] font-extrabold uppercase tracking-wider ${
                  jobWaiver.status === 'Signed' ? 'text-emerald-800' : 'text-[#4F46E5]'
                }`}
              >
                {jobWaiver.status === 'Signed'
                  ? 'Out-of-Town Per Diem Waiver • Signed'
                  : 'Action Required • Out-of-Town Per Diem & Travel Waiver'}
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-900">
                {jobWaiver.status === 'Signed'
                  ? `Signed by ${jobWaiver.signer_name} on ${
                      jobWaiver.signed_at
                        ? new Date(jobWaiver.signed_at).toLocaleDateString()
                        : 'file'
                    }`
                  : 'K.S. Trenchco sent an Out-of-Town Per Diem & Travel Expense Waiver for this job.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setWaiverModalOpen(true)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                jobWaiver.status === 'Signed'
                  ? 'bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-[#1560BD] hover:bg-[#10468C] border border-[#FCA5A5] text-white'
              }`}
            >
              {jobWaiver.status === 'Signed' ? 'View Signed Waiver' : 'Review & Sign Waiver'}
            </button>
          </section>
        )}

        {/* Centered Out-of-Town Waiver Modal */}
        {waiverModalOpen && jobWaiver && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setWaiverModalOpen(false)}
          >
            <div
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-200">
                    {job.job_number ? `Job ${String(job.job_number || '').trim().replace(/^#+/, '#')}` : job.title}
                  </span>
                  <h3 className="text-base font-extrabold">
                    Out-of-Town Per Diem &amp; Travel Waiver
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setWaiverModalOpen(false)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-red-600 text-xs font-bold text-white"
                >
                  Close ✕
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-line leading-relaxed max-h-60 overflow-y-auto">
                  {jobWaiver.waiver_text || OUT_OF_TOWN_WAIVER_TEXT}
                </div>

                {jobWaiver.status === 'Signed' ? (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                    <p className="font-extrabold">✓ Executed Digital Waiver</p>
                    <p>
                      Signed by: <strong>{jobWaiver.signer_name}</strong> ({jobWaiver.signer_title})
                    </p>
                    {jobWaiver.signed_at && (
                      <p>Timestamp: {new Date(jobWaiver.signed_at).toLocaleString()}</p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSignJobWaiver} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Authorized Signer Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={waiverSignerName}
                        onChange={(e) => setWaiverSignerName(e.target.value)}
                        placeholder="Type your full legal name"
                        className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-300 px-3.5 text-sm text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Title / Role
                      </label>
                      <input
                        type="text"
                        value={waiverSignerTitle}
                        onChange={(e) => setWaiverSignerTitle(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-300 px-3.5 text-sm text-slate-900"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setWaiverModalOpen(false)}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={signingWaiver}
                        className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold"
                      >
                        {signingWaiver ? 'Signing...' : 'I Agree & Sign Waiver'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4-Tab Mobile Field Switcher */}
        <nav className={"grid gap-1.5 bg-slate-200/80 p-1.5 rounded-xl grid-cols-2 sm:grid-cols-4"}>
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={activeTab === 'daily' ? reportStyles.tabBtnActive : reportStyles.tabBtnIdle}
          >
            <FileSpreadsheet className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Daily Sheet</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('damage')}
            className={activeTab === 'damage' ? reportStyles.tabBtnActive : reportStyles.tabBtnIdle}
          >
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>Damage Report</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={
              activeTab === 'overview' ? reportStyles.tabBtnActive : reportStyles.tabBtnIdle
            }
          >
            <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Photos &amp; RFIs</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('folder')}
            className={
              activeTab === 'folder' ? reportStyles.tabBtnActive : reportStyles.tabBtnIdle
            }
          >
            <FolderOpen className="w-4 h-4 text-[#1560BD] shrink-0" />
            <span className="inline-flex items-center">Job Folder<JobFolderCountBadge jobId={job.id} /></span>
          </button>
        </nav>

        {/* Tab 4: Released Blueprints & Job Folder */}
        {activeTab === 'folder' && (
          <JobSharedFolderTab
            jobId={job.id}
            dailyReports={dailyReports}
            onOpenDailyReport={() => setActiveTab('daily')}
          />
        )}

        {/* Tab 1: Daily Unit Report */}
        {activeTab === 'daily' && (
          <DailyUnitReportForm
            job={job}
            orgId={orgId || job.assigned_org_id || ''}
            userId={userId}
            crewType={crewType}
            existingReports={dailyReports}
            jobGallery={jobGallery}
            onSubmitted={loadWorkspace}
            onOpenPdf={(rep) => {
              setPdfDamage(null)
              setPdfDaily(rep)
            }}
          />
        )}

        {/* Tab 2: Construction Utility Damage Report */}
        {activeTab === 'damage' && (
          <DamageReportForm
            job={job}
            orgId={orgId || job.assigned_org_id || ''}
            userId={userId}
            crewType={crewType}
            existingReports={damageReports}
            jobGallery={jobGallery}
            onSubmitted={loadWorkspace}
            onOpenPdf={(rep) => {
              setPdfDaily(null)
              setPdfDamage(rep)
            }}
          />
        )}

        {/* Tab 3: Scope, All Job Photos (Isolated Gallery) & RFIs */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {job.description && (
              <section className={styles.card}>
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600" />
                  Approved Scope of Work
                </span>
                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">{job.description}</p>

                {(job.required_specialties?.length || job.required_equipment?.length) ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {job.required_specialties?.map((sp) => (
                      <span
                        key={sp}
                        className="px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200"
                      >
                        {sp}
                      </span>
                    ))}
                    {job.required_equipment?.map((eq) => (
                      <span
                        key={eq}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200"
                      >
                        <Wrench className="w-3 h-3" />
                        {eq}
                      </span>
                    ))}
                  </div>
                ) : null}
              </section>
            )}

            {/* General Site Photo Upload + Full Job-Isolated Gallery */}
            <section className={styles.card}>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Camera className="w-5 h-5 text-blue-600" />
                  <span>Job Photo Gallery ({jobGallery.length})</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  All daily, damage, and general site photos isolated strictly to this job.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={photoStage}
                  onChange={(e) =>
                    setPhotoStage(e.target.value as 'Before' | 'In-Progress' | 'After')
                  }
                  className="min-h-[46px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
                >
                  <option value="Before">Stage: Before Work</option>
                  <option value="In-Progress">Stage: In-Progress</option>
                  <option value="After">Stage: Completed / Restored</option>
                </select>

                <input
                  type="text"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="Caption (e.g. Bore pit #2 backfill)"
                  className="sm:col-span-2 min-h-[46px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                />
              </div>

              <label className="w-full min-h-[48px] rounded-xl bg-[#1560BD] hover:bg-[#10468C] border border-[#FCA5A5] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition">
                <Camera className="w-4 h-4 text-white" />
                <span>
                  {uploadingPhoto ? 'Uploading Site Photo...' : 'Take Photo or Choose from Gallery'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploadingPhoto}
                  onChange={(e) => {
                    handleSitePhotoUpload(e.target.files?.[0])
                    e.target.value = ''
                  }}
                  className="hidden"
                />
              </label>

              {jobGallery.length > 0 && (
                <div className={reportStyles.galleryGrid}>
                  {jobGallery.map((photo) => (
                    <a
                      key={photo.path}
                      href={photo.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={reportStyles.galleryCard}
                    >
                      <img src={photo.url} alt={photo.label} className={reportStyles.galleryImg} />
                      <div className={reportStyles.galleryCaption}>{photo.label}</div>
                    </a>
                  ))}
                </div>
              )}
            </section>

            {/* Job-Tied RFI Thread */}
            <section className={styles.card}>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-blue-600" />
                  <span>Job-Tied RFI &amp; Field Q&amp;A Thread</span>
                </h2>
              </div>

              <div className="space-y-2.5 max-h-[340px] overflow-y-auto">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-xl border border-slate-200">
                    No RFIs or field notes logged yet.
                  </p>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-blue-700">
                          [{msg.message_type || 'RFI'}]
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(msg.created_at).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-slate-800 leading-relaxed">{msg.content}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendRfi} className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <input
                  type="text"
                  required
                  value={rfiText}
                  onChange={(e) => setRfiText(e.target.value)}
                  placeholder="Post a field RFI or update for K.S. Trenchco..."
                  className="flex-1 min-h-[46px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                />
                <button type="submit" disabled={sendingRfi} className={styles.primaryBtn}>
                  <Send className="w-4 h-4 text-white" />
                  <span>{sendingRfi ? 'Posting...' : 'Post RFI'}</span>
                </button>
              </form>
            </section>
          </div>
        )}
      </main>

      <ReportPdfModal
        dailyReport={pdfDaily}
        damageReport={pdfDamage}
        jobTitle={job.title}
        onClose={() => {
          setPdfDaily(null)
          setPdfDamage(null)
        }}
      />
    </div>
  )
}

export default function ActiveJobWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
          Loading Active Job Workspace...
        </div>
      }
    >
      <ActiveJobWorkspaceContent />
    </Suspense>
  )
}
