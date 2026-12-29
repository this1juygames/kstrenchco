'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  FolderUp,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  JOB_PACKETS_BUCKET,
  type JobPacketFile,
  type QueuedLocalFile,
} from '@/types/job-packets'
import {
  buildMasterStoragePath,
  extractFilesFromDataTransfer,
  extractFilesFromFileList,
  formatBytes,
  getPdfPageCount,
  isPdfFile,
  normalizeFolderPath,
  runWithConcurrency,
} from '@/lib/job-packets/pdf-utils'

interface JobFolderUploadQueueProps {
  jobId: string
  defaultFolder?: string
  onUploaded: (files: JobPacketFile[]) => void
}

const styles = {
  wrapper:
    'bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm',
  dropzoneBase:
    'border-2 border-dashed rounded-xl p-5 sm:p-6 text-center transition flex flex-col items-center gap-3',
  dropzoneIdle: 'border-slate-300 bg-slate-50',
  dropzoneActive: 'border-blue-600 bg-blue-50',
  heading: 'text-sm sm:text-base font-extrabold text-slate-900',
  subtext: 'text-xs text-slate-600 max-w-md',
  btnRow: 'flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto',
  primaryBtn:
    'min-h-[46px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition',
  secondaryBtn:
    'min-h-[46px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2 transition',
  folderInputWrap: 'w-full max-w-md text-left space-y-1',
  label: 'block text-[11px] font-bold uppercase tracking-wide text-slate-500',
  input:
    'w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600',
  privacyPill:
    'inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-[11px] font-bold text-[#4F46E5]',
  queueHeader: 'flex flex-wrap items-center justify-between gap-2 pt-1',
  queueList: 'space-y-2 max-h-72 overflow-y-auto pr-1',
  queueItem:
    'rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center gap-3',
  queueMeta: 'min-w-0 flex-1 space-y-1',
  queueName: 'text-xs sm:text-sm font-bold text-slate-900 truncate',
  queueSub: 'text-[11px] text-slate-500 truncate',
  progressTrack: 'w-full h-1.5 bg-slate-200 rounded-full overflow-hidden',
  progressBar: 'h-full bg-blue-600 transition-all',
  removeBtn:
    'min-h-[40px] min-w-[40px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0',
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export default function JobFolderUploadQueue({
  jobId,
  defaultFolder = '',
  onUploaded,
}: JobFolderUploadQueueProps) {
  const supabase = createClient()
  const folderInputRef = useRef<HTMLInputElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [targetFolder, setTargetFolder] = useState(
    normalizeFolderPath(defaultFolder)
  )
  const [dragging, setDragging] = useState(false)
  const [queue, setQueue] = useState<QueuedLocalFile[]>([])
  const [statusLabels, setStatusLabels] = useState<Record<string, string>>({})
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    setTargetFolder(normalizeFolderPath(defaultFolder))
  }, [defaultFolder])

  useEffect(() => {
    const el = folderInputRef.current
    if (!el) return
    el.setAttribute('webkitdirectory', '')
    el.setAttribute('directory', '')
  }, [])

  const updateItem = (
    id: string,
    patch: Partial<QueuedLocalFile>,
    statusText?: string
  ) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    )
    if (statusText !== undefined) {
      setStatusLabels((prev) => ({ ...prev, [id]: statusText }))
    }
  }

  const enqueueAndUpload = async (incoming: QueuedLocalFile[]) => {
    if (incoming.length === 0) return
    setQueue((prev) => [...incoming, ...prev])
    setUploading(true)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    const uploadedRows: JobPacketFile[] = []

    await runWithConcurrency(incoming, 3, async (item) => {
      updateItem(item.id, { status: 'uploading', progress: 15, error: undefined }, 'Preparing…')

      const fileId = makeUuid()
      const storagePath = buildMasterStoragePath(jobId, fileId, item.fileName)
      let pageCount: number | null = null

      if (isPdfFile(item.mimeType, item.fileName)) {
        updateItem(item.id, { progress: 25 }, 'Counting pages…')
        try {
          pageCount = await getPdfPageCount(item.file)
        } catch {
          pageCount = null
        }
      }

      updateItem(item.id, { progress: 55 }, 'Uploading to job folder…')
      const { error: uploadError } = await supabase.storage
        .from(JOB_PACKETS_BUCKET)
        .upload(storagePath, item.file, {
          contentType: item.mimeType,
          upsert: false,
        })

      if (uploadError) {
        updateItem(
          item.id,
          { status: 'error', progress: 0, error: uploadError.message },
          'Failed'
        )
        return
      }

      updateItem(item.id, { progress: 85 }, 'Saving folder entry…')
      const { data: row, error: dbError } = await supabase
        .from('job_packet_files')
        .insert({
          id: fileId,
          job_id: jobId,
          folder_path: item.folderPath,
          file_name: item.fileName,
          storage_path: storagePath,
          mime_type: item.mimeType,
          file_size: item.file.size,
          page_count: pageCount,
          revision: 1,
          uploaded_by: user?.id ?? null,
        })
        .select('*')
        .single()

      if (dbError || !row) {
        await supabase.storage.from(JOB_PACKETS_BUCKET).remove([storagePath])
        updateItem(
          item.id,
          {
            status: 'error',
            progress: 0,
            error: dbError?.message || 'Could not save file record.',
          },
          'Failed'
        )
        return
      }

      uploadedRows.push(row as JobPacketFile)
      updateItem(item.id, { status: 'done', progress: 100 }, 'Uploaded')
    })

    setUploading(false)
    if (uploadedRows.length > 0) {
      onUploaded(uploadedRows)
    }
  }

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    const items = extractFilesFromFileList(files, targetFolder)
    e.target.value = ''
    await enqueueAndUpload(items)
  }

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    if (uploading) return
    const items = await extractFilesFromDataTransfer(e.dataTransfer, targetFolder)
    await enqueueAndUpload(items)
  }

  const handleRetryFailed = async () => {
    const failed = queue.filter((q) => q.status === 'error')
    if (failed.length === 0) return
    setQueue((prev) => prev.filter((q) => q.status !== 'error'))
    await enqueueAndUpload(
      failed.map((item) => ({
        ...item,
        status: 'queued',
        progress: 0,
        error: undefined,
      }))
    )
  }

  const doneCount = queue.filter((q) => q.status === 'done').length
  const errorCount = queue.filter((q) => q.status === 'error').length

  return (
    <div className={styles.wrapper}>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!dragging) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`${styles.dropzoneBase} ${
          dragging ? styles.dropzoneActive : styles.dropzoneIdle
        }`}
      >
        <UploadCloud className="w-8 h-8 text-blue-600" />
        <div className="space-y-1">
          <h3 className={styles.heading}>Upload Job Folder or Blueprint PDFs</h3>
          <p className={styles.subtext}>
            Drop a full Comporium/utility folder here (subfolders stay intact)
            or select individual files from your phone or computer.
          </p>
        </div>

        <span className={styles.privacyPill}>
          Admin Only until you release pages or files
        </span>

        <div className={styles.folderInputWrap}>
          <label htmlFor={`target-folder-${jobId}`} className={styles.label}>
            Optional Subfolder Prefix
          </label>
          <input
            id={`target-folder-${jobId}`}
            type="text"
            value={targetFolder}
            onChange={(e) => setTargetFolder(e.target.value)}
            placeholder="e.g. Comporium / Blueprints / 811"
            className={styles.input}
          />
        </div>

        <div className={styles.btnRow}>
          <button
            type="button"
            disabled={uploading}
            onClick={() => folderInputRef.current?.click()}
            className={styles.primaryBtn}
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderUp className="w-4 h-4" />
            )}
            <span>Upload Folder</span>
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className={styles.secondaryBtn}
          >
            <UploadCloud className="w-4 h-4" />
            <span>Select Files</span>
          </button>
        </div>

        <input
          ref={folderInputRef}
          type="file"
          multiple
          onChange={handleFileInput}
          className="hidden"
        />
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileInput}
          className="hidden"
        />
      </div>

      {queue.length > 0 && (
        <div className="space-y-2.5">
          <div className={styles.queueHeader}>
            <p className="text-xs font-bold text-slate-700">
              Upload Queue: {doneCount}/{queue.length} done
              {errorCount > 0 ? ` • ${errorCount} failed` : ''}
            </p>
            <div className="flex items-center gap-2">
              {errorCount > 0 && !uploading && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Failed
                </button>
              )}
              {!uploading && (
                <button
                  type="button"
                  onClick={() => setQueue([])}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Clear List
                </button>
              )}
            </div>
          </div>

          <div className={styles.queueList}>
            {queue.map((item) => (
              <div key={item.id} className={styles.queueItem}>
                {item.status === 'done' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : item.status === 'error' ? (
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                ) : (
                  <Loader2 className="w-5 h-5 text-blue-600 animate-spin shrink-0" />
                )}

                <div className={styles.queueMeta}>
                  <p className={styles.queueName}>{item.fileName}</p>
                  <p className={styles.queueSub}>
                    {item.folderPath ? `${item.folderPath}/ • ` : ''}
                    {formatBytes(item.file.size)} •{' '}
                    {item.error
                      ? item.error
                      : statusLabels[item.id] || 'Queued'}
                  </p>
                  {item.status === 'uploading' && (
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressBar}
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </div>

                {!uploading && item.status !== 'uploading' && (
                  <button
                    type="button"
                    onClick={() =>
                      setQueue((prev) => prev.filter((q) => q.id !== item.id))
                    }
                    className={styles.removeBtn}
                    aria-label={`Remove ${item.fileName} from queue`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
