import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { QueuedLocalFile } from '@/types/job-packets'

const PDF_WORKER_SRC = '/pdf.worker.min.mjs'

interface WebkitEntry {
  isFile: boolean
  isDirectory: boolean
  name: string
}

interface WebkitFileEntry extends WebkitEntry {
  file: (
    success: (file: File) => void,
    error?: (err: DOMException) => void
  ) => void
}

interface WebkitDirReader {
  readEntries: (
    success: (entries: WebkitEntry[]) => void,
    error?: (err: DOMException) => void
  ) => void
}

interface WebkitDirEntry extends WebkitEntry {
  createReader: () => WebkitDirReader
}

export function normalizeFolderPath(rawPath: string | null | undefined): string {
  if (!rawPath) return ''
  return rawPath
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('/')
}

export function sanitizeStorageSegment(name: string): string {
  const trimmed = name.trim() || 'file'
  const cleaned = trimmed
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
  return cleaned || 'file'
}

export function buildMasterStoragePath(
  jobId: string,
  fileId: string,
  fileName: string
): string {
  return `master/${jobId}/${fileId}/${sanitizeStorageSegment(fileName)}`
}

export function buildSharedStoragePath(
  jobId: string,
  shareId: string,
  fileName: string
): string {
  return `shared/${jobId}/${shareId}/${sanitizeStorageSegment(fileName)}`
}

export function isPdfFile(
  mimeType?: string | null,
  fileName?: string | null
): boolean {
  const mt = (mimeType || '').toLowerCase()
  const fn = (fileName || '').toLowerCase()
  return mt === 'application/pdf' || fn.endsWith('.pdf')
}

export function isImageFile(
  mimeType?: string | null,
  fileName?: string | null
): boolean {
  const mt = (mimeType || '').toLowerCase()
  const fn = (fileName || '').toLowerCase()
  return (
    mt.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(fn)
  )
}

