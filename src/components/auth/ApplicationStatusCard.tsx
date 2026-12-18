'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { authStyles as styles } from '@/styles/auth-theme'
import {
  ShieldCheck,
  Clock,
  XCircle,
  LogOut,
  RefreshCw,
  Briefcase,
  ExternalLink,
} from 'lucide-react'

interface ApplicationStatusCardProps {
  status: 'pending' | 'contacted' | 'denied'
  applicantName: string | null
  userEmail: string | null
  onCheckStatus: () => void
  onSignOut: () => void
}

export default function ApplicationStatusCard({
  status,
  applicantName,
  userEmail,
  onCheckStatus,
  onSignOut,
}: ApplicationStatusCardProps) {
  const isDenied = status === 'denied'
  const isContacted = status === 'contacted'

  const [clickedId, setClickedId] = useState<string | null>(null)
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
    }
  }, [])

  function flashClick(id: string) {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
    setClickedId(id)
    clickTimerRef.current = setTimeout(() => {
      setClickedId(null)
    }, 220)
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        {/* Top: Same Centered Brand Stack as /login & /invite */}
        <div className={styles.topSection}>
          <div className={styles.brandStack}>
            <div className={styles.brandIconBox}>
              <ShieldCheck className="w-6 h-6" />
            </div>
            <p className={styles.brandName}>K.S. Trenchco LLC</p>
            <p className={styles.brandEyebrow}>Field And Operations</p>
          </div>

          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center mb-3 border ${
              isDenied
                ? 'bg-red-50 border-red-200 text-red-600'
                : 'bg-[#F2F6FA] border-[#D6E2EE] text-[#1560BD]'
            }`}
          >
            {isDenied ? (
              <XCircle className="w-6 h-6" />
            ) : (
              <Clock className="w-6 h-6" />
            )}
          </div>

          <h1 className={styles.heading}>
            {isDenied
              ? 'Application Not Approved'
              : isContacted
              ? 'Application In Progress'
              : 'Application Under Review'}
          </h1>
          <p className={styles.subheading}>
            {applicantName ? `${applicantName} • ` : ''}
            {userEmail}
          </p>
        </div>

        {/* Middle: Status Message & Actions */}
        <div className={styles.middleSection}>
          <div
            className={`rounded-xl border p-4 text-sm text-center leading-relaxed ${
              isDenied
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-[#F2F6FA] border-[#D6E2EE] text-[#1E3A5F]'
            }`}
          >
            {isDenied
              ? 'Your application was not approved for portal access. Contact the K.S. Trenchco office if you believe this is a mistake.'
              : isContacted
              ? 'Our office has reached out regarding your application. Once approved, your portal access will open automatically.'
              : 'Thanks for applying! Our office is reviewing your account. You will get access to jobs, reports, and direct deposit once approved.'}
          </div>

          <div className="mt-5 space-y-2.5">
            {!isDenied && (
              <button
                type="button"
                onClick={() => {
                  flashClick('check')
                  onCheckStatus()
                }}
                className={`${styles.submitBtnBase} ${
                  clickedId === 'check'
                    ? styles.flashSolid
                    : styles.submitBtnIdle
                }`}
              >
                <RefreshCw className="w-4 h-4" />
                <span>Check Status</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                flashClick('signout')
                onSignOut()
              }}
              className={`w-full min-h-[48px] px-6 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer ${
                clickedId === 'signout'
                  ? 'bg-red-600 border-red-700 text-white scale-[0.98]'
                  : 'bg-[rgb(255,255,255)] hover:bg-red-50 border-[#D6E2EE] hover:border-red-300 text-red-700'
              }`}
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Bottom: Matching Footer Links */}
        <div className={styles.bottomSection}>
          <div className={styles.footerLinks}>
            <Link
              href="/jobs"
              onClick={() => flashClick('jobs')}
              className={`${styles.footerLinkBase} ${
                clickedId === 'jobs'
                  ? styles.flashSubtle
                  : styles.footerLinkIdle
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 text-[#1560BD]" />
              <span>Browse Open Jobs</span>
            </Link>
            <span className="text-[#D6E2EE] hidden sm:inline">|</span>
            <a
              href={
                process.env.NEXT_PUBLIC_MAIN_WEBSITE_URL ||
                'https://kstrenchco.com'
              }
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => flashClick('website')}
              className={`${styles.footerLinkBase} ${
                clickedId === 'website'
                  ? styles.flashSubtle
                  : styles.footerLinkIdle
              }`}
            >
              <span>K.S. Trenchco Website</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#1560BD]" />
            </a>
          </div>
        </div>
      </div>
    </main>
  )
}
