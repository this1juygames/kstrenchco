'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Building2,
  Check,
  FileText,
  HardHat,
  Loader2,
  Search,
  Share2,
  Users,
  X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  JOB_PACKETS_BUCKET,
  type JobPacketFile,
  type JobPacketShare,
} from '@/types/job-packets'
import {
  buildSharedStoragePath,
  extractPdfPages,
  formatBytes,
  isPdfFile,
  openPdfHandle,
  renderPdfPageToDataUrl,
  sanitizeStorageSegment,
  type PdfDocumentHandle,
} from '@/lib/job-packets/pdf-utils'

interface PageSharePickerModalProps {
  jobId: string
  sourceFile: JobPacketFile | null
  existingShares?: JobPacketShare[]
  onClose: () => void
  onShared: (share: JobPacketShare) => void
}

interface WorkerRow {
  id: string
  full_name: string
  role_title: string | null
  profile_id: string | null
  is_active: boolean
}

interface CrewRow {
  id: string
  name: string
  description: string | null
  is_active: boolean
}

interface CrewMemberRow {
  crew_id: string
  worker_id: string
}

interface OrgRow {
  id: string
  name: string
  company_type: string | null
  status: string | null
}

const styles = {
  backdrop:
    'fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4',
  modal:
    'bg-white w-full sm:max-w-5xl max-h-[94vh] sm:rounded-2xl rounded-t-2xl shadow-2xl flex flex-col overflow-hidden',
  header:
    'shrink-0 border-b border-slate-200 px-4 py-3.5 sm:px-6 flex items-center justify-between gap-3 bg-slate-50',
  title: 'text-base sm:text-lg font-extrabold text-slate-900 truncate',
  subtitle: 'text-xs text-slate-500 truncate',
  closeBtn:
    'min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 flex items-center justify-center shrink-0',
  body: 'flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6',
  section: 'space-y-3',
  sectionTitle:
    'text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-2',
  errorBanner:
    'rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-start gap-2',
  infoBox:
    'rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800',
  label: 'block text-xs font-bold text-slate-700 mb-1',
  input:
    'w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white',
  textarea:
    'w-full min-h-[72px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:bg-white',
  quickBar: 'flex flex-wrap items-center gap-2',
  chipBtn:
    'min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition',
  thumbGrid:
    'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3',
  pageCardBase:
    'relative rounded-xl border-2 p-2 flex flex-col items-center gap-1.5 text-left transition bg-white',
  pageCardSelected: 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600/30',
  pageCardIdle: 'border-slate-200 hover:border-slate-300',
  checkBadgeBase:
    'absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center border shadow-sm',
  checkBadgeOn: 'bg-blue-600 border-blue-600 text-white',
  checkBadgeOff: 'bg-white/95 border-slate-300 text-transparent',
  thumbImg:
    'w-full h-36 object-contain rounded bg-slate-50 border border-slate-100',
  thumbLoading:
    'w-full h-36 rounded bg-slate-100 flex items-center justify-center text-slate-400',
  pageLabel: 'text-xs font-bold text-slate-800',
  recipientCard:
    'rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5',
  rowBtnBase:
    'w-full min-h-[46px] px-3 py-2 rounded-xl border flex items-center justify-between gap-3 text-left transition',
  rowBtnActive: 'bg-blue-50 border-blue-600',
  rowBtnIdle: 'bg-white border-slate-200 hover:border-slate-300',
  rowBtnDisabled: 'bg-slate-100 border-slate-200 opacity-65 cursor-not-allowed',
  badgeLinked:
    'rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold shrink-0',
  badgeUnlinked:
    'rounded-full bg-slate-200 text-slate-600 px-2 py-0.5 text-[10px] font-bold shrink-0',
  footer:
    'shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5',
  primaryBtn:
    'min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition',
  secondaryBtn:
    'min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center justify-center transition',
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function parsePageRanges(raw: string, maxPage: number): number[] {
  const result = new Set<number>()
  for (const token of raw.split(',')) {
    const part = token.trim()
    if (!part) continue
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-')
      const a = Number(aStr.trim())
      const b = Number(bStr.trim())
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const lo = Math.max(1, Math.min(a, b))
        const hi = Math.min(maxPage, Math.max(a, b))
        for (let p = lo; p <= hi; p += 1) result.add(p)
      }
    } else {
      const p = Number(part)
      if (Number.isFinite(p) && p >= 1 && p <= maxPage) result.add(Math.floor(p))
    }
  }
  return Array.from(result).sort((a, b) => a - b)
}

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

