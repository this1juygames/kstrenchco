'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Layers,
  Loader2,
  Printer,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { ViewerTarget } from '@/types/job-packets'
import {
  isImageFile,
  isPdfFile,
  openPdfHandle,
  printSignedFile,
  printSinglePdfPage,
  renderPdfPageToDataUrl,
  type PdfDocumentHandle,
} from '@/lib/job-packets/pdf-utils'

interface BlueprintViewerModalProps {
  target: ViewerTarget | null
  onClose: () => void
}

const styles = {
  overlay:
    'fixed inset-0 z-50 bg-[#F2F6FA] text-[#1E3A5F] flex flex-col select-none',
  header:
    'shrink-0 border-t-4 border-t-[#fffb00] border-b border-[#D6E2EE] bg-white px-3 py-2.5 sm:px-4 flex flex-wrap items-center justify-between gap-2 shadow-[0_8px_30px_rgba(30,58,95,0.08)]',
  titleGroup: 'min-w-0 flex-1 flex items-center gap-2.5',
  titleIconWrap:
    'w-10 h-10 rounded-xl bg-[#1560BD] text-white flex items-center justify-center shadow-xs shrink-0',
  titleText: 'text-sm sm:text-base font-extrabold text-[#1E3A5F] truncate',
  subtitleText: 'text-[11px] sm:text-xs text-[#1E3A5F]/65 truncate',
  headerActions: 'flex items-center gap-1.5 shrink-0',
  iconBtn:
    'min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] hover:bg-[#E6EEF6] hover:border-[#1560BD] active:bg-[#D6E2EE] disabled:opacity-40 text-[#1560BD] flex items-center justify-center gap-1.5 text-xs font-bold transition',
  closeBtn:
    'min-h-[44px] min-w-[44px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] hover:bg-red-50 hover:border-red-300 hover:text-red-700 active:bg-red-100 text-[#1E3A5F] flex items-center justify-center transition',
  printBtn:
    'min-h-[44px] px-3.5 rounded-xl bg-[#1560BD] hover:bg-[#10468C] active:bg-[#0C356B] disabled:opacity-50 text-white flex items-center justify-center gap-1.5 text-xs font-extrabold shadow-xs transition',
  toolbar:
    'shrink-0 border-b border-[#D6E2EE] bg-white px-2.5 py-2 sm:px-4 flex flex-wrap items-center justify-between gap-2',
  toolGroup: 'flex items-center gap-1.5 flex-wrap',
  toolBtn:
    'min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] hover:bg-[#E6EEF6] hover:border-[#1560BD] active:bg-[#D6E2EE] disabled:opacity-40 text-[#1E3A5F] flex items-center justify-center gap-1 text-xs font-bold transition',
  toolReadout:
    'min-w-[54px] text-center text-xs font-extrabold text-[#1E3A5F] tabular-nums',
  body: 'flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden relative',
  thumbSidebar:
    'shrink-0 lg:w-52 bg-white border-b lg:border-b-0 lg:border-r border-[#D6E2EE] p-2.5 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto flex lg:flex-col gap-2.5 max-h-[160px] lg:max-h-none',
  thumbCardBase:
    'shrink-0 w-24 lg:w-full rounded-xl border-2 p-1.5 flex flex-col items-center gap-1 transition',
  thumbCardActive: 'border-[#1560BD] bg-[#F2F6FA] ring-1 ring-[#1560BD]/30',
  thumbCardIdle: 'border-[#D6E2EE] bg-white hover:border-[#1560BD]/60',
  thumbImg:
    'w-full h-auto max-h-24 lg:max-h-40 object-contain rounded bg-white border border-[#D6E2EE]',
  thumbPlaceholder:
    'w-full h-20 lg:h-28 rounded bg-[#F2F6FA] border border-[#D6E2EE] flex items-center justify-center text-[11px] text-[#1E3A5F]/60',
  thumbLabel: 'text-[11px] font-bold text-[#1E3A5F]',
  viewport:
    'flex-1 min-w-0 min-h-0 overflow-auto bg-[#E6EEF6] p-3 sm:p-6 flex items-start justify-center',
  canvasWrap:
    'shadow-lg ring-1 ring-[#D6E2EE] bg-white rounded-sm my-auto transition-opacity',
  statusBox:
    'm-auto max-w-md w-full rounded-2xl border border-[#fffb00] bg-white p-6 text-center flex flex-col items-center gap-3 shadow-[0_8px_30px_rgba(30,58,95,0.08)]',
  noticeBanner:
    'shrink-0 bg-[#fffb00]/25 border-b border-[#fffb00] px-4 py-2 text-xs font-bold text-[#1E3A5F] flex items-center justify-between gap-2',
  footerNav:
    'shrink-0 border-t border-[#D6E2EE] bg-white px-3 py-2.5 flex items-center justify-between gap-3 sm:justify-center',
  navBtn:
    'min-h-[46px] px-4 rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] hover:bg-[#E6EEF6] hover:border-[#1560BD] active:bg-[#D6E2EE] disabled:opacity-40 text-[#1560BD] flex items-center justify-center gap-1.5 text-sm font-bold transition flex-1 sm:flex-none sm:min-w-[132px]',
  pageBadge:
    'text-xs sm:text-sm font-extrabold text-[#1E3A5F] bg-[#fffb00]/35 border border-[#fffb00] rounded-lg px-3 py-1.5 tabular-nums whitespace-nowrap',
}

