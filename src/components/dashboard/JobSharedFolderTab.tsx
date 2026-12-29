'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Eye,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Printer,
  RefreshCw,
  Share2,
  Trash2,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import BlueprintViewerModal from '@/components/job-packets/BlueprintViewerModal'
import {
  JOB_PACKETS_BUCKET,
  type JobPacketRecipient,
  type JobPacketShare,
  type ViewerTarget,
} from '@/types/job-packets'
import {
  formatBytes,
  isImageFile,
  printSignedFile,
} from '@/lib/job-packets/pdf-utils'

interface JobSharedFolderTabProps {
  jobId: string
  sharesOverride?: JobPacketShare[]
  isAdminView?: boolean
  recipientsByShare?: Record<string, JobPacketRecipient[]>
  formatRecipientChip?: (recipient: JobPacketRecipient) => string
  canUpdateShare?: (share: JobPacketShare) => boolean
  onUpdateShare?: (share: JobPacketShare) => void
  onRevokeShare?: (share: JobPacketShare) => Promise<void> | void
  dailyReports?: Array<{ id: string; work_date?: string | null; report_date?: string | null; created_at: string; status?: string | null; crew_name?: string | null; summary?: string | null; notes?: string | null }>
  onOpenDailyReport?: (reportId: string) => void
  onRefresh?: () => Promise<void> | void
  busyShareId?: string | null
}

// Centralized style tokens aligned with /admin/jobs & SearchableAssignModal (zero amber/yellow)
const styles = {
  wrapper: 'space-y-4',
  headerRow: 'flex flex-wrap items-center justify-between gap-3',
  title: 'text-base sm:text-lg font-extrabold text-[#0F172A] flex items-center gap-2',
  refreshBtn:
    'w-fit min-h-[42px] px-3.5 rounded-xl border border-[#FCA5A5] bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 transition',
  sharedBanner:
    'rounded-xl bg-indigo-50/75 border border-[#FCA5A5] px-3.5 py-2.5 text-xs font-semibold text-[#1E3A5F]',
  errorBox:
    'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 flex items-start gap-2',
  emptyBox:
    'rounded-2xl border border-dashed border-[#FCA5A5] bg-[#F8FAFC] p-8 text-center space-y-2',
  list: 'space-y-3',
  card:
    'bg-white border border-[#FCA5A5] rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4',
  info: 'flex items-start gap-3 min-w-0 flex-1',
  label: 'text-sm sm:text-base font-extrabold text-[#0F172A] break-words',
  meta: 'text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5',
  notes:
    'text-xs text-slate-700 mt-2 bg-[#F8FAFC] border border-slate-200 rounded-xl px-3 py-2',
  recipientRow: 'flex flex-wrap gap-1.5 mt-2',
  recipientChip:
    'inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-[#4F46E5]',
  updatedBadge:
    'inline-flex items-center rounded-full bg-indigo-100 border border-indigo-300 px-2 py-0.5 text-[11px] font-bold text-[#4F46E5]',
  revBadge:
    'inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700',
  newBadge:
    'inline-flex items-center rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800',
  actions: 'flex flex-wrap items-center gap-2 shrink-0',
  viewBtn:
    'w-fit flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#1560BD] hover:bg-[#10468C] active:bg-[#0C356B] border border-[#FCA5A5] disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition',
  printBtn:
    'w-fit flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl border border-[#FCA5A5] bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition',
  updateBtn:
    'w-fit min-h-[44px] px-3.5 rounded-xl border border-[#FCA5A5] bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-[#4F46E5] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition',
  revokeBtn:
    'w-fit min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#FCA5A5] bg-white hover:bg-red-50 disabled:opacity-50 text-red-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition',
}

function isRecentIso(iso: string, hours = 48): boolean {
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return false
  return Date.now() - ts < hours * 3600 * 1000
}

