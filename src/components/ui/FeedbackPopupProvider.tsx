'use client'

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { AlertTriangle, CheckCircle2, X } from 'lucide-react'

export type FeedbackPopupPayload = {
  type: 'success' | 'error'
  title: string
  message: string
}

interface FeedbackPopupContextValue {
  showSuccess: (message: string, title?: string) => void
  showError: (message: string, title?: string) => void
  closePopup: () => void
}

const FeedbackPopupContext = createContext<FeedbackPopupContextValue | null>(null)

const POPUP_EVENT_NAME = 'kst:feedback-popup'

/**
 * Imperative helpers so any form, handler, or async action can trigger
 * the global centered pop-up without extra prop drilling.
 */
export function triggerSuccessPopup(message: string, title = 'Saved') {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<FeedbackPopupPayload>(POPUP_EVENT_NAME, {
      detail: { type: 'success', title, message },
    })
  )
}

export function triggerErrorPopup(message: string, title = 'Could Not Save') {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<FeedbackPopupPayload>(POPUP_EVENT_NAME, {
      detail: { type: 'error', title, message },
    })
  )
}

export function FeedbackPopupProvider({ children }: { children: React.ReactNode }) {
  const [popup, setPopup] = useState<FeedbackPopupPayload | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearAutoCloseTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const closePopup = useCallback(() => {
    clearAutoCloseTimer()
    setPopup(null)
  }, [clearAutoCloseTimer])

  const openPopup = useCallback(
    (payload: FeedbackPopupPayload) => {
      clearAutoCloseTimer()
      setPopup(payload)

      // Success pop-ups auto-close after 2 seconds; Error pop-ups stay open until X is tapped
      if (payload.type === 'success') {
        timerRef.current = setTimeout(() => {
          setPopup(null)
          timerRef.current = null
        }, 2000)
      }
    },
    [clearAutoCloseTimer]
  )

  const showSuccess = useCallback(
    (message: string, title = 'Saved') => {
      openPopup({ type: 'success', title, message })
    },
    [openPopup]
  )

  const showError = useCallback(
    (message: string, title = 'Could Not Save') => {
      openPopup({ type: 'error', title, message })
    },
    [openPopup]
  )

  useEffect(() => {
    const handleEvent = (event: Event) => {
      const customEvent = event as CustomEvent<FeedbackPopupPayload>
      if (customEvent.detail) {
        openPopup(customEvent.detail)
      }
    }

    window.addEventListener(POPUP_EVENT_NAME, handleEvent)
    return () => {
      window.removeEventListener(POPUP_EVENT_NAME, handleEvent)
      clearAutoCloseTimer()
    }
  }, [openPopup, clearAutoCloseTimer])

  return (
    <FeedbackPopupContext.Provider value={{ showSuccess, showError, closePopup }}>
      {children}

      {popup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-live="assertive"
          onClick={popup.type === 'success' ? closePopup : undefined}
          className={`fixed inset-0 z-[9999] flex items-center justify-center p-4 print:hidden ${
            popup.type === 'success'
              ? 'bg-slate-900/35 backdrop-blur-[1px]'
              : 'bg-slate-950/65 backdrop-blur-[2px]'
          }`}
        >
          {popup.type === 'success' ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white border-2 border-emerald-500 shadow-2xl p-6 text-center animate-in fade-in zoom-in-95 duration-150"
            >
              <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">{popup.title}</h3>
              <p className="text-sm font-medium text-slate-600 mt-1 leading-relaxed">
                {popup.message}
              </p>
              <div className="mt-4 h-1 w-full bg-emerald-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 w-full origin-left animate-[shrink_2s_linear_forwards]" />
              </div>
            </div>
          ) : (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-2xl bg-white border-2 border-red-500 shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-150"
            >
              <button
                type="button"
                onClick={closePopup}
                aria-label="Close error message"
                className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 hover:bg-red-100 text-slate-700 hover:text-red-700 flex items-center justify-center transition"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-start gap-3.5 pr-10">
                <div className="w-11 h-11 rounded-full bg-red-100 text-red-700 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                    {popup.title}
                  </h3>
                  <p className="text-sm font-semibold text-slate-700 mt-1.5 leading-relaxed">
                    {popup.message}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </FeedbackPopupContext.Provider>
  )
}

export function useFeedbackPopup() {
  const ctx = useContext(FeedbackPopupContext)
  if (!ctx) {
    return {
      showSuccess: triggerSuccessPopup,
      showError: triggerErrorPopup,
      closePopup: () => {},
    }
  }
  return ctx
}
