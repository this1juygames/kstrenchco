'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  DailyReportRecord,
  DamageReportRecord,
  LOCATE_CAUSE_CODES,
  DIG_CAUSE_CODES,
} from './types'
import { Printer, X, ChevronDown, ChevronUp, Camera } from 'lucide-react'

interface ReportPdfModalProps {
  dailyReport?: DailyReportRecord | null
  damageReport?: DamageReportRecord | null
  jobTitle: string
  companyName?: string
  onClose: () => void
}

export default function ReportPdfModal({
  dailyReport,
  damageReport,
  jobTitle,
  companyName,
  onClose,
}: ReportPdfModalProps) {
  const supabase = createClient()
  const [photoUrls, setPhotoUrls] = useState<{ path: string; url: string }[]>([])
  const [photosExpanded, setPhotosExpanded] = useState(true)

  useEffect(() => {
    const paths = dailyReport?.photo_paths || damageReport?.photo_paths || []
    if (paths.length === 0) {
      setPhotoUrls([])
      return
    }

    const loadSignedPhotos = async () => {
      const resolved: { path: string; url: string }[] = []
      for (const path of paths) {
        const { data } = await supabase.storage
          .from('job-media')
          .createSignedUrl(path, 3600)
        if (data?.signedUrl) {
          resolved.push({ path, url: data.signedUrl })
        }
      }
      setPhotoUrls(resolved)
    }

    loadSignedPhotos()
  }, [dailyReport, damageReport, supabase])

  if (!dailyReport && !damageReport) return null

  const yesNoText = (val: boolean | null | undefined) => {
    if (val === true) return 'YES'
    if (val === false) return 'NO'
    return '—'
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto p-2 sm:p-6">
      <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-2xl border border-slate-300 overflow-hidden">
        {/* Top Action Bar (Hidden when printing/saving PDF) */}
        <div className="no-print sticky top-0 z-10 bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
              {dailyReport ? 'KS Trenchco Daily Unit Report' : 'Construction Utility Damage Report'}
            </p>
            <p className="text-xs text-slate-300 truncate max-w-[220px] sm:max-w-md">
              {jobTitle} {companyName ? `• ${companyName}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 transition"
            >
              <Printer className="w-4 h-4" />
              <span>Save / Print PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Printable Paper Replica */}
        <div id="printable-report-sheet" className="p-4 sm:p-8 bg-white text-black text-xs space-y-5">
          {dailyReport && (
            <div className="space-y-4">
              {/* Header Block matching KS Trencho Daily Unit Report.pdf */}
              <div className="border-2 border-black">
                <div className="grid grid-cols-3 border-b border-black">
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">CONTRACT:</span>
                    <span className="font-semibold text-sm">{dailyReport.contract_name || '—'}</span>
                  </div>
                  <div className="p-2 border-r border-black text-center flex flex-col justify-center">
                    <span className="font-extrabold text-base tracking-wide">KS TRENCHCO, LLC</span>
                    <span className="font-bold text-[11px] uppercase">JOB Data Sheet • Daily Report</span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">Work Date / Day:</span>
                    <span className="font-semibold text-sm">
                      {dailyReport.work_date} ({dailyReport.day_of_week || '—'})
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-black">
                  <div className="p-2 border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">KS Trenchco Foreman:</span>
                    <span className="font-semibold">{dailyReport.foreman_name || '—'}</span>
                  </div>
                  <div className="p-2 sm:border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">KS Trenchco Crew #:</span>
                    <span className="font-semibold">
                      {dailyReport.crew_number || '—'} ({dailyReport.crew_type})
                    </span>
                  </div>
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">Job #:</span>
                    <span className="font-semibold">{dailyReport.job_number || '—'}</span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">Exchange / WAREHOUSE #:</span>
                    <span className="font-semibold">
                      {dailyReport.exchange || '—'} / {dailyReport.warehouse_number || '—'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5">
                  <div className="p-2 col-span-2 border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">Location: Street</span>
                    <span className="font-semibold">{dailyReport.street_address || jobTitle}</span>
                  </div>
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">City</span>
                    <span className="font-semibold">{dailyReport.city || '—'}</span>
                  </div>
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">County</span>
                    <span className="font-semibold">{dailyReport.county || '—'}</span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">State / ARPA:</span>
                    <span className="font-semibold">
                      {dailyReport.state || 'SC'} {dailyReport.arpa_info ? `• ${dailyReport.arpa_info}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Unit / Material Table */}
              <table className="w-full border-collapse border-2 border-black text-left">
                <thead>
                  <tr className="bg-slate-100 border-b-2 border-black text-[11px]">
                    <th className="p-2 border-r border-black w-16">ID</th>
                    <th className="p-2 border-r border-black w-16">QTY</th>
                    <th className="p-2 border-r border-black w-24">REEL #</th>
                    <th className="p-2 border-r border-black">MATERIAL / DESCRIPTION</th>
                    <th className="p-2 border-r border-black w-16">PG #</th>
                    <th className="p-2">EXPLANATION</th>
                  </tr>
                </thead>
                <tbody>
                  {(dailyReport.unit_rows || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-3 text-center text-slate-500">
                        No unit entries logged.
                      </td>
                    </tr>
                  ) : (
                    dailyReport.unit_rows.map((row, idx) => (
                      <tr key={idx} className="border-b border-black">
                        <td className="p-2 border-r border-black font-semibold">{row.id_code}</td>
                        <td className="p-2 border-r border-black font-semibold">{row.qty}</td>
                        <td className="p-2 border-r border-black">{row.reel_number}</td>
                        <td className="p-2 border-r border-black">{row.material_description}</td>
                        <td className="p-2 border-r border-black">{row.pg_number}</td>
                        <td className="p-2">{row.explanation}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Employee Time & Signature Table */}
              <table className="w-full border-collapse border-2 border-black text-left">
                <thead>
                  <tr className="bg-slate-100 border-b-2 border-black text-[11px]">
                    <th className="p-2 border-r border-black">EMPLOYEE NAME</th>
                    <th className="p-2 border-r border-black w-24">START</th>
                    <th className="p-2 border-r border-black w-24">STOP</th>
                    <th className="p-2">EMPLOYEE SIGNATURE</th>
                  </tr>
                </thead>
                <tbody>
                  {(dailyReport.employee_rows || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-3 text-center text-slate-500">
                        No employee hours logged.
                      </td>
                    </tr>
                  ) : (
                    dailyReport.employee_rows.map((emp, idx) => (
                      <tr key={idx} className="border-b border-black">
                        <td className="p-2 border-r border-black font-semibold">{emp.employee_name}</td>
                        <td className="p-2 border-r border-black">{emp.start_time}</td>
                        <td className="p-2 border-r border-black">{emp.stop_time}</td>
                        <td className="p-2 italic font-serif text-sm">{emp.signature}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Supervisor Signature Block */}
              <div className="border-2 border-black grid grid-cols-2">
                <div className="p-3 border-r border-black">
                  <span className="font-bold block text-[10px]">Supervisor Signature:</span>
                  <span className="italic font-serif text-base">
                    {dailyReport.supervisor_signature || '—'}
                  </span>
                </div>
                <div className="p-3">
                  <span className="font-bold block text-[10px]">Date:</span>
                  <span className="font-semibold text-sm">
                    {dailyReport.supervisor_signed_date || dailyReport.work_date}
                  </span>
                </div>
              </div>
            </div>
          )}

          {damageReport && (
            <div className="space-y-4">
              {/* Page 1 Header matching damage-report.pdf */}
              <div className="border-2 border-black">
                <div className="bg-slate-100 border-b-2 border-black p-2.5 text-center">
                  <p className="font-extrabold text-sm">KS Trenchco, LLC</p>
                  <p className="font-extrabold text-base tracking-wide">
                    CONSTRUCTION UTILITY DAMAGE REPORT
                  </p>
                  <p className="text-[11px] font-semibold">
                    Job {String(damageReport.job_number || '—').trim().replace(/^#+/, '#')} • Warehouse #{damageReport.warehouse_number || '—'} •{' '}
                    {[damageReport.street_address, damageReport.city, damageReport.county, damageReport.state]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 border-b border-black">
                  <div className="p-2 border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">DATE OF REPORT</span>
                    <span className="font-semibold">{damageReport.report_date}</span>
                  </div>
                  <div className="p-2 sm:border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">MACHINE OPERATOR</span>
                    <span className="font-semibold">{damageReport.machine_operator || '—'}</span>
                  </div>
                  <div className="p-2 col-span-2 sm:col-span-1">
                    <span className="font-bold block text-[10px]">DATE OF LOCATE</span>
                    <span className="font-semibold">{damageReport.locate_date || '—'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 border-b border-black">
                  <div className="p-2 border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">DATE AND TIME OF DAMAGE</span>
                    <span className="font-semibold">
                      {damageReport.damage_datetime
                        ? new Date(damageReport.damage_datetime).toLocaleString()
                        : '—'}
                    </span>
                  </div>
                  <div className="p-2 sm:border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">TICKET #</span>
                    <span className="font-semibold">{damageReport.ticket_number || '—'}</span>
                  </div>
                  <div className="p-2 col-span-2 sm:col-span-1">
                    <span className="font-bold block text-[10px]">NAME OF LOCATE COMPANY</span>
                    <span className="font-semibold">{damageReport.locate_company || '—'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-black">
                  <div className="p-2 border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">UTILITY OWNER</span>
                    <span className="font-semibold">{damageReport.utility_owner || '—'}</span>
                  </div>
                  <div className="p-2 sm:border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">UTILITY DAMAGED</span>
                    <span className="font-semibold">{damageReport.utility_damaged || '—'}</span>
                  </div>
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">SIZE</span>
                    <span className="font-semibold">{damageReport.utility_size || '—'}</span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">LIVE OR ABANDONED</span>
                    <span className="font-semibold">{damageReport.live_or_abandoned || '—'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-black">
                  <div className="p-2 border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">LOCATE ACCURATE</span>
                    <span className="font-semibold">{yesNoText(damageReport.locate_accurate)}</span>
                  </div>
                  <div className="p-2 sm:border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">MEASUREMENT OFF BY</span>
                    <span className="font-semibold">
                      {damageReport.locate_accurate === false
                        ? `${damageReport.measurement_off_feet || 0} FT / ${damageReport.measurement_off_inches || 0} IN`
                        : 'N/A'}
                    </span>
                  </div>
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">LOCATES</span>
                    <span className="font-semibold">
                      {[
                        damageReport.locates_painted ? 'PAINTED' : null,
                        damageReport.locates_flagged ? 'FLAGGED' : null,
                      ]
                        .filter(Boolean)
                        .join(' & ') || 'NONE'}
                    </span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">PICTURES TAKEN / HOW MANY</span>
                    <span className="font-semibold">
                      {yesNoText(damageReport.pictures_taken)} ({damageReport.pictures_count || photoUrls.length})
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-black">
                  <div className="p-2 border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">LOCATE SKETCH ATTACHED</span>
                    <span className="font-semibold">{yesNoText(damageReport.locate_sketch_attached)}</span>
                  </div>
                  <div className="p-2 sm:border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">LOCATE SKETCH ON JOB SITE</span>
                    <span className="font-semibold">{yesNoText(damageReport.locate_sketch_on_site)}</span>
                  </div>
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">HAND DIG 24&quot; EACH SIDE</span>
                    <span className="font-semibold">{yesNoText(damageReport.hand_dig_24_inches)}</span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">EXPOSED BY HAND / BY</span>
                    <span className="font-semibold">
                      {yesNoText(damageReport.line_exposed_by_hand)} / {damageReport.damage_by || '—'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 border-b border-black">
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">CAUSE CODE</span>
                    <span className="font-extrabold text-sm">{damageReport.cause_code || '—'}</span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">NAME OF MACHINE OPERATORS SUPERVISOR</span>
                    <span className="font-semibold">{damageReport.operator_supervisor || '—'}</span>
                  </div>
                </div>

                <div className="p-2.5 border-b border-black">
                  <span className="font-bold block text-[10px]">WHAT HAPPENED TO CAUSE THIS DAMAGE</span>
                  <p className="mt-1 whitespace-pre-wrap">{damageReport.what_happened || '—'}</p>
                </div>

                <div className="p-2.5 border-b border-black">
                  <span className="font-bold block text-[10px]">WHY DID THIS HAPPEN</span>
                  <p className="mt-1 whitespace-pre-wrap">{damageReport.why_it_happened || '—'}</p>
                </div>

                <div className="p-2.5">
                  <span className="font-bold block text-[10px]">
                    WHAT IS BEING DONE TO INSURE THIS WILL NOT HAPPEN AGAIN
                  </span>
                  <p className="mt-1 whitespace-pre-wrap">{damageReport.prevention_steps || '—'}</p>
                </div>
              </div>

              {/* Page 2 Block: Comments, Signatures, Claims Accounting & Cause Code Legend */}
              <div className="border-2 border-black">
                <div className="p-2.5 border-b border-black">
                  <span className="font-bold block text-[10px]">COMMENTS ON DAMAGES</span>
                  <p className="mt-1 whitespace-pre-wrap">{damageReport.damage_comments || '—'}</p>
                </div>

                <div className="grid grid-cols-3 border-b border-black">
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">MACHINE OPERATORS SIGNATURE</span>
                    <span className="italic font-serif text-sm">{damageReport.operator_signature || '—'}</span>
                    <span className="block text-[10px] mt-1">DATE: {damageReport.operator_signed_date || '—'}</span>
                  </div>
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">SUPERVISOR SIGNATURE</span>
                    <span className="italic font-serif text-sm">{damageReport.supervisor_signature || '—'}</span>
                    <span className="block text-[10px] mt-1">DATE: {damageReport.supervisor_signed_date || '—'}</span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">MANAGER SIGNATURE</span>
                    <span className="italic font-serif text-sm">{damageReport.manager_signature || '—'}</span>
                    <span className="block text-[10px] mt-1">DATE: {damageReport.manager_signed_date || '—'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-black bg-slate-50">
                  <div className="p-2 border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">OK TO PAY / DATE</span>
                    <span className="font-semibold">
                      {yesNoText(damageReport.ok_to_pay)} ({damageReport.ok_to_pay_date || '—'})
                    </span>
                  </div>
                  <div className="p-2 sm:border-r border-b sm:border-b-0 border-black">
                    <span className="font-bold block text-[10px]">DEPT. CODE / CLAIM #</span>
                    <span className="font-semibold">
                      {damageReport.dept_code || '—'} / {damageReport.claim_number || '—'}
                    </span>
                  </div>
                  <div className="p-2 border-r border-black">
                    <span className="font-bold block text-[10px]">AMOUNT PAID / CHECK #</span>
                    <span className="font-semibold">
                      {damageReport.amount_paid != null ? `$${Number(damageReport.amount_paid).toLocaleString()}` : '—'} /{' '}
                      {damageReport.check_number || '—'}
                    </span>
                  </div>
                  <div className="p-2">
                    <span className="font-bold block text-[10px]">P.O. NUMBER / DATE CLOSED</span>
                    <span className="font-semibold">
                      {damageReport.po_number || '—'} / {damageReport.date_closed || '—'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 text-[10px]">
                  <div className="p-2 border-b sm:border-b-0 sm:border-r border-black space-y-0.5">
                    <p className="font-extrabold underline">CAUSE CODES LOCATE ERROR</p>
                    {LOCATE_CAUSE_CODES.map((c) => (
                      <p key={c.code}>{c.label}</p>
                    ))}
                  </div>
                  <div className="p-2 space-y-0.5">
                    <p className="font-extrabold underline">CAUSE CODES DIG ERROR</p>
                    {DIG_CAUSE_CODES.map((c) => (
                      <p key={c.code}>{c.label}</p>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Slide-Down Attached Photos Section inside the PDF */}
          <div className="border-2 border-black">
            <button
              type="button"
              onClick={() => setPhotosExpanded((prev) => !prev)}
              className="w-full p-2.5 bg-slate-100 border-b border-black flex items-center justify-between text-left"
            >
              <span className="font-extrabold text-xs uppercase flex items-center gap-1.5">
                <Camera className="w-4 h-4" />
                <span>
                  {damageReport ? 'Damage Photos' : 'Attached Daily Field Photos'} ({photoUrls.length})
                </span>
              </span>
              <span className="no-print text-xs font-bold flex items-center gap-1">
                {photosExpanded ? 'Slide Up' : 'Slide Down'}
                {photosExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>

            {photosExpanded && (
              <div className="p-3">
                {photoUrls.length === 0 ? (
                  <p className="text-slate-500 italic">No photos attached to this report.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {photoUrls.map((p, i) => (
                      <div key={p.path} className="border border-slate-300 p-1.5">
                        <img
                          src={p.url}
                          alt={`Report Photo ${i + 1}`}
                          className="w-full h-48 object-cover"
                        />
                        <p className="text-[10px] font-semibold mt-1 truncate">
                          Photo #{i + 1} — {p.path.split('/').pop()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
