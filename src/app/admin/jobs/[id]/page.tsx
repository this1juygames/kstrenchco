'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  Users,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import BlueprintViewerModal from '@/components/job-packets/BlueprintViewerModal'
import JobFolderUploadQueue from '@/components/admin/JobFolderUploadQueue'
import PageSharePickerModal from '@/components/admin/PageSharePickerModal'
import JobSharedFolderTab from '@/components/dashboard/JobSharedFolderTab'
import {
  JOB_PACKETS_BUCKET,
  type JobPacketFile,
  type JobPacketRecipient,
  type JobPacketShare,
  type ViewerTarget,
} from '@/types/job-packets'
import {
  formatBytes,
  isImageFile,
  isPdfFile,
  normalizeFolderPath,
  printSignedFile,
} from '@/lib/job-packets/pdf-utils'

interface JobHeader {
  id: string
  title: string | null
  job_number: string | null
  location: string | null
  job_city: string | null
  job_state: string | null
  status: string | null
  ticket_811_number: string | null
  ticket_811_url: string | null
}

const styles = {
  page: 'min-h-screen bg-slate-50 pb-16',
  topBar:
    'sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3 sm:px-6',
  topInner:
    'max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5',
  backLink:
    'inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:text-blue-600 min-h-[40px] w-fit',
  container: 'max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5',
  headerCard:
    'bg-white border border-[#FCA5A5] border-t-4 border-t-[#1560BD] rounded-2xl p-4 sm:p-6 shadow-sm space-y-3',
  jobTitle: 'text-lg sm:text-2xl font-extrabold text-slate-900 tracking-tight',
  metaRow: 'flex flex-wrap items-center gap-2 text-xs text-slate-600',
  metaPill:
    'inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 font-semibold text-slate-700',
  adminPill:
    'inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-bold text-[#4F46E5]',
  tabRow: 'flex items-center gap-2 border-b border-slate-200 overflow-x-auto',
  tabBase:
    'min-h-[46px] px-4 text-sm font-bold whitespace-nowrap border-b-2 transition flex items-center gap-2',
  tabActive: 'border-[#1560BD] text-[#1560BD]',
  tabIdle: 'border-transparent text-slate-500 hover:text-slate-800',
  card: 'bg-white border border-[#FCA5A5] rounded-2xl p-4 sm:p-5 shadow-sm space-y-4',
  toolbarRow:
    'flex flex-col sm:flex-row sm:items-center justify-between gap-3',
  breadcrumbRow: 'flex flex-wrap items-center gap-1 text-xs sm:text-sm',
  crumbBtn:
    'min-h-[36px] px-2 rounded-lg font-bold text-slate-700 hover:bg-slate-100 hover:text-blue-600 transition',
  crumbCurrent:
    'min-h-[36px] px-2 flex items-center font-extrabold text-slate-900',
  searchWrap: 'relative w-full sm:w-72',
  searchInput:
    'w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white',
  folderGrid: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5',
  folderBtn:
    'min-h-[54px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50 hover:border-blue-300 flex items-center gap-3 text-left transition',
  fileList: 'divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden',
  fileRow:
    'p-3.5 sm:p-4 bg-white hover:bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3',
  fileInfo: 'flex items-start gap-3 min-w-0 flex-1',
  fileName: 'text-sm font-bold text-slate-900 break-words',
  fileMeta: 'text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5',
  actionRow: 'flex flex-wrap items-center gap-2 shrink-0',
  btnPrimary:
    'w-fit min-h-[44px] px-3.5 rounded-xl bg-[#1560BD] hover:bg-[#10468C] active:bg-[#0C356B] border border-[#FCA5A5] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition',
  btnShare:
    'w-fit min-h-[44px] px-3.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-[#FCA5A5] disabled:opacity-50 text-[#4F46E5] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition',
  btnSecondary:
    'w-fit min-h-[44px] px-3.5 rounded-xl border border-[#FCA5A5] bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition',
  btnDanger:
    'w-fit min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-[#FCA5A5] bg-white hover:bg-red-50 text-red-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition',
  shareCard:
    'rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3',
  recipientChip:
    'inline-flex items-center rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-blue-800',
  revBadge:
    'inline-flex items-center rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[11px] font-bold',
  noticeBox:
    'rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center justify-between gap-2',
  errorBox:
    'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 flex items-start gap-2',
  emptyBox:
    'rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500',
}

function formatPagesBadge(pages: number[] | null, pageCount: number): string {
  if (!pages || pages.length === 0) {
    return `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`
  }
  if (pages.length <= 6) {
    return `Pages ${pages.join(', ')}`
  }
  return `${pages.length} selected pages`
}