function isRenderCancelled(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { name?: string; message?: string }
  return (
    e.name === 'RenderingCancelledException' ||
    (typeof e.message === 'string' && /rendering cancelled/i.test(e.message))
  )
}

export default function BlueprintViewerModal({
  target,
  onClose,
}: BlueprintViewerModalProps) {
  const isPdf = target ? isPdfFile(target.mimeType, target.fileName) : false
  const isImg = target ? isImageFile(target.mimeType, target.fileName) : false

  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [loadingDoc, setLoadingDoc] = useState(false)
  const [renderingPage, setRenderingPage] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [showThumbs, setShowThumbs] = useState(false)
  const [thumbs, setThumbs] = useState<Record<number, string>>({})
  const [docReadyTick, setDocReadyTick] = useState(0)

  const handleRef = useRef<PdfDocumentHandle | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const renderSeqRef = useRef(0)
  const activeTaskRef = useRef<{ cancel: () => void } | null>(null)
  const renderChainRef = useRef<Promise<void>>(Promise.resolve())

  const cancelActiveRender = useCallback(() => {
    const task = activeTaskRef.current
    if (task) {
      try {
        task.cancel()
      } catch {
        // Ignore if task already settled
      }
      activeTaskRef.current = null
    }
  }, [])

  const clampPage = useCallback(
    (p: number) => Math.max(1, Math.min(totalPages, p)),
    [totalPages]
  )

  useEffect(() => {
    if (!target) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [target])

  useEffect(() => {
    if (!target) return
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape') {
        onClose()
      } else if (isPdf && e.key === 'ArrowRight') {
        setCurrentPage((p) => clampPage(p + 1))
      } else if (isPdf && e.key === 'ArrowLeft') {
        setCurrentPage((p) => clampPage(p - 1))
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))))
      } else if (e.key === '-') {
        setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [target, isPdf, clampPage, onClose])

  useEffect(() => {
    let cancelled = false

    const destroyCurrent = async () => {
      cancelActiveRender()
      await renderChainRef.current.catch(() => {})
      const existing = handleRef.current
      handleRef.current = null
      if (existing) await existing.destroy()
    }

    setError(null)
    setNotice(null)
    setRotation(0)
    setZoom(1)
    setThumbs({})
    setShowThumbs(false)
    setCurrentPage(target?.initialPage || 1)
    setTotalPages(target?.pageCount || 1)

    if (!target || !isPdf) {
      setLoadingDoc(false)
      void destroyCurrent()
      return
    }

    setLoadingDoc(true)
    ;(async () => {
      await destroyCurrent()
      try {
        const res = await fetch(target.signedUrl)
        if (!res.ok) {
          throw new Error(`Could not load blueprint (${res.status}).`)
        }
        const buf = await res.arrayBuffer()
        if (cancelled) return

        const handle = await openPdfHandle(buf)
        if (cancelled) {
          await handle.destroy()
          return
        }

        handleRef.current = handle
        setTotalPages(handle.doc.numPages)
        setCurrentPage((prev) =>
          Math.max(1, Math.min(handle.doc.numPages, prev))
        )
        setDocReadyTick((t) => t + 1)
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to open this PDF blueprint.'
          )
        }
      } finally {
        if (!cancelled) setLoadingDoc(false)
      }
    })()

    return () => {
      cancelled = true
      void destroyCurrent()
    }
  }, [target, isPdf, cancelActiveRender])

  // Single serialized fit-to-width + canvas render effect so renders never overlap
  useEffect(() => {
    const handle = handleRef.current
    const canvasEl = canvasRef.current
    const viewportEl = viewportRef.current
    if (!isPdf || loadingDoc || !handle || !canvasEl || !viewportEl) return

    const seq = renderSeqRef.current + 1
    renderSeqRef.current = seq
    let cancelled = false

    cancelActiveRender()
    setRenderingPage(true)
    setError(null)

    const prevChain = renderChainRef.current
    renderChainRef.current = prevChain
      .catch(() => {})
      .then(async () => {
        if (cancelled || renderSeqRef.current !== seq) return
        if (!canvasRef.current || !viewportRef.current || handleRef.current !== handle) {
          return
        }

        try {
          const page = await handle.doc.getPage(currentPage)
          if (cancelled || renderSeqRef.current !== seq) return

          const activeCanvas = canvasRef.current
          const activeViewport = viewportRef.current
          if (!activeCanvas || !activeViewport) return

          const baseRot = page.rotate || 0
          const finalRot = (((baseRot + rotation) % 360) + 360) % 360
          const unscaled = page.getViewport({ scale: 1, rotation: finalRot })
          const availW = Math.max(240, activeViewport.clientWidth - 40)
          const fitScale = Math.max(0.25, Math.min(2.2, availW / unscaled.width))
          const finalScale = Math.max(0.25, Math.min(4.5, fitScale * zoom))
          const viewport = page.getViewport({
            scale: finalScale,
            rotation: finalRot,
          })

          const dpr = Math.min(window.devicePixelRatio || 1, 2)
          activeCanvas.width = Math.ceil(viewport.width * dpr)
          activeCanvas.height = Math.ceil(viewport.height * dpr)
          activeCanvas.style.width = `${Math.ceil(viewport.width)}px`
          activeCanvas.style.height = `${Math.ceil(viewport.height)}px`

          const ctx = activeCanvas.getContext('2d')
          if (!ctx) throw new Error('Could not acquire 2D canvas context.')

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, viewport.width, viewport.height)

          if (cancelled || renderSeqRef.current !== seq) return

          const task = page.render({
            canvasContext: ctx,
            viewport,
            canvas: activeCanvas,
          } as Parameters<typeof page.render>[0])

          activeTaskRef.current = task
          try {
            await task.promise
          } catch (renderErr) {
            if (isRenderCancelled(renderErr) || cancelled) return
            throw renderErr
          } finally {
            if (activeTaskRef.current === task) {
              activeTaskRef.current = null
            }
          }
        } catch (err) {
          if (
            !cancelled &&
            renderSeqRef.current === seq &&
            !isRenderCancelled(err)
          ) {
            setError(
              err instanceof Error
                ? err.message
                : 'Could not render this PDF page.'
            )
          }
        } finally {
          if (!cancelled && renderSeqRef.current === seq) {
            setRenderingPage(false)
          }
        }
      })

    return () => {
      cancelled = true
      cancelActiveRender()
    }
  }, [isPdf, loadingDoc, currentPage, zoom, rotation, docReadyTick, cancelActiveRender])

  useEffect(() => {
    const handle = handleRef.current
    if (!isPdf || !showThumbs || !handle) return
    let cancelled = false

    ;(async () => {
      const doc = handle.doc
      for (let p = 1; p <= doc.numPages; p += 1) {
        if (cancelled) break
        if (thumbs[p]) continue
        try {
          const url = await renderPdfPageToDataUrl(doc, p, 160)
          if (cancelled) break
          setThumbs((prev) => (prev[p] ? prev : { ...prev, [p]: url }))
        } catch {
          // Skip failed thumbnail quietly
        }
      }
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPdf, showThumbs, docReadyTick])

  if (!target) return null

  const handlePrintAll = async () => {
    setPrinting(true)
    setNotice(null)
    try {
      await printSignedFile(target.signedUrl, {
        mimeType: target.mimeType,
        fileName: target.fileName,
        rotationDeg: rotation,
      })
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : 'Unable to launch print preview.'
      )
    } finally {
      setPrinting(false)
    }
  }

  const handlePrintCurrentPage = async () => {
    setPrinting(true)
    setNotice(null)
    try {
      await printSinglePdfPage(target.signedUrl, currentPage, target.fileName)
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Opened page in a new tab for printing.'
      )
    } finally {
      setPrinting(false)
    }
  }

  const handleDownload = async () => {
    setNotice(null)
    try {
      const res = await fetch(target.signedUrl)
      if (!res.ok) throw new Error(`Download failed (${res.status}).`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = target.fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch {
      window.open(target.signedUrl, '_blank', 'noopener,noreferrer')
    }
  }

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1)

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label={`Viewing ${target.title}`}
    >
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.titleIconWrap}>
            <FileText className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <h2 className={styles.titleText}>{target.title}</h2>
            <p className={styles.subtitleText}>
              {target.subtitle || target.fileName}
            </p>
          </div>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            onClick={handleDownload}
            className={styles.iconBtn}
            title="Download file"
            aria-label="Download file"
          >
            <Download className="w-4 h-4 text-[#1560BD]" />
            <span className="hidden sm:inline">Download</span>
          </button>

          {isPdf && totalPages > 1 ? (
            <button
              type="button"
              onClick={handlePrintCurrentPage}
              disabled={printing || loadingDoc}
              className={styles.iconBtn}
              title={`Print page ${currentPage}`}
            >
              {printing ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#1560BD]" />
              ) : (
                <Printer className="w-4 h-4 text-[#1560BD]" />
              )}
              <span className="hidden md:inline">Print Page</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={handlePrintAll}
            disabled={printing}
            className={styles.printBtn}
            title={isPdf && totalPages > 1 ? 'Print full packet' : 'Print file'}
          >
            {printing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Printer className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {isPdf && totalPages > 1 ? 'Print All' : 'Print'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className={styles.closeBtn}
            title="Close viewer (Esc)"
            aria-label="Close viewer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {(isPdf || isImg) && (
        <div className={styles.toolbar}>
          <div className={styles.toolGroup}>
            {isPdf && totalPages > 1 && (
              <button
                type="button"
                onClick={() => setShowThumbs((v) => !v)}
                className={styles.toolBtn}
              >
                <Layers className="w-4 h-4 text-[#1560BD]" />
                <span>{showThumbs ? 'Hide Pages' : 'Pages'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setRotation((r) => (r - 90) % 360)}
              className={styles.toolBtn}
              title="Rotate left 90°"
              aria-label="Rotate left 90 degrees"
            >
              <RotateCcw className="w-4 h-4 text-[#1560BD]" />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className={styles.toolBtn}
              title="Rotate right 90°"
              aria-label="Rotate right 90 degrees"
            >
              <RotateCw className="w-4 h-4 text-[#1560BD]" />
              <span className="hidden sm:inline">Rotate</span>
            </button>
          </div>

          <div className={styles.toolGroup}>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
              }
              className={styles.toolBtn}
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4 text-[#1560BD]" />
            </button>
            <span className={styles.toolReadout}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))))
              }
              className={styles.toolBtn}
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4 text-[#1560BD]" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className={styles.toolBtn}
            >
              Fit
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className={styles.noticeBanner}>
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline font-bold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className={styles.body}>
        {isPdf && showThumbs && totalPages > 1 && (
          <aside className={styles.thumbSidebar} aria-label="PDF pages">
            {pageNumbers.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setCurrentPage(p)}
                className={`${styles.thumbCardBase} ${
                  p === currentPage
                    ? styles.thumbCardActive
                    : styles.thumbCardIdle
                }`}
              >
                {thumbs[p] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumbs[p]}
                    alt={`Page ${p}`}
                    className={styles.thumbImg}
                  />
                ) : (
                  <div className={styles.thumbPlaceholder}>
                    <Loader2 className="w-4 h-4 animate-spin text-[#1560BD]" />
                  </div>
                )}
                <span className={styles.thumbLabel}>Page {p}</span>
              </button>
            ))}
          </aside>
        )}

        <div ref={viewportRef} className={styles.viewport}>
          {loadingDoc ? (
            <div className={styles.statusBox}>
              <Loader2 className="w-7 h-7 animate-spin text-[#1560BD]" />
              <p className="text-sm font-extrabold text-[#1E3A5F]">
                Loading blueprint…
              </p>
              <p className="text-xs text-[#1E3A5F]/65">
                Preparing full-screen sheet view
              </p>
            </div>
          ) : error ? (
            <div className={styles.statusBox}>
              <AlertCircle className="w-7 h-7 text-red-600" />
              <p className="text-sm font-extrabold text-[#1E3A5F]">
                Preview unavailable
              </p>
              <p className="text-xs text-[#1E3A5F]/75">{error}</p>
              <button
                type="button"
                onClick={handleDownload}
                className={styles.printBtn}
              >
                <Download className="w-4 h-4" />
                <span>Download File Instead</span>
              </button>
            </div>
          ) : isPdf ? (
            <div
              className={`${styles.canvasWrap} ${
                renderingPage ? 'opacity-70' : 'opacity-100'
              }`}
            >
              <canvas ref={canvasRef} className="block" />
            </div>
          ) : isImg ? (
            <div className="m-auto p-2 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={target.signedUrl}
                alt={target.title}
                className="max-w-none rounded shadow-lg ring-1 ring-[#D6E2EE] bg-white"
                style={{
                  width: `${Math.round(zoom * 100)}%`,
                  maxHeight: zoom === 1 ? '75vh' : 'none',
                  objectFit: 'contain',
                  transform: `rotate(${rotation}deg)`,
                }}
              />
            </div>
          ) : (
            <div className={styles.statusBox}>
              <FileText className="w-8 h-8 text-[#1560BD]" />
              <p className="text-sm font-extrabold text-[#1E3A5F]">
                {target.fileName}
              </p>
              <p className="text-xs text-[#1E3A5F]/75">
                This file format opens outside the blueprint viewer. Download it
                to view or print on your device.
              </p>
              <button
                type="button"
                onClick={handleDownload}
                className={styles.printBtn}
              >
                <Download className="w-4 h-4" />
                <span>Download File</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {isPdf && totalPages > 1 && (
        <div className={styles.footerNav}>
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => clampPage(p - 1))}
            className={styles.navBtn}
          >
            <ChevronLeft className="w-4 h-4 text-[#1560BD]" />
            <span>Prev</span>
          </button>
          <span className={styles.pageBadge}>
            Page {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => clampPage(p + 1))}
            className={styles.navBtn}
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4 text-[#1560BD]" />
          </button>
        </div>
      )}
    </div>
  )
}