export default function PageSharePickerModal({
  jobId,
  sourceFile,
  existingShares = [],
  onClose,
  onShared,
}: PageSharePickerModalProps) {
  const supabase = createClient()
  const isPdf = sourceFile
    ? isPdfFile(sourceFile.mime_type, sourceFile.file_name)
    : false

  const [loadingPdf, setLoadingPdf] = useState(false)
  const [totalPages, setTotalPages] = useState(0)
  const [thumbs, setThumbs] = useState<Record<number, string>>({})
  const [selectedPages, setSelectedPages] = useState<number[]>([])
  const [rangeText, setRangeText] = useState('')

  const [label, setLabel] = useState('')
  const [notes, setNotes] = useState('')
  const [targetExistingId, setTargetExistingId] = useState<string>('')

  const [workers, setWorkers] = useState<WorkerRow[]>([])
  const [crews, setCrews] = useState<CrewRow[]>([])
  const [crewMembers, setCrewMembers] = useState<CrewMemberRow[]>([])
  const [subs, setSubs] = useState<OrgRow[]>([])
  const [loadingRecipients, setLoadingRecipients] = useState(false)
  const [search, setSearch] = useState('')

  const [allAssigned, setAllAssigned] = useState(false)
  const [selectedCrewIds, setSelectedCrewIds] = useState<string[]>([])
  const [selectedWorkerIds, setSelectedWorkerIds] = useState<string[]>([])
  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([])

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sourceBytesRef = useRef<ArrayBuffer | null>(null)
  const handleRef = useRef<PdfDocumentHandle | null>(null)

  const fileExistingShares = useMemo(
    () =>
      sourceFile
        ? existingShares.filter((s) => s.source_file_id === sourceFile.id)
        : [],
    [existingShares, sourceFile]
  )

  useEffect(() => {
    if (!sourceFile) return
    let cancelled = false

    const destroyPdf = async () => {
      const existing = handleRef.current
      handleRef.current = null
      if (existing) await existing.destroy()
    }

    setError(null)
    setThumbs({})
    setSelectedPages([])
    setRangeText('')
    setTotalPages(0)
    setTargetExistingId('')
    setLabel(stripExtension(sourceFile.file_name))
    setNotes('')
    setAllAssigned(false)
    setSelectedCrewIds([])
    setSelectedWorkerIds([])
    setSelectedOrgIds([])
    setSearch('')
    sourceBytesRef.current = null

    setLoadingRecipients(true)
    ;(async () => {
      const [wRes, cRes, cmRes, oRes] = await Promise.all([
        supabase
          .from('in_house_workers')
          .select('id, full_name, role_title, profile_id, is_active')
          .eq('is_active', true)
          .order('full_name', { ascending: true }),
        supabase
          .from('in_house_crews')
          .select('id, name, description, is_active')
          .eq('is_active', true)
          .order('name', { ascending: true }),
        supabase.from('in_house_crew_members').select('crew_id, worker_id'),
        supabase
          .from('organizations')
          .select('id, name, company_type, status')
          .eq('company_type', 'Subcontractor')
          .order('name', { ascending: true }),
      ])

      if (!cancelled) {
        setWorkers((wRes.data || []) as WorkerRow[])
        setCrews((cRes.data || []) as CrewRow[])
        setCrewMembers((cmRes.data || []) as CrewMemberRow[])
        setSubs((oRes.data || []) as OrgRow[])
        setLoadingRecipients(false)
      }
    })()

    if (isPdf) {
      setLoadingPdf(true)
      ;(async () => {
        await destroyPdf()
        try {
          const { data: signed, error: signErr } = await supabase.storage
            .from(JOB_PACKETS_BUCKET)
            .createSignedUrl(sourceFile.storage_path, 600)
          if (signErr || !signed?.signedUrl) {
            throw new Error(signErr?.message || 'Could not access master PDF.')
          }
          const res = await fetch(signed.signedUrl)
          if (!res.ok) throw new Error(`Download error (${res.status}).`)
          const bytes = await res.arrayBuffer()
          if (cancelled) return

          sourceBytesRef.current = bytes
          const handle = await openPdfHandle(bytes)
          if (cancelled) {
            await handle.destroy()
            return
          }

          handleRef.current = handle
          const count = handle.doc.numPages
          setTotalPages(count)
          if (count === 1) setSelectedPages([1])
          setLoadingPdf(false)

          for (let p = 1; p <= count; p += 1) {
            if (cancelled) break
            try {
              const url = await renderPdfPageToDataUrl(handle.doc, p, 240)
              if (cancelled) break
              setThumbs((prev) => ({ ...prev, [p]: url }))
            } catch {
              // Leave individual thumbnail blank if a sheet fails to preview
            }
          }
        } catch (err) {
          if (!cancelled) {
            setError(
              err instanceof Error
                ? err.message
                : 'Unable to load pages from this PDF.'
            )
            setLoadingPdf(false)
          }
        }
      })()
    } else {
      setLoadingPdf(false)
      void destroyPdf()
    }

    return () => {
      cancelled = true
      void destroyPdf()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceFile?.id, isPdf])

  useEffect(() => {
    if (!targetExistingId) return
    const existing = fileExistingShares.find((s) => s.id === targetExistingId)
    if (!existing) return

    setLabel(existing.label)
    setNotes(existing.notes || '')
    if (existing.selected_pages && existing.selected_pages.length > 0) {
      setSelectedPages([...existing.selected_pages].sort((a, b) => a - b))
    }

    let cancelled = false
    ;(async () => {
      const { data } = await supabase
        .from('job_packet_recipients')
        .select('recipient_type, worker_id, crew_id, org_id')
        .eq('share_id', existing.id)
      if (cancelled || !data) return

      setAllAssigned(data.some((r) => r.recipient_type === 'all_assigned'))
      setSelectedCrewIds(
        data
          .filter((r) => r.recipient_type === 'crew' && r.crew_id)
          .map((r) => r.crew_id as string)
      )
      setSelectedWorkerIds(
        data
          .filter((r) => r.recipient_type === 'worker' && r.worker_id)
          .map((r) => r.worker_id as string)
      )
      setSelectedOrgIds(
        data
          .filter((r) => r.recipient_type === 'org' && r.org_id)
          .map((r) => r.org_id as string)
      )
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetExistingId])

  const crewLinkStats = useMemo(() => {
    const linkedIds = new Set(
      workers.filter((w) => Boolean(w.profile_id)).map((w) => w.id)
    )
    const map: Record<string, { total: number; linked: number }> = {}
    for (const cm of crewMembers) {
      if (!map[cm.crew_id]) map[cm.crew_id] = { total: 0, linked: 0 }
      map[cm.crew_id].total += 1
      if (linkedIds.has(cm.worker_id)) map[cm.crew_id].linked += 1
    }
    return map
  }, [workers, crewMembers])

  if (!sourceFile) return null

  const toggleId = (list: string[], id: string): string[] =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id]

  const togglePage = (p: number) => {
    setSelectedPages((prev) =>
      prev.includes(p)
        ? prev.filter((x) => x !== p)
        : [...prev, p].sort((a, b) => a - b)
    )
  }

  const applyRangeInput = () => {
    if (!totalPages) return
    const parsed = parsePageRanges(rangeText, totalPages)
    if (parsed.length > 0) setSelectedPages(parsed)
  }

  const q = search.trim().toLowerCase()
  const filteredCrews = crews.filter(
    (c) => !q || c.name.toLowerCase().includes(q)
  )
  const filteredWorkers = workers.filter(
    (w) =>
      !q ||
      w.full_name.toLowerCase().includes(q) ||
      (w.role_title || '').toLowerCase().includes(q)
  )
  const filteredSubs = subs.filter((s) => !q || s.name.toLowerCase().includes(q))

  const hasRecipient =
    allAssigned ||
    selectedCrewIds.length > 0 ||
    selectedWorkerIds.length > 0 ||
    selectedOrgIds.length > 0

  const handleRelease = async () => {
    setError(null)
    const cleanLabel = label.trim()
    if (!cleanLabel) {
      setError('Enter a short label for this shared packet (e.g., "Bore Print + Material Sheet").')
      return
    }
    if (isPdf && selectedPages.length === 0) {
      setError('Select at least one blueprint page to release.')
      return
    }
    if (!hasRecipient) {
      setError('Pick at least one recipient (Everyone Assigned, a Crew, In-House worker, or Subcontractor).')
      return
    }

    setSaving(true)
    const existing = targetExistingId
      ? fileExistingShares.find((s) => s.id === targetExistingId) || null
      : null
    const shareId = existing ? existing.id : makeUuid()
    const nextRev = existing ? existing.revision + 1 : 1

    let newStoragePath: string | null = null

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      let payloadBlob: Blob
      let outMime = sourceFile.mime_type
      let outFileName = sourceFile.file_name
      let outPageCount = 1
      let shareKind: 'selected_pages' | 'full_file' = 'full_file'
      let storedPages: number[] | null = null

      if (isPdf) {
        const srcBytes = sourceBytesRef.current
        if (!srcBytes) {
          throw new Error('Master PDF bytes are still loading. Try again.')
        }
        const sorted = [...selectedPages].sort((a, b) => a - b)
        const isFullPdf = sorted.length === totalPages
        const baseName = sanitizeStorageSegment(stripExtension(cleanLabel))

        if (isFullPdf) {
          payloadBlob = new Blob([srcBytes.slice()], { type: 'application/pdf' })
          outMime = 'application/pdf'
          outFileName = `v${nextRev}_${baseName}.pdf`
          outPageCount = totalPages
          shareKind = 'full_file'
          storedPages = sorted
        } else {
          const extracted = await extractPdfPages(srcBytes, sorted)
          payloadBlob = extracted.blob
          outMime = 'application/pdf'
          outFileName = `v${nextRev}_${baseName}_pages.pdf`
          outPageCount = extracted.pageCount
          shareKind = 'selected_pages'
          storedPages = extracted.sortedPages
        }
      } else {
        const { data: signed, error: signErr } = await supabase.storage
          .from(JOB_PACKETS_BUCKET)
          .createSignedUrl(sourceFile.storage_path, 300)
        if (signErr || !signed?.signedUrl) {
          throw new Error(signErr?.message || 'Could not read master file.')
        }
        const res = await fetch(signed.signedUrl)
        if (!res.ok) throw new Error(`File read failed (${res.status}).`)
        payloadBlob = await res.blob()
        outFileName = `v${nextRev}_${sanitizeStorageSegment(sourceFile.file_name)}`
        outPageCount = 1
        shareKind = 'full_file'
      }

      newStoragePath = buildSharedStoragePath(jobId, shareId, outFileName)

      const { error: uploadErr } = await supabase.storage
        .from(JOB_PACKETS_BUCKET)
        .upload(newStoragePath, payloadBlob, {
          contentType: outMime,
          upsert: false,
        })
      if (uploadErr) throw new Error(uploadErr.message)

      let savedShare: JobPacketShare

      if (existing) {
        const { data: updated, error: updErr } = await supabase
          .from('job_packet_shares')
          .update({
            label: cleanLabel,
            notes: notes.trim() || null,
            share_kind: shareKind,
            selected_pages: storedPages,
            storage_path: newStoragePath,
            mime_type: outMime,
            file_size: payloadBlob.size,
            page_count: outPageCount,
            revision: nextRev,
            shared_by: user?.id ?? null,
          })
          .eq('id', existing.id)
          .select('*')
          .single()
        if (updErr || !updated) {
          throw new Error(updErr?.message || 'Could not update shared packet.')
        }
        savedShare = updated as JobPacketShare

        await supabase
          .from('job_packet_recipients')
          .delete()
          .eq('share_id', existing.id)
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from('job_packet_shares')
          .insert({
            id: shareId,
            job_id: jobId,
            source_file_id: sourceFile.id,
            label: cleanLabel,
            notes: notes.trim() || null,
            share_kind: shareKind,
            selected_pages: storedPages,
            storage_path: newStoragePath,
            mime_type: outMime,
            file_size: payloadBlob.size,
            page_count: outPageCount,
            revision: 1,
            shared_by: user?.id ?? null,
          })
          .select('*')
          .single()
        if (insErr || !inserted) {
          throw new Error(insErr?.message || 'Could not save shared packet.')
        }
        savedShare = inserted as JobPacketShare
      }

      const recipientRows: Array<Record<string, unknown>> = []
      if (allAssigned) {
        recipientRows.push({
          share_id: shareId,
          job_id: jobId,
          recipient_type: 'all_assigned',
        })
      } else {
        for (const crewId of selectedCrewIds) {
          recipientRows.push({
            share_id: shareId,
            job_id: jobId,
            recipient_type: 'crew',
            crew_id: crewId,
          })
        }
        for (const workerId of selectedWorkerIds) {
          const w = workers.find((x) => x.id === workerId)
          if (!w?.profile_id) continue
          recipientRows.push({
            share_id: shareId,
            job_id: jobId,
            recipient_type: 'worker',
            worker_id: w.id,
            profile_id: w.profile_id,
          })
        }
        for (const orgId of selectedOrgIds) {
          recipientRows.push({
            share_id: shareId,
            job_id: jobId,
            recipient_type: 'org',
            org_id: orgId,
          })
        }
      }

      const { error: recErr } = await supabase
        .from('job_packet_recipients')
        .insert(recipientRows)

      if (recErr) {
        if (!existing) {
          await supabase.from('job_packet_shares').delete().eq('id', shareId)
        }
        throw new Error(recErr.message)
      }

      if (existing && existing.storage_path !== newStoragePath) {
        await supabase.storage
          .from(JOB_PACKETS_BUCKET)
          .remove([existing.storage_path])
      }

      onShared(savedShare)
      onClose()
    } catch (err) {
      if (newStoragePath) {
        await supabase.storage.from(JOB_PACKETS_BUCKET).remove([newStoragePath])
      }
      setError(err instanceof Error ? err.message : 'Failed to release packet.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={`Release pages from ${sourceFile.file_name}`}
    >
      <div className={styles.modal}>
        <div className={styles.header}>
          <div className="min-w-0">
            <h2 className={styles.title}>Release Pages to Crew / Sub</h2>
            <p className={styles.subtitle}>
              {sourceFile.file_name} • {formatBytes(sourceFile.file_size)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={styles.closeBtn}
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={styles.body}>
          {error && (
            <div className={styles.errorBanner}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {fileExistingShares.length > 0 && (
            <div className={styles.section}>
              <label htmlFor="share-mode-select" className={styles.label}>
                Release Action
              </label>
              <select
                id="share-mode-select"
                value={targetExistingId}
                onChange={(e) => setTargetExistingId(e.target.value)}
                className={styles.input}
              >
                <option value="">Release as a new packet</option>
                {fileExistingShares.map((s) => (
                  <option key={s.id} value={s.id}>
                    Update &ldquo;{s.label}&rdquo; (bump to Rev {s.revision + 1})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="share-label" className={styles.label}>
                Packet Label (what crew/sub sees)
              </label>
              <input
                id="share-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Underground Bore Print + Material Sheet"
                className={styles.input}
              />
            </div>
            <div>
              <label htmlFor="share-notes" className={styles.label}>
                Notes (optional)
              </label>
              <input
                id="share-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Revised depth callout on page 2"
                className={styles.input}
              />
            </div>
          </div>

          <section className={styles.section}>
            <div className={styles.sectionTitle}>
              <FileText className="w-4 h-4 text-blue-600" />
              <span>
                {isPdf
                  ? `1. Select Blueprint Pages (${selectedPages.length} of ${totalPages || '…'} selected)`
                  : '1. Full File Release'}
              </span>
            </div>

            {!isPdf ? (
              <div className={styles.infoBox}>
                This file is not a PDF, so the full file will be released to the
                selected recipients.
              </div>
            ) : loadingPdf ? (
              <div className="py-10 flex flex-col items-center gap-2 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <span className="text-xs font-semibold">
                  Loading PDF pages for selection…
                </span>
              </div>
            ) : (
              <>
                <div className={styles.quickBar}>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPages(
                        Array.from({ length: totalPages }, (_, i) => i + 1)
                      )
                    }
                    className={styles.chipBtn}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPages([])}
                    className={styles.chipBtn}
                  >
                    Clear
                  </button>
                  <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                    <input
                      type="text"
                      value={rangeText}
                      onChange={(e) => setRangeText(e.target.value)}
                      placeholder="Quick range: 1, 3-5"
                      className="min-h-[40px] flex-1 px-3 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={applyRangeInput}
                      className={styles.chipBtn}
                    >
                      Apply
                    </button>
                  </div>
                </div>

                <div className={styles.thumbGrid}>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                    (p) => {
                      const checked = selectedPages.includes(p)
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => togglePage(p)}
                          className={`${styles.pageCardBase} ${
                            checked
                              ? styles.pageCardSelected
                              : styles.pageCardIdle
                          }`}
                        >
                          <span
                            className={`${styles.checkBadgeBase} ${
                              checked
                                ? styles.checkBadgeOn
                                : styles.checkBadgeOff
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          {thumbs[p] ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumbs[p]}
                              alt={`Page ${p}`}
                              className={styles.thumbImg}
                            />
                          ) : (
                            <div className={styles.thumbLoading}>
                              <Loader2 className="w-4 h-4 animate-spin" />
                            </div>
                          )}
                          <span className={styles.pageLabel}>Page {p}</span>
                        </button>
                      )
                    }
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Only checked pages are extracted into the shared PDF. Unchecked
                  pages remain Admin Only and are excluded from the downloaded file.
                </p>
              </>
            )}
          </section>

          <section className={styles.section}>
            <div className={styles.sectionTitle}>
              <Users className="w-4 h-4 text-blue-600" />
              <span>2. Choose Who Gets This Packet</span>
            </div>

            <button
              type="button"
              onClick={() => setAllAssigned((v) => !v)}
              className={`${styles.rowBtnBase} ${
                allAssigned ? styles.rowBtnActive : styles.rowBtnIdle
              }`}
            >
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Everyone Assigned to This Job
                </p>
                <p className="text-xs text-slate-500">
                  Includes the assigned subcontractor company, linked crew
                  assignments, and anyone on this job&apos;s crew dailies.
                </p>
              </div>
              <span
                className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                  allAssigned
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-slate-300 text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </span>
            </button>

            {!allAssigned && (
              <>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter crews, workers, or subcontractors…"
                    className={`${styles.input} pl-9`}
                  />
                </div>

                {loadingRecipients ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading roster, crews, and subcontractors…
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className={styles.recipientCard}>
                      <p className={styles.sectionTitle}>
                        <Users className="w-3.5 h-3.5" />
                        Standing Crews ({selectedCrewIds.length})
                      </p>
                      <div className="space-y-1.5 max-h-60 overflow-y-auto">
                        {filteredCrews.length === 0 ? (
                          <p className="text-xs text-slate-500 py-2">
                            No crews found.
                          </p>
                        ) : (
                          filteredCrews.map((c) => {
                            const checked = selectedCrewIds.includes(c.id)
                            const stats = crewLinkStats[c.id] || {
                              total: 0,
                              linked: 0,
                            }
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() =>
                                  setSelectedCrewIds((prev) =>
                                    toggleId(prev, c.id)
                                  )
                                }
                                className={`${styles.rowBtnBase} ${
                                  checked
                                    ? styles.rowBtnActive
                                    : styles.rowBtnIdle
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {c.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {stats.linked}/{stats.total} linked accounts
                                  </p>
                                </div>
                                {checked && (
                                  <Check className="w-4 h-4 text-blue-600 shrink-0" />
                                )}
                              </button>
                            )
                          })
                        )}
                      </div>
                    </div>

                    <div className={styles.recipientCard}>
                      <p className={styles.sectionTitle}>
                        <HardHat className="w-3.5 h-3.5" />
                        In-House Roster ({selectedWorkerIds.length})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Once a worker creates an account and is linked in{' '}
                        <span className="font-semibold">/admin/in-house</span>,
                        they unlock below.
                      </p>
                      <div className="space-y-1.5 max-h-60 overflow-y-auto">
                        {filteredWorkers.length === 0 ? (
                          <p className="text-xs text-slate-500 py-2">
                            No workers found.
                          </p>
                        ) : (
                          filteredWorkers.map((w) => {
                            const linked = Boolean(w.profile_id)
                            const checked = selectedWorkerIds.includes(w.id)
                            return (
                              <button
                                key={w.id}
                                type="button"
                                disabled={!linked}
                                onClick={() =>
                                  setSelectedWorkerIds((prev) =>
                                    toggleId(prev, w.id)
                                  )
                                }
                                className={`${styles.rowBtnBase} ${
                                  !linked
                                    ? styles.rowBtnDisabled
                                    : checked
                                    ? styles.rowBtnActive
                                    : styles.rowBtnIdle
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {w.full_name}
                                  </p>
                                  {w.role_title && (
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {w.role_title}
                                    </p>
                                  )}
                                </div>
                                {linked ? (
                                  checked ? (
                                    <Check className="w-4 h-4 text-blue-600 shrink-0" />
                                  ) : (
                                    <span className={styles.badgeLinked}>
                                      Linked
                                    </span>
                                  )
                                ) : (
                                  <span className={styles.badgeUnlinked}>
                                    No account yet
                                  </span>
                                )}
                              </button>
                            )
                          })
                        )}
                      </div>
                    </div>

                    <div className={styles.recipientCard}>
                      <p className={styles.sectionTitle}>
                        <Building2 className="w-3.5 h-3.5" />
                        Subcontractors ({selectedOrgIds.length})
                      </p>
                      <div className="space-y-1.5 max-h-60 overflow-y-auto">
                        {filteredSubs.length === 0 ? (
                          <p className="text-xs text-slate-500 py-2">
                            No subcontractors found.
                          </p>
                        ) : (
                          filteredSubs.map((s) => {
                            const checked = selectedOrgIds.includes(s.id)
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() =>
                                  setSelectedOrgIds((prev) =>
                                    toggleId(prev, s.id)
                                  )
                                }
                                className={`${styles.rowBtnBase} ${
                                  checked
                                    ? styles.rowBtnActive
                                    : styles.rowBtnIdle
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {s.name}
                                  </p>
                                  {s.status && (
                                    <p className="text-[11px] text-slate-500">
                                      {s.status}
                                    </p>
                                  )}
                                </div>
                                {checked && (
                                  <Check className="w-4 h-4 text-blue-600 shrink-0" />
                                )}
                              </button>
                            )
                          })
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <div className={styles.footer}>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={styles.secondaryBtn}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRelease}
            disabled={saving || loadingPdf}
            className={styles.primaryBtn}
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
            <span>
              {targetExistingId
                ? 'Publish Updated Revision'
                : 'Release Packet'}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