function AdminJobFolderInner() {
  const params = useParams<{ id: string }>()
  const jobId = typeof params?.id === 'string' ? params.id : ''
  const supabase = useMemo(() => createClient(), [])

  const [job, setJob] = useState<JobHeader | null>(null)
  const [files, setFiles] = useState<JobPacketFile[]>([])
  const [shares, setShares] = useState<JobPacketShare[]>([])
  const [recipients, setRecipients] = useState<JobPacketRecipient[]>([])

  const [workersMap, setWorkersMap] = useState<Record<string, string>>({})
  const [crewsMap, setCrewsMap] = useState<Record<string, string>>({})
  const [orgsMap, setOrgsMap] = useState<Record<string, string>>({})

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const searchParams = useSearchParams()
  const [activeTab, setActiveTab] = useState<'master' | 'released'>(() =>
    searchParams.get('tab') === 'released' ? 'released' : 'master'
  )

  useEffect(() => {
    const tabParam = searchParams.get('tab')
    if (tabParam === 'released' || tabParam === 'master') {
      setActiveTab(tabParam)
    }
  }, [searchParams])
  const [currentFolder, setCurrentFolder] = useState('')
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const [viewerTarget, setViewerTarget] = useState<ViewerTarget | null>(null)
  const [shareSourceFile, setShareSourceFile] = useState<JobPacketFile | null>(
    null
  )

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (!jobId) return
      if (silent) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      try {
        const [jobRes, fileRes, shareRes, recRes, wRes, cRes, oRes] =
          await Promise.all([
            supabase
              .from('jobs')
              .select(
                'id, title, job_number, location, job_city, job_state, status, ticket_811_number, ticket_811_url'
              )
              .eq('id', jobId)
              .maybeSingle(),
            supabase
              .from('job_packet_files')
              .select('*')
              .eq('job_id', jobId)
              .order('folder_path', { ascending: true })
              .order('file_name', { ascending: true }),
            supabase
              .from('job_packet_shares')
              .select('*')
              .eq('job_id', jobId)
              .order('updated_at', { ascending: false }),
            supabase
              .from('job_packet_recipients')
              .select('*')
              .eq('job_id', jobId),
            supabase.from('in_house_workers').select('id, full_name'),
            supabase.from('in_house_crews').select('id, name'),
            supabase.from('organizations').select('id, name'),
          ])

        if (jobRes.error) throw new Error(jobRes.error.message)
        if (!jobRes.data) throw new Error('Job not found.')
        if (fileRes.error) throw new Error(fileRes.error.message)
        if (shareRes.error) throw new Error(shareRes.error.message)

        setJob(jobRes.data as JobHeader)
        setFiles((fileRes.data || []) as JobPacketFile[])
        setShares((shareRes.data || []) as JobPacketShare[])
        setRecipients((recRes.data || []) as JobPacketRecipient[])

        const wMap: Record<string, string> = {}
        for (const w of wRes.data || []) wMap[w.id] = w.full_name
        setWorkersMap(wMap)

        const cMap: Record<string, string> = {}
        for (const c of cRes.data || []) cMap[c.id] = c.name
        setCrewsMap(cMap)

        const oMap: Record<string, string> = {}
        for (const o of oRes.data || []) oMap[o.id] = o.name
        setOrgsMap(oMap)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load job folder.'
        )
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [jobId, supabase]
  )

  useEffect(() => {
    void loadWorkspace(false)
  }, [loadWorkspace])

  const breadcrumbs = useMemo(() => {
    const clean = normalizeFolderPath(currentFolder)
    if (!clean) return []
    const parts = clean.split('/')
    return parts.map((name, idx) => ({
      name,
      path: parts.slice(0, idx + 1).join('/'),
    }))
  }, [currentFolder])

  const shareCountByFile = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const s of shares) {
      if (s.source_file_id) {
        counts[s.source_file_id] = (counts[s.source_file_id] || 0) + 1
      }
    }
    return counts
  }, [shares])

  const recipientsByShare = useMemo(() => {
    const map: Record<string, JobPacketRecipient[]> = {}
    for (const r of recipients) {
      if (!map[r.share_id]) map[r.share_id] = []
      map[r.share_id].push(r)
    }
    return map
  }, [recipients])

  const searchLower = search.trim().toLowerCase()

  const { childFolders, visibleFiles } = useMemo(() => {
    if (searchLower) {
      const matched = files.filter(
        (f) =>
          f.file_name.toLowerCase().includes(searchLower) ||
          f.folder_path.toLowerCase().includes(searchLower)
      )
      return { childFolders: [] as Array<{ name: string; path: string; count: number }>, visibleFiles: matched }
    }

    const active = normalizeFolderPath(currentFolder)
    const folderCounts = new Map<string, number>()
    const direct: JobPacketFile[] = []

    for (const f of files) {
      const fp = normalizeFolderPath(f.folder_path)
      if (fp === active) {
        direct.push(f)
        continue
      }
      if (!active && fp) {
        const first = fp.split('/')[0]
        folderCounts.set(first, (folderCounts.get(first) || 0) + 1)
      } else if (active && fp.startsWith(`${active}/`)) {
        const rest = fp.slice(active.length + 1)
        const nextSeg = rest.split('/')[0]
        if (nextSeg) {
          folderCounts.set(nextSeg, (folderCounts.get(nextSeg) || 0) + 1)
        }
      }
    }

    const folders = Array.from(folderCounts.entries())
      .map(([name, count]) => ({
        name,
        path: active ? `${active}/${name}` : name,
        count,
      }))
      .sort((a, b) => a.name.localeCompare(b.name))

    return { childFolders: folders, visibleFiles: direct }
  }, [files, currentFolder, searchLower])

  const signStorageUrl = async (storagePath: string): Promise<string> => {
    const { data, error: signErr } = await supabase.storage
      .from(JOB_PACKETS_BUCKET)
      .createSignedUrl(storagePath, 3600)
    if (signErr || !data?.signedUrl) {
      throw new Error(signErr?.message || 'Could not generate file link.')
    }
    return data.signedUrl
  }

  const handleOpenMasterFile = async (file: JobPacketFile) => {
    setBusyId(file.id)
    setError(null)
    try {
      const signedUrl = await signStorageUrl(file.storage_path)
      setViewerTarget({
        title: file.file_name,
        subtitle: file.folder_path
          ? `${file.folder_path} • ${formatBytes(file.file_size)}`
          : `Master Job Folder • ${formatBytes(file.file_size)}`,
        signedUrl,
        mimeType: file.mime_type,
        fileName: file.file_name,
        pageCount: file.page_count,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open file.')
    } finally {
      setBusyId(null)
    }
  }

  const handlePrintMasterFile = async (file: JobPacketFile) => {
    setBusyId(file.id)
    setError(null)
    try {
      const signedUrl = await signStorageUrl(file.storage_path)
      await printSignedFile(signedUrl, {
        mimeType: file.mime_type,
        fileName: file.file_name,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to print file.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteMasterFile = async (file: JobPacketFile) => {
    const ok = window.confirm(
      `Delete "${file.file_name}" from the Admin master folder? (Previously released packets remain intact until revoked separately.)`
    )
    if (!ok) return

    setBusyId(file.id)
    setError(null)
    try {
      const { error: dbErr } = await supabase
        .from('job_packet_files')
        .delete()
        .eq('id', file.id)
      if (dbErr) throw new Error(dbErr.message)

      await supabase.storage
        .from(JOB_PACKETS_BUCKET)
        .remove([file.storage_path])
      setFiles((prev) => prev.filter((f) => f.id !== file.id))
      setToast(`Deleted "${file.file_name}" from master folder.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete file.')
    } finally {
      setBusyId(null)
    }
  }

  const handleOpenShare = async (share: JobPacketShare) => {
    setBusyId(share.id)
    setError(null)
    try {
      const signedUrl = await signStorageUrl(share.storage_path)
      setViewerTarget({
        title: share.label,
        subtitle: `Rev ${share.revision} • ${formatPagesBadge(
          share.selected_pages,
          share.page_count
        )}`,
        signedUrl,
        mimeType: share.mime_type,
        fileName: `${share.label.replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`,
        pageCount: share.page_count,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open packet.')
    } finally {
      setBusyId(null)
    }
  }

  const handlePrintShare = async (share: JobPacketShare) => {
    setBusyId(share.id)
    setError(null)
    try {
      const signedUrl = await signStorageUrl(share.storage_path)
      await printSignedFile(signedUrl, {
        mimeType: share.mime_type,
        fileName: share.label,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to print packet.')
    } finally {
      setBusyId(null)
    }
  }

  const handleRevokeShare = async (share: JobPacketShare) => {
    const ok = window.confirm(
      `Revoke "${share.label}"? Assigned crews and subcontractors will no longer see it.`
    )
    if (!ok) return

    setBusyId(share.id)
    setError(null)
    try {
      const { error: dbErr } = await supabase
        .from('job_packet_shares')
        .delete()
        .eq('id', share.id)
      if (dbErr) throw new Error(dbErr.message)

      await supabase.storage
        .from(JOB_PACKETS_BUCKET)
        .remove([share.storage_path])
      setShares((prev) => prev.filter((s) => s.id !== share.id))
      setRecipients((prev) => prev.filter((r) => r.share_id !== share.id))
      setToast(`Revoked "${share.label}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke packet.')
    } finally {
      setBusyId(null)
    }
  }

  const formatRecipientChip = (r: JobPacketRecipient): string => {
    if (r.recipient_type === 'all_assigned') return 'Everyone Assigned'
    if (r.recipient_type === 'crew') {
      return `Crew: ${r.crew_id ? crewsMap[r.crew_id] || 'Standing Crew' : 'Crew'}`
    }
    if (r.recipient_type === 'org') {
      return `Sub: ${r.org_id ? orgsMap[r.org_id] || 'Subcontractor' : 'Sub'}`
    }
    return r.worker_id ? workersMap[r.worker_id] || 'In-House Worker' : 'Worker'
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-7 h-7 animate-spin text-[#1560BD]" />
        <p className="text-sm font-semibold text-slate-600">
          Loading job folder workspace…
        </p>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <div className={styles.topInner}>
          <Link href="/admin/jobs" className={styles.backLink}>
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All Jobs</span>
          </Link>
          <button
            type="button"
            onClick={() => void loadWorkspace(true)}
            disabled={refreshing}
            className={styles.btnSecondary}
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <main className={styles.container}>
        {error && (
          <div className={styles.errorBox}>
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {toast && (
          <div className={styles.noticeBox}>
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="underline font-bold shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {job && (
          <section className={styles.headerCard}>
            <div>
              <h1 className={styles.jobTitle}>
                {job.job_number ? `#${job.job_number} — ` : ''}
                {job.title || 'Job Folder'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                {job.location ||
                  [job.job_city, job.job_state].filter(Boolean).join(', ') ||
                  'Utility Job Packet Workspace'}
              </p>
            </div>
            <div className={styles.metaRow}>
              <span className={styles.adminPill}>
                <Lock className="w-3.5 h-3.5" />
                Master Folder: Admin Only
              </span>
              <span className={styles.metaPill}>
                {files.length} master {files.length === 1 ? 'file' : 'files'}
              </span>
              <span className={styles.metaPill}>
                {shares.length} released{' '}
                {shares.length === 1 ? 'packet' : 'packets'}
              </span>
              {job.status && (
                <span className={styles.metaPill}>{job.status}</span>
              )}
              {job.ticket_811_number && (
                <span className={styles.metaPill}>
                  811 #{job.ticket_811_number}
                </span>
              )}
            </div>
          </section>
        )}

        <div className={styles.tabRow} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'master'}
            onClick={() => setActiveTab('master')}
            className={`${styles.tabBase} ${
              activeTab === 'master' ? styles.tabActive : styles.tabIdle
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>Master Folder ({files.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'released'}
            onClick={() => setActiveTab('released')}
            className={`${styles.tabBase} ${
              activeTab === 'released' ? styles.tabActive : styles.tabIdle
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Released to Crew / Subs ({shares.length})</span>
          </button>
        </div>

        {activeTab === 'master' ? (
          <div className="space-y-5">
            <JobFolderUploadQueue
              jobId={jobId}
              defaultFolder={currentFolder}
              onUploaded={(uploaded) => {
                setFiles((prev) => {
                  const byId = new Map(prev.map((f) => [f.id, f]))
                  for (const row of uploaded) byId.set(row.id, row)
                  return Array.from(byId.values()).sort((a, b) => {
                    const fp = a.folder_path.localeCompare(b.folder_path)
                    return fp !== 0 ? fp : a.file_name.localeCompare(b.file_name)
                  })
                })
                setToast(
                  `Uploaded ${uploaded.length} ${
                    uploaded.length === 1 ? 'file' : 'files'
                  } to the Admin-only job folder.`
                )
              }}
            />

            <section className={styles.card}>
              <div className={styles.toolbarRow}>
                <nav className={styles.breadcrumbRow} aria-label="Folders">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFolder('')
                      setSearch('')
                    }}
                    className={
                      breadcrumbs.length === 0
                        ? styles.crumbCurrent
                        : styles.crumbBtn
                    }
                  >
                    All Files
                  </button>
                  {breadcrumbs.map((b, idx) => (
                    <span key={b.path} className="inline-flex items-center">
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentFolder(b.path)
                          setSearch('')
                        }}
                        className={
                          idx === breadcrumbs.length - 1
                            ? styles.crumbCurrent
                            : styles.crumbBtn
                        }
                      >
                        {b.name}
                      </button>
                    </span>
                  ))}
                </nav>

                <div className={styles.searchWrap}>
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search all job files…"
                    className={styles.searchInput}
                  />
                </div>
              </div>

              {childFolders.length > 0 && (
                <div className={styles.folderGrid}>
                  {childFolders.map((folder) => (
                    <button
                      key={folder.path}
                      type="button"
                      onClick={() => setCurrentFolder(folder.path)}
                      className={styles.folderBtn}
                    >
                      <Folder className="w-5 h-5 text-[#1560BD] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {folder.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {folder.count} {folder.count === 1 ? 'file' : 'files'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {visibleFiles.length === 0 && childFolders.length === 0 ? (
                <div className={styles.emptyBox}>
                  {searchLower
                    ? 'No files match your search.'
                    : 'No files in this folder yet. Drop a Comporium/utility folder or PDFs above to view them full screen and share selected pages.'}
                </div>
              ) : visibleFiles.length > 0 ? (
                <div className={styles.fileList}>
                  {visibleFiles.map((file) => {
                    const isPdf = isPdfFile(file.mime_type, file.file_name)
                    const isImg = isImageFile(file.mime_type, file.file_name)
                    const releasedCount = shareCountByFile[file.id] || 0
                    const isBusy = busyId === file.id
                    return (
                      <div key={file.id} className={styles.fileRow}>
                        <div className={styles.fileInfo}>
                          {isImg ? (
                            <ImageIcon className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                          ) : (
                            <FileText className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className={styles.fileName}>{file.file_name}</p>
                            <div className={styles.fileMeta}>
                              {searchLower && file.folder_path && (
                                <span className="font-semibold text-slate-600">
                                  {file.folder_path}/
                                </span>
                              )}
                              <span>{formatBytes(file.file_size)}</span>
                              {file.page_count ? (
                                <span>
                                  {file.page_count}{' '}
                                  {file.page_count === 1 ? 'page' : 'pages'}
                                </span>
                              ) : null}
                              {releasedCount > 0 ? (
                                <span className="text-emerald-700 font-bold">
                                  {releasedCount} shared{' '}
                                  {releasedCount === 1 ? 'packet' : 'packets'}
                                </span>
                              ) : (
                                <span className="text-[#4F46E5] font-semibold">
                                  Admin Only
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className={styles.actionRow}>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleOpenMasterFile(file)}
                            className={styles.btnPrimary}
                          >
                            {isBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                            <span>View</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handlePrintMasterFile(file)}
                            className={styles.btnSecondary}
                          >
                            <Printer className="w-4 h-4" />
                            <span className="hidden sm:inline">Print</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setShareSourceFile(file)}
                            className={styles.btnShare}
                          >
                            <Share2 className="w-4 h-4" />
                            <span>
                              {isPdf ? 'Release Pages' : 'Release File'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteMasterFile(file)}
                            className={styles.btnDanger}
                            aria-label={`Delete ${file.file_name}`}
                            title="Delete from master folder"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : null}
            </section>
          </div>
        ) : (
          <section className={styles.card}>
            <JobSharedFolderTab
              jobId={jobId}
              sharesOverride={shares}
              isAdminView
              recipientsByShare={recipientsByShare}
              formatRecipientChip={formatRecipientChip}
              busyShareId={busyId}
              onRefresh={() => loadWorkspace(true)}
              canUpdateShare={(share) =>
                Boolean(
                  share.source_file_id &&
                    files.some((f) => f.id === share.source_file_id)
                )
              }
              onUpdateShare={(share) => {
                const source = share.source_file_id
                  ? files.find((f) => f.id === share.source_file_id) || null
                  : null
                if (source) setShareSourceFile(source)
              }}
              onRevokeShare={(share) => void handleRevokeShare(share)}
            />
          </section>
        )}
      </main>

      <BlueprintViewerModal
        target={viewerTarget}
        onClose={() => setViewerTarget(null)}
      />

      <PageSharePickerModal
        jobId={jobId}
        sourceFile={shareSourceFile}
        existingShares={shares}
        onClose={() => setShareSourceFile(null)}
        onShared={(saved) => {
          setShares((prev) => {
            const rest = prev.filter((s) => s.id !== saved.id)
            return [saved, ...rest]
          })
          setToast(`Released "${saved.label}" (Rev ${saved.revision}).`)
          void loadWorkspace(true)
        }}
      />
    </div>
  )
}

export default function AdminJobFolderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        </div>
      }
    >
      <AdminJobFolderInner />
    </Suspense>
  )
}