export function inferMimeType(file: File): string {
  if (file.type && file.type.trim()) return file.type
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.pdf')) return 'application/pdf'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.gif')) return 'image/gif'
  if (lower.endsWith('.csv')) return 'text/csv'
  if (lower.endsWith('.txt')) return 'text/plain'
  return 'application/octet-stream'
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  )
  const val = bytes / Math.pow(1024, idx)
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`
}

export function isHiddenSystemFile(fileName: string): boolean {
  const lower = fileName.toLowerCase()
  return lower === '.ds_store' || lower === 'thumbs.db' || lower.startsWith('._')
}

function makeQueueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function extractFilesFromFileList(
  fileList: FileList | File[],
  fallbackFolder = ''
): QueuedLocalFile[] {
  const list = Array.from(fileList)
  const out: QueuedLocalFile[] = []

  for (const file of list) {
    if (isHiddenSystemFile(file.name)) continue
    const rel =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || ''
    let folderPath = normalizeFolderPath(fallbackFolder)

    if (rel && rel.includes('/')) {
      const parts = rel.split('/')
      parts.pop()
      folderPath = normalizeFolderPath(
        fallbackFolder ? `${fallbackFolder}/${parts.join('/')}` : parts.join('/')
      )
    }

    out.push({
      id: makeQueueId(),
      file,
      folderPath,
      fileName: file.name,
      mimeType: inferMimeType(file),
      status: 'queued',
      progress: 0,
    })
  }

  return out
}

function readAllDirEntries(dirEntry: WebkitDirEntry): Promise<WebkitEntry[]> {
  return new Promise((resolve, reject) => {
    const reader = dirEntry.createReader()
    const collected: WebkitEntry[] = []

    const readBatch = () => {
      reader.readEntries(
        (entries) => {
          if (!entries.length) {
            resolve(collected)
            return
          }
          collected.push(...entries)
          readBatch()
        },
        (err) => reject(err)
      )
    }

    readBatch()
  })
}

function readFileEntry(fileEntry: WebkitFileEntry): Promise<File> {
  return new Promise((resolve, reject) => {
    fileEntry.file(resolve, reject)
  })
}

async function walkEntry(
  entry: WebkitEntry,
  parentPath: string,
  out: QueuedLocalFile[]
): Promise<void> {
  if (entry.isFile) {
    const file = await readFileEntry(entry as WebkitFileEntry)
    if (isHiddenSystemFile(file.name)) return
    out.push({
      id: makeQueueId(),
      file,
      folderPath: normalizeFolderPath(parentPath),
      fileName: file.name,
      mimeType: inferMimeType(file),
      status: 'queued',
      progress: 0,
    })
    return
  }

  if (entry.isDirectory) {
    const nextPath = normalizeFolderPath(
      parentPath ? `${parentPath}/${entry.name}` : entry.name
    )
    const children = await readAllDirEntries(entry as WebkitDirEntry)
    for (const child of children) {
      await walkEntry(child, nextPath, out)
    }
  }
}

export async function extractFilesFromDataTransfer(
  dataTransfer: DataTransfer,
  baseFolder = ''
): Promise<QueuedLocalFile[]> {
  const items = Array.from(dataTransfer.items || [])
  const out: QueuedLocalFile[] = []

  const entries = items
    .map((item) => {
      const fn = (
        item as DataTransferItem & {
          webkitGetAsEntry?: () => WebkitEntry | null
        }
      ).webkitGetAsEntry
      return typeof fn === 'function' ? fn.call(item) : null
    })
    .filter((e): e is WebkitEntry => Boolean(e))

  if (entries.length > 0) {
    for (const entry of entries) {
      await walkEntry(entry, baseFolder, out)
    }
    return out
  }

  return extractFilesFromFileList(dataTransfer.files, baseFolder)
}

export async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  const safeLimit = Math.max(1, Math.min(limit, items.length || 1))
  let cursor = 0

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const current = cursor
      cursor += 1
      await worker(items[current], current)
    }
  }

  const runners = Array.from({ length: safeLimit }, () => next())
  await Promise.all(runners)
}

async function getPdfJs() {
  if (typeof window === 'undefined') {
    throw new Error('PDF rendering is only available in the browser.')
  }
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC
  return pdfjs
}

export async function openPdfDocument(
  source: ArrayBuffer | Uint8Array | string
): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfJs()

  if (typeof source === 'string') {
    return pdfjs.getDocument({ url: source }).promise
  }

  // Clone bytes so pdf.js transferring buffers to its worker does not detach caller data
  const copy =
    source instanceof Uint8Array
      ? source.slice()
      : new Uint8Array(source).slice()

  return pdfjs.getDocument({ data: copy }).promise
}

export interface PdfDocumentHandle {
  doc: PDFDocumentProxy
  destroy: () => Promise<void>
}

export async function openPdfHandle(
  source: ArrayBuffer | Uint8Array | string
): Promise<PdfDocumentHandle> {
  const pdfjs = await getPdfJs()

  const loadingTask =
    typeof source === 'string'
      ? pdfjs.getDocument({ url: source })
      : pdfjs.getDocument({
          // Clone bytes so pdf.js transferring buffers to its worker does not detach caller data
          data:
            source instanceof Uint8Array
              ? source.slice()
              : new Uint8Array(source).slice(),
        })

  const doc = await loadingTask.promise
  return {
    doc,
    destroy: async () => {
      try {
        await loadingTask.destroy()
      } catch {
        // Ignore teardown errors if the task was already destroyed
      }
    },
  }
}

export async function getPdfPageCount(
  source: ArrayBuffer | Uint8Array | File
): Promise<number> {
  const buf = source instanceof File ? await source.arrayBuffer() : source
  const handle = await openPdfHandle(buf)
  try {
    return handle.doc.numPages
  } finally {
    await handle.destroy()
  }
}

export async function renderPdfPageToCanvas(
  doc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
  rotationDeg = 0
): Promise<{ width: number; height: number }> {
  const page = await doc.getPage(pageNumber)
  const baseRotation = page.rotate || 0
  const finalRotation = ((baseRotation + rotationDeg) % 360 + 360) % 360
  const viewport = page.getViewport({ scale, rotation: finalRotation })

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.ceil(viewport.width * dpr)
  canvas.height = Math.ceil(viewport.height * dpr)
  canvas.style.width = `${Math.ceil(viewport.width)}px`
  canvas.style.height = `${Math.ceil(viewport.height)}px`

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not acquire 2D canvas context.')

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, viewport.width, viewport.height)

  const renderTask = page.render({
    canvasContext: ctx,
    viewport,
    canvas,
  } as Parameters<typeof page.render>[0])

  await renderTask.promise

  return { width: viewport.width, height: viewport.height }
}

export async function renderPdfPageToDataUrl(
  doc: PDFDocumentProxy,
  pageNumber: number,
  maxWidth = 280
): Promise<string> {
  const page = await doc.getPage(pageNumber)
  const unscaled = page.getViewport({ scale: 1 })
  const scale = Math.max(0.15, Math.min(1.5, maxWidth / (unscaled.width || 612)))
  const viewport = page.getViewport({ scale })

  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not acquire 2D canvas context.')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const renderTask = page.render({
    canvasContext: ctx,
    viewport,
    canvas,
  } as Parameters<typeof page.render>[0])

  await renderTask.promise
  return canvas.toDataURL('image/jpeg', 0.78)
}

export async function extractPdfPages(
  sourceBytes: ArrayBuffer | Uint8Array,
  oneBasedPages: number[]
): Promise<{ bytes: Uint8Array; blob: Blob; pageCount: number; sortedPages: number[] }> {
  const { PDFDocument } = await import('pdf-lib')

  const srcBytes =
    sourceBytes instanceof Uint8Array
      ? sourceBytes.slice()
      : new Uint8Array(sourceBytes).slice()

  const srcDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true })
  const totalPages = srcDoc.getPageCount()

  const sortedPages = Array.from(
    new Set(
      oneBasedPages
        .map((n) => Math.floor(n))
        .filter((n) => n >= 1 && n <= totalPages)
    )
  ).sort((a, b) => a - b)

  if (sortedPages.length === 0) {
    throw new Error('Select at least one valid PDF page to share.')
  }

  const outDoc = await PDFDocument.create()
  const copiedPages = await outDoc.copyPages(
    srcDoc,
    sortedPages.map((p) => p - 1)
  )
  for (const page of copiedPages) {
    outDoc.addPage(page)
  }

  const bytes = await outDoc.save()
  const blob = new Blob([bytes.slice()], { type: 'application/pdf' })

  return {
    bytes,
    blob,
    pageCount: sortedPages.length,
    sortedPages,
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function triggerHiddenIframePrint(blobUrl: string, revokeAfterMs = 60000): boolean {
  try {
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.style.visibility = 'hidden'
    iframe.src = blobUrl

    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
      } catch {
        window.open(blobUrl, '_blank', 'noopener,noreferrer')
      }
      window.setTimeout(() => {
        iframe.remove()
        URL.revokeObjectURL(blobUrl)
      }, revokeAfterMs)
    }

    document.body.appendChild(iframe)
    return true
  } catch {
    return false
  }
}

export async function printSignedFile(
  signedUrl: string,
  options: {
    mimeType: string
    fileName: string
    rotationDeg?: number
  }
): Promise<void> {
  const res = await fetch(signedUrl)
  if (!res.ok) {
    throw new Error(`Could not fetch file for printing (${res.status}).`)
  }
  const blob = await res.blob()

  if (isImageFile(options.mimeType, options.fileName)) {
    const imgUrl = URL.createObjectURL(blob)
    const rot = (((options.rotationDeg || 0) % 360) + 360) % 360
    const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(options.fileName)}</title>
    <style>
      @page { size: auto; margin: 0.25in; }
      html, body { margin: 0; padding: 0; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background: #fff; }
      img { max-width: 100vw; max-height: 100vh; object-fit: contain; transform: rotate(${rot}deg); }
    </style>
  </head>
  <body>
    <img src="${imgUrl}" alt="${escapeHtml(options.fileName)}" onload="setTimeout(() => window.print(), 150)" />
  </body>
</html>`
    const htmlBlobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
    const started = triggerHiddenIframePrint(htmlBlobUrl, 60000)
    window.setTimeout(() => URL.revokeObjectURL(imgUrl), 60000)
    if (!started) {
      window.open(htmlBlobUrl, '_blank', 'noopener,noreferrer')
    }
    return
  }

  const typedBlob =
    blob.type === 'application/pdf' || isPdfFile(options.mimeType, options.fileName)
      ? new Blob([blob], { type: 'application/pdf' })
      : blob

  const blobUrl = URL.createObjectURL(typedBlob)
  const started = triggerHiddenIframePrint(blobUrl, 90000)
  if (!started) {
    window.open(blobUrl, '_blank', 'noopener,noreferrer')
  }
}

export async function printSinglePdfPage(
  sourceUrl: string,
  oneBasedPage: number,
  fileName: string
): Promise<void> {
  const res = await fetch(sourceUrl)
  if (!res.ok) {
    throw new Error(`Could not fetch PDF for printing (${res.status}).`)
  }
  const bytes = await res.arrayBuffer()
  const { blob } = await extractPdfPages(bytes, [oneBasedPage])
  const blobUrl = URL.createObjectURL(blob)
  const started = triggerHiddenIframePrint(blobUrl, 90000)
  if (!started) {
    window.open(blobUrl, '_blank', 'noopener,noreferrer')
    throw new Error(`Opened page ${oneBasedPage} of ${fileName} in a new tab to print.`)
  }
}