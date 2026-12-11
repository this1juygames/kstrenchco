'use client'

import { useState } from 'react'
import { X, ZoomIn, ZoomOut, ExternalLink, FileText, Image as ImageIcon } from 'lucide-react'

interface FilePreviewModalProps {
  open: boolean
  url: string | null
  title: string
  filePath?: string | null
  onClose: () => void
}

function detectIsImage(filePath?: string | null, url?: string | null): boolean {
  const target = (filePath || url || '').split('?')[0].toLowerCase()
  return /\.(jpg|jpeg|png|webp|gif|bmp|svg|heic|heif)$/.test(target)
}

export default function FilePreviewModal({
  open,
  url,
  title,
  filePath,
  onClose,
}: FilePreviewModalProps) {
  const [zoomed, setZoomed] = useState(false)

  if (!open || !url) return null

  const isImage = detectIsImage(filePath, url)

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {isImage ? (
              <ImageIcon className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <FileText className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <h3 className="text-sm sm:text-base font-extrabold truncate">{title}</h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isImage && (
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition"
              >
                {zoomed ? (
                  <>
                    <ZoomOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Fit Screen</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Zoom In</span>
                  </>
                )}
              </button>
            )}

            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Tab</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 hover:bg-red-600 text-white flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-3 sm:p-5 min-h-[340px]">
          {isImage ? (
            <img
              src={url}
              alt={title}
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-lg shadow-md transition-all cursor-zoom-in ${
                zoomed
                  ? 'max-w-none w-auto cursor-zoom-out'
                  : 'max-h-[72vh] w-auto max-w-full object-contain'
              }`}
            />
          ) : (
            <iframe
              src={url}
              title={title}
              className="w-full h-[72vh] rounded-lg border border-slate-300 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  )
}
