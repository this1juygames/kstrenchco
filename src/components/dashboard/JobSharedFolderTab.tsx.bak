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
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import BlueprintViewerModal from '@/components/job-packets/BlueprintViewerModal'
import {
  JOB_PACKETS_BUCKET,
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
}

const styles = {
  wrapper: 'space-y-4',
  headerRow: 'flex items-center justify-between gap-3',
  title: 'text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2',
  refreshBtn:
    'min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition',
  errorBox:
    'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 flex items-start gap-2',
  emptyBox:
    'rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2',
  list: 'space-y-3',
  card:
    'bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4',
  info: 'flex items-start gap-3 min-w-0 flex-1',
  label: 'text-sm sm:text-base font-extrabold text-slate-900 break-words',
  meta: 'text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5',
  notes: 'text-xs text-slate-700 mt-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5',
  updatedBadge:
    'inline-flex items-center rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[11px] font-bold text-amber-900',
  newBadge:
    'inline-flex items-center rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800',
  actions: 'flex items-stretch sm:items-center gap-2 shrink-0',
  viewBtn:
    'flex-1 sm:flex-none min-h-[46px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition',
  printBtn:
    'flex-1 sm:flex-none min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition',
}

function isRecentIso(iso: string, hours = 48): boolean {
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return false
  return Date.now() - ts < hours * 3600 * 1000
}

export default function JobSharedFolderTab({ jobId }: JobSharedFolderTabProps) {
  const supabase = useMemo(() => createClient(), [])
  const [shares, setShares] = useState<JobPacketShare[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [viewerTarget, setViewerTarget] = useState<ViewerTarget | null>(null)

  const loadShares = useCallback(
    async (silent = false) => {
      if (!jobId) return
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
        setShares((data || []) as JobPacketShare[])
      }

      setLoading(false)
      setRefreshing(false)
    },
    [jobId, supabase]
  )

  useEffect(() => {
    void loadShares(false)
  }, [loadShares])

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
          <FolderOpen className="w-5 h-5 text-blue-600" />
          <span>Job Folder ({shares.length})</span>
        </h2>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadShares(true)}
          className={styles.refreshBtn}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className={styles.errorBox}>
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          Loading shared blueprints…
        </div>
      ) : shares.length === 0 ? (
        <div className={styles.emptyBox}>
          <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            No sheets released yet
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            When Admin releases blueprint pages or material sheets to you or
            your crew for this job, they will appear here ready to view full
            screen or print.
          </p>
        </div>
      ) : (
        <div className={styles.list}>
          {shares.map((share) => {
            const isImg = isImageFile(share.mime_type, share.label)
            const isBusy = busyId === share.id
            const showUpdated = share.revision > 1
            const showNew = !showUpdated && isRecentIso(share.created_at)

            return (
              <article key={share.id} className={styles.card}>
                <div className={styles.info}>
                  {isImg ? (
                    <ImageIcon className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  ) : (
                    <FileText className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className={styles.label}>{share.label}</h3>
                      {showUpdated && (
                        <span className={styles.updatedBadge}>
                          Updated • Rev {share.revision}
                        </span>
                      )}
                      {showNew && <span className={styles.newBadge}>New</span>}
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
    </div>
  )
}
