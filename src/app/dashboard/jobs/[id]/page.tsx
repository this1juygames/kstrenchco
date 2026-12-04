'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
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
} from 'lucide-react'

const styles = {
  pageWrapper: 'min-h-screen bg-slate-50 text-slate-900 pb-16',
  header: 'sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur',
  headerInner: 'max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-2',
  secondaryBtn:
    'min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white active:bg-slate-100 md:hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition',
  mapsBtn:
    'min-h-[44px] px-4 py-2 rounded-lg bg-amber-400 active:bg-amber-500 md:hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition',
  primaryBtn:
    'min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 active:bg-blue-700 md:hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition',
  container: 'max-w-5xl mx-auto px-4 pt-5 space-y-6',
  card: 'bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-4',
}

interface JobDetail {
  id: string
  title: string
  description: string | null
  location: string | null
  job_city: string | null
  job_state: string | null
  required_specialties: string[] | null
  required_equipment: string[] | null
  min_crews_needed: number | null
  estimated_budget: number | null
  status: string
  assigned_org_id: string | null
}

interface JobMessage {
  id: string
  job_id: string
  sender_id: string | null
  message_type: string
  content: string
  created_at: string
}

interface SitePhoto {
  name: string
  url: string
  createdAt: string
}

function ActiveJobWorkspaceContent() {
  const params = useParams<{ id: string }>()
  const jobId = params?.id
  const router = useRouter()
  const supabase = createClient()

  const [job, setJob] = useState<JobDetail | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [orgId, setOrgId] = useState<string | null>(null)
  const [messages, setMessages] = useState<JobMessage[]>([])
  const [photos, setPhotos] = useState<SitePhoto[]>([])
  const [loading, setLoading] = useState(true)

  // RFI Form State
  const [rfiText, setRfiText] = useState('')
  const [sendingRfi, setSendingRfi] = useState(false)

  // Photo Log Form State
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
    if (!isAdmin && typedJob.assigned_org_id !== currentOrgId) {
      router.push('/dashboard/jobs')
      return
    }

    setJob(typedJob)

    const { data: msgData } = await supabase
      .from('job_messages')
      .select('*')
      .eq('job_id', jobId)
      .order('created_at', { ascending: true })

    if (msgData) setMessages(msgData as JobMessage[])

    // Load field photos from private job-media bucket
    const folderOrg = typedJob.assigned_org_id || currentOrgId
    if (folderOrg) {
      const folderPath = `${folderOrg}/${jobId}`
      const { data: fileList } = await supabase.storage
        .from('job-media')
        .list(folderPath, { sortBy: { column: 'created_at', order: 'desc' } })

      if (fileList && fileList.length > 0) {
        const validFiles = fileList.filter((f) => f.name !== '.emptyFolderPlaceholder')
        const resolvedPhotos: SitePhoto[] = []

        for (const f of validFiles) {
          const { data: signed } = await supabase.storage
            .from('job-media')
            .createSignedUrl(`${folderPath}/${f.name}`, 3600)

          if (signed?.signedUrl) {
            resolvedPhotos.push({
              name: f.name,
              url: signed.signedUrl,
              createdAt: f.created_at || '',
            })
          }
        }
        setPhotos(resolvedPhotos)
      } else {
        setPhotos([])
      }
    }

    setLoading(false)
  }, [jobId, router, supabase])

  useEffect(() => {
    loadWorkspace()
  }, [loadWorkspace])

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
      setToast({ type: 'err', text: `Could not post RFI: ${error.message}` })
      return
    }

    setRfiText('')
    setToast({ type: 'ok', text: 'RFI posted to the job thread.' })
    await loadWorkspace()
  }

  const handlePhotoUpload = async (file: File | undefined) => {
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

      if (upErr) throw upErr;

      await supabase.from('job_messages').insert({
        job_id: jobId,
        sender_id: userId,
        message_type: 'Photo_Log',
        content: `[${photoStage} Site Photo] ${photoCaption.trim() || file.name}`,
      })

      setPhotoCaption('')
      setToast({ type: 'ok', text: 'Field photo saved to the job log.' })
      await loadWorkspace()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Photo upload failed.'
      setToast({ type: 'err', text: msg })
    } finally {
      setUploadingPhoto(false)
    }
  }

  if (loading || !job) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading Active Job Workspace...
      </div>
    )
  }

  const siteAddress =
    job.location ||
    [job.job_city, job.job_state].filter(Boolean).join(', ') ||
    'Project Site'

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    siteAddress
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

          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.mapsBtn}
          >
            <Navigation className="w-4 h-4" />
            <span>Open in Maps</span>
          </a>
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

        {/* 1. Scope & Schedule Header */}
        <section className="bg-white border border-slate-200 border-t-4 border-t-blue-600 rounded-xl p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              Status: {job.status}
            </span>

            {job.estimated_budget != null && (
              <span className="text-sm font-extrabold text-blue-700 flex items-center">
                <DollarSign className="w-4 h-4 text-amber-500" />
                Contract Est. ${Number(job.estimated_budget).toLocaleString()}
              </span>
            )}
          </div>

          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {job.title}
            </h1>
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-blue-600 hover:underline mt-1"
            >
              <MapPin className="w-4 h-4 shrink-0" />
              <span>{siteAddress} (Tap for Turn-by-Turn Directions)</span>
            </a>
          </div>

          {job.description && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                Approved Scope of Work
              </span>
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                {job.description}
              </p>
            </div>
          )}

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

        {/* 2. Mobile Daily Photo Log */}
        <section className={styles.card}>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Camera className="w-5 h-5 text-blue-600" />
              <span>Mobile Daily Photo Log</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Snap before, in-progress, or restoration photos directly from the field.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={photoStage}
              onChange={(e) =>
                setPhotoStage(e.target.value as 'Before' | 'In-Progress' | 'After')
              }
              className="min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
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
              className="sm:col-span-2 min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
            />
          </div>

          <label className="w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition">
            <Camera className="w-4 h-4 text-amber-300" />
            <span>
              {uploadingPhoto ? 'Uploading Site Photo...' : 'Take Photo or Choose from Gallery'}
            </span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={uploadingPhoto}
              onChange={(e) => {
                handlePhotoUpload(e.target.files?.[0])
                e.target.value = ''
              }}
              className="hidden"
            />
          </label>

          {photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              {photos.map((photo) => (
                <a
                  key={photo.name}
                  href={photo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-xl overflow-hidden border border-slate-200 bg-slate-100 block"
                >
                  <img
                    src={photo.url}
                    alt={photo.name}
                    className="w-full h-36 object-cover group-hover:opacity-90 transition"
                  />
                  <div className="p-2 bg-white text-[11px] font-medium text-slate-700 truncate">
                    {photo.name.replace(/^\d+_/, '')}
                  </div>
                </a>
              ))}
            </div>
          )}
        </section>

        {/* 3. Job-Tied RFI & Field Thread */}
        <section className={styles.card}>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-blue-600" />
              <span>Job-Tied RFI &amp; Field Q&amp;A Thread</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Keep locate questions, change requests, and field updates permanently tied to this job.
            </p>
          </div>

          <div className="space-y-2.5 max-h-[360px] overflow-y-auto">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-xl border border-slate-200">
                No RFIs or field notes logged yet. Post a question below to notify Kyle, Kathy, and Will.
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
              className="flex-1 min-h-[44px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
            />
            <button type="submit" disabled={sendingRfi} className={styles.primaryBtn}>
              <Send className="w-4 h-4 text-amber-300" />
              <span>{sendingRfi ? 'Posting...' : 'Post RFI'}</span>
            </button>
          </form>
        </section>
      </main>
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