export default function JobSharedFolderTab({
  jobId,
  sharesOverride,
  isAdminView = false,
  recipientsByShare,
  formatRecipientChip,
  canUpdateShare,
  onUpdateShare,
  onRevokeShare,
  dailyReports = [],
  onOpenDailyReport,
  onRefresh,
  busyShareId = null,
}: JobSharedFolderTabProps) {
  const supabase = useMemo(() => createClient(), [])
  const isControlled = sharesOverride !== undefined

  const [internalShares, setInternalShares] = useState<JobPacketShare[]>([])
  const [loading, setLoading] = useState(!isControlled)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [viewerTarget, setViewerTarget] = useState<ViewerTarget | null>(null)

  const shares = isControlled ? sharesOverride : internalShares

  const loadShares = useCallback(
    async (silent = false) => {
      if (!jobId || isControlled) return
      if (silent) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      const { data, error: fetchErr } = await supabase
        .from('job_packet_shares')
        .select('*')
        .eq('job_id', jobId)
        .order('updated_at', { ascending: false })

      if (fetchErr) {
        setError(fetchErr.message)
      } else {
        setInternalShares((data || []) as JobPacketShare[])
      }

      setLoading(false)
      setRefreshing(false)
    },
    [jobId, isControlled, supabase]
  )

  useEffect(() => {
    if (!isControlled) {
      void loadShares(false)
    } else {
      setLoading(false)
    }
  }, [isControlled, loadShares])

  const handleRefresh = async () => {
    if (onRefresh) {
      setRefreshing(true)
      try {
        await onRefresh()
      } finally {
        setRefreshing(false)
      }
      return
    }
    await loadShares(true)
  }

  const signShareUrl = async (storagePath: string): Promise<string> => {
    const { data, error: signErr } = await supabase.storage
      .from(JOB_PACKETS_BUCKET)
      .createSignedUrl(storagePath, 3600)
    if (signErr || !data?.signedUrl) {
      throw new Error(signErr?.message || 'Unable to open this shared file.')
    }
    return data.signedUrl
  }

  const handleOpen = async (share: JobPacketShare) => {
    setBusyId(share.id)
    setError(null)
    try {
      const signedUrl = await signShareUrl(share.storage_path)
      setViewerTarget({
        title: share.label,
        subtitle: `Rev ${share.revision} • ${share.page_count} ${
          share.page_count === 1 ? 'page' : 'pages'
        }`,
        signedUrl,
        mimeType: share.mime_type,
        fileName: `${share.label.replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`,
        pageCount: share.page_count,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open file.')
    } finally {
      setBusyId(null)
    }
  }

  const handlePrint = async (share: JobPacketShare) => {
    setBusyId(share.id)
    setError(null)
    try {
      const signedUrl = await signShareUrl(share.storage_path)
      await printSignedFile(signedUrl, {
        mimeType: share.mime_type,
        fileName: share.label,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to print file.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerRow}>
        <h2 className={styles.title}>
          <FolderOpen className="w-5 h-5 text-[#1560BD] shrink-0" />
          <span>
            {isAdminView
              ? `Shared Job Folder (${shares.length})`
              : `Job Folder (${shares.length})`}
          </span>
        </h2>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          className={styles.refreshBtn}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {isAdminView && shares.length > 0 && (
        <div className={styles.sharedBanner}>
          Shared view — these exact released pages appear automatically in the assigned crew&apos;s and subcontractor&apos;s <strong>Job Folder</strong> tab.
        </div>
      )}

      {error && (
        <div className={styles.errorBox}>
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#FCA5A5] rounded-2xl p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#1560BD]" />
          Loading shared blueprints…
        </div>
      ) : shares.length === 0 ? (
        <div className={styles.emptyBox}>
          <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            No sheets released yet
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {isAdminView ? (
              <>
                Open the <strong>Master Folder</strong> tab and tap{' '}
                <strong>Release Pages</strong> on any blueprint PDF or file. Released
                items will appear here identically to how crews and subcontractors see them.
              </>
            ) : (
              'When Admin releases blueprint pages or material sheets to you or your crew for this job, they will appear here ready to view full screen or print.'
            )}
          </p>
        </div>
      ) : (
        <div className={styles.list}>
          {shares.map((share) => {
            const isImg = isImageFile(share.mime_type, share.label)
            const isBusy = busyId === share.id || busyShareId === share.id
            const showUpdated = share.revision > 1
            const showNew = !showUpdated && isRecentIso(share.created_at)
            const recs = isAdminView ? recipientsByShare?.[share.id] || [] : []
            const showUpdateBtn =
              isAdminView &&
              Boolean(onUpdateShare) &&
              (canUpdateShare ? canUpdateShare(share) : true)

            return (
              <article key={share.id} className={styles.card}>
                <div className={styles.info}>
                  {isImg ? (
                    <ImageIcon className="w-5 h-5 text-[#1560BD] shrink-0 mt-0.5" />
                  ) : (
                    <FileText className="w-5 h-5 text-[#1560BD] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={styles.label}>{share.label}</h3>
                      {showUpdated ? (
                        <span className={styles.updatedBadge}>
                          Updated • Rev {share.revision}
                        </span>
                      ) : showNew ? (
                        <span className={styles.newBadge}>New</span>
                      ) : isAdminView ? (
                        <span className={styles.revBadge}>Rev {share.revision}</span>
                      ) : null}
                    </div>
                    <div className={styles.meta}>
                      <span>
                        {share.page_count}{' '}
                        {share.page_count === 1 ? 'page' : 'pages'}
                      </span>
                      <span>•</span>
                      <span>{formatBytes(share.file_size)}</span>
                      <span>•</span>
                      <span>
                        {new Date(share.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                    {share.notes && <p className={styles.notes}>{share.notes}</p>}
                    {isAdminView && recs.length > 0 && (
                      <div className={styles.recipientRow}>
                        {recs.map((r) => (
                          <span key={r.id} className={styles.recipientChip}>
                            {formatRecipientChip ? formatRecipientChip(r) : r.recipient_type}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className={styles.actions}>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleOpen(share)}
                    className={styles.viewBtn}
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
                    onClick={() => void handlePrint(share)}
                    className={styles.printBtn}
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print</span>
                  </button>
                  {showUpdateBtn && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onUpdateShare?.(share)}
                      className={styles.updateBtn}
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Update</span>
                    </button>
                  )}
                  {isAdminView && onRevokeShare && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onRevokeShare(share)}
                      className={styles.revokeBtn}
                      title="Revoke access"
                      aria-label={`Revoke ${share.label}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      <BlueprintViewerModal
        target={viewerTarget}
        onClose={() => setViewerTarget(null)}
      />

      {!isAdminView && (
        <div className="mt-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/80">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#1560BD]" />
              <h3 className="text-sm font-bold text-slate-900">Submitted Daily Reports</h3>
            </div>
            <span className="inline-flex items-center justify-center rounded-full bg-slate-200 text-slate-700 px-2 py-0.5 text-[11px] font-bold">
              {dailyReports.length}
            </span>
          </div>
          {dailyReports.length === 0 ? (
            <p className="px-4 py-4 text-xs text-slate-500">
              No daily reports submitted for this job yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {dailyReports.map((r) => {
                const dateLabel = r.work_date || r.report_date || new Date(r.created_at).toLocaleDateString()
                return (
                  <li key={r.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        Daily Report — {dateLabel}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {r.status || "Submitted"}
                        {r.crew_name ? ` · ${r.crew_name}` : ""}
                      </p>
                    </div>
                    {onOpenDailyReport && (
                      <button
                        type="button"
                        onClick={() => onOpenDailyReport(r.id)}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export function JobFolderCountBadge({ jobId }: { jobId: string }) {
  const supabase = useMemo(() => createClient(), [])
  const [count, setCount] = useState<number>(0)

  useEffect(() => {
    let cancelled = false
    if (!jobId) return
    ;(async () => {
      const { count: c, error } = await supabase
        .from('job_packet_shares')
        .select('id', { count: 'exact', head: true })
        .eq('job_id', jobId)
      if (!cancelled && !error && typeof c === 'number') setCount(c)
    })()
    return () => {
      cancelled = true
    }
  }, [jobId, supabase])

  if (count <= 0) return null
  return (
    <span className="ml-1.5 inline-flex items-center justify-center rounded-full bg-indigo-100 border border-indigo-200 text-[#4F46E5] px-1.5 py-0.5 text-[10px] font-extrabold leading-none">
      {count}
    </span>
  )
}
