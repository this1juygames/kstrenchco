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
  FileCheck2,
  Briefcase,
  ExternalLink,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react'

interface ApplicationStatusCardProps {
  status: 'pending' | 'contacted' | 'denied'
  applicantName: string | null
  userEmail: string | null
  requiresCompliance?: boolean
  hasOrg?: boolean
  missingDocs?: string[]
  onCheckStatus: () => void
  onSignOut: () => void
}

export default function ApplicationStatusCard({
  status,
  applicantName,
  userEmail,
  requiresCompliance = false,
  hasOrg = false,
  missingDocs = [],
  onCheckStatus,
  onSignOut,
}: ApplicationStatusCardProps) {
  const isDenied = status === 'denied'
  const isContacted = status === 'contacted'
  const needsDocsStep = !isDenied && requiresCompliance && (!hasOrg || missingDocs.length > 0)
  const onboardingHref = hasOrg ? '/onboarding?step=compliance' : '/onboarding'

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
            ) : needsDocsStep ? (
              <FileCheck2 className="w-6 h-6" />
            ) : (
              <Clock className="w-6 h-6" />
            )}
          </div>

          <h1 className={styles.heading}>
            {isDenied
              ? 'Application Not Approved'
              : needsDocsStep
              ? 'Complete Compliance Documents'
              : isContacted
              ? 'Application In Progress'
              : 'Application Under Review'}
          </h1>
          <p className={styles.subheading}>
            {applicantName ? `${applicantName} • ` : ''}
            {userEmail}
          </p>
        </div>

        <div className={styles.middleSection}>
          {!isDenied && requiresCompliance && !needsDocsStep && (
            <div className="mb-3 flex justify-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-extrabold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                4/4 Compliance Docs Submitted
              </span>
            </div>
          )}

          <div
            className={`rounded-xl border p-4 text-sm text-center leading-relaxed ${
              isDenied
                ? 'bg-red-50 border-red-200 text-red-900'
                : needsDocsStep
                ? 'bg-[#F2F6FA] border-[#fffb00] text-[#1E3A5F]'
                : 'bg-[#F2F6FA] border-[#D6E2EE] text-[#1E3A5F]'
            }`}
          >
            {isDenied
              ? 'Your application was not approved for portal access. Contact the K.S. Trenchco office if you believe this is a mistake.'
              : needsDocsStep
              ? !hasOrg
                ? 'Finish your quick qualification profile and upload your W-9, COI, Trade License, and signed NDA so our office can review your application.'
                : `Before our office completes your review, please upload or sign: ${missingDocs.join(', ')}.`
              : isContacted
              ? 'Our office has reached out regarding your application. Once approved, your portal access will open automatically.'
              : requiresCompliance
              ? 'Thanks for applying! Your profile and all 4 compliance documents (W-9, COI, Trade License, and signed NDA) have been received. Our office is reviewing your submission now.'
              : 'Thanks for applying! Our office is reviewing your account. You will get access to jobs, reports, and direct deposit once approved.'}
          </div>

          <div className="mt-5 space-y-2.5">
            {needsDocsStep && (
              <Link
                href={onboardingHref}
                onClick={() => flashClick('onboarding')}
                className={`${styles.submitBtnBase} ${
                  clickedId === 'onboarding'
                    ? styles.flashSolid
                    : styles.submitBtnIdle
                }`}
              >
                <FileCheck2 className="w-4 h-4" />
                <span>
                  {hasOrg
                    ? 'Upload Compliance Documents'
                    : 'Complete Profile & Upload Docs'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}

            {!isDenied && (
              <button
                type="button"
                onClick={() => {
                  flashClick('check')
                  onCheckStatus()
                }}
                className={
                  needsDocsStep
                    ? `${styles.secondaryLinkBase} ${
                        clickedId === 'check'
                          ? styles.flashSoft
                          : styles.secondaryLinkIdle
                      }`
                    : `${styles.submitBtnBase} ${
                        clickedId === 'check'
                          ? styles.flashSolid
                          : styles.submitBtnIdle
                      }`
                }
              >
                <RefreshCw className="w-4 h-4" />
                <span>Check Status</span>
              </button>
            )}

            {!isDenied && requiresCompliance && !needsDocsStep && (
              <Link
                href="/onboarding?step=compliance"
                onClick={() => flashClick('view-docs')}
                className={`${styles.secondaryLinkBase} ${
                  clickedId === 'view-docs'
                    ? styles.flashSoft
                    : styles.secondaryLinkIdle
                }`}
              >
                <FileCheck2 className="w-4 h-4" />
                <span>View Submitted Compliance Docs</span>
              </Link>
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
