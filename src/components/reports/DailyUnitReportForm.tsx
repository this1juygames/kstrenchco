'use client'

import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { reportStyles } from '@/styles/reports.styles'
import {
  JobHeaderContext,
  DailyUnitRow,
  DailyEmployeeRow,
  DailyReportRecord,
  GalleryItem,
  getDayOfWeekFromDate,
} from './types'
import {FileSpreadsheet,
  Plus,
  Trash2,
  Camera,
  Image as ImageIcon,
  ChevronDown,
  FileText,
  CheckCircle2, ChevronRight } from "lucide-react"

interface DailyUnitReportFormProps {
  job: JobHeaderContext
  orgId: string
  userId: string
  crewType: 'In_House' | 'Subcontractor'
  existingReports: DailyReportRecord[]
  jobGallery: GalleryItem[]
  onSubmitted: () => Promise<void>
  onOpenPdf: (report: DailyReportRecord) => void
}

export default function DailyUnitReportForm({
  job,
  orgId,
  userId,
  crewType,
  existingReports,
  jobGallery,
  onSubmitted,
  onOpenPdf,
}: DailyUnitReportFormProps) {
  const supabase = createClient()
  const today = new Date().toISOString().split('T')[0]

  // Auto-filled header fields from Job
  const [contractName, setContractName] = useState(job.contract_name || 'Comporium')
  const [jobNumber, setJobNumber] = useState(job.job_number || '')
  const [exchange, setExchange] = useState(job.exchange || '')
  const [warehouseNumber, setWarehouseNumber] = useState(job.warehouse_number || '')
  const [streetAddress, setStreetAddress] = useState(job.street_address || job.location || '')
  const [city, setCity] = useState(job.job_city || '')
  const [county, setCounty] = useState(job.job_county || '')
  const [stateCode, setStateCode] = useState(job.job_state || 'SC')

  // Shift & Crew fields
  const [workDate, setWorkDate] = useState(today)
  const [dayOfWeek, setDayOfWeek] = useState(getDayOfWeekFromDate(today))
  const [foremanName, setForemanName] = useState('')
  const [crewNumber, setCrewNumber] = useState('')
  const [arpaInfo, setArpaInfo] = useState('')

  // Repeatable Unit & Employee rows
  const [unitRows, setUnitRows] = useState<DailyUnitRow[]>([
    { id_code: '', qty: '', reel_number: '', material_description: '', pg_number: '', explanation: '' },
  ])
  const [employeeRows, setEmployeeRows] = useState<DailyEmployeeRow[]>([
    { employee_name: '', start_time: '07:00', stop_time: '17:00', signature: '' },
  ])

  // Daily Photos
  const [uploadedPhotos, setUploadedPhotos] = useState<{ path: string; url: string }[]>([])
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  // Sign-off & submission
  const [supervisorSignature, setSupervisorSignature] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [openSections, setOpenSections] = useState<{
    header: boolean
    units: boolean
    crew: boolean
    photos: boolean
  }>({ header: false, units: true, crew: false, photos: false })
  const toggleSection = (key: "header" | "units" | "crew" | "photos") =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const handleDateChange = (nextDate: string) => {
    setWorkDate(nextDate)
    setDayOfWeek(getDayOfWeekFromDate(nextDate))
  }

  const updateUnitRow = (index: number, field: keyof DailyUnitRow, value: string) => {
    setUnitRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)))
  }

  const updateEmployeeRow = (index: number, field: keyof DailyEmployeeRow, value: string) => {
    setEmployeeRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)))
  }

  const handlePhotoSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setPhotoMenuOpen(false)
    setUploadingPhoto(true)
    setFeedback(null)

    try {
      const added: { path: string; url: string }[] = []
      for (const file of Array.from(files)) {
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const storagePath = `${orgId}/${job.id}/daily/${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 7)}.${ext}`

        const { error: upErr } = await supabase.storage
          .from('job-media')
          .upload(storagePath, file, { upsert: true })

        if (upErr) throw upErr

        const { data: signed } = await supabase.storage
          .from('job-media')
          .createSignedUrl(storagePath, 3600)

        if (signed?.signedUrl) {
          added.push({ path: storagePath, url: signed.signedUrl })
        }
      }
      setUploadedPhotos((prev) => [...prev, ...added])
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Photo upload failed.'
      setFeedback({ type: 'err', text: msg })
      triggerErrorPopup(msg, "Photo Upload Failed")
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supervisorSignature.trim()) {
      const msg = "Supervisor Signature is required before saving the Daily Unit Report."
      setFeedback({ type: 'err', text: msg })
      triggerErrorPopup(msg, "Missing Supervisor Signature")
      return
    }

    setSubmitting(true)
    setFeedback(null)

    if (!workDate) {
      const msg = "Work Date is required before saving the Daily Unit Report."
      setFeedback({ type: 'err', text: msg })
      triggerErrorPopup(msg, "Missing Work Date")
      return
    }

    if (!foremanName.trim()) {
      const msg = "Foreman Name is required before saving the Daily Unit Report."
      setFeedback({ type: 'err', text: msg })
      triggerErrorPopup(msg, "Missing Foreman Name")
      return
    }

    const cleanUnits = unitRows.filter(
      (r) => r.id_code || r.qty || r.reel_number || r.material_description || r.explanation
    )

    if (cleanUnits.length === 0) {
      setSubmitting(false)
      const msg = "Please enter at least one Unit ID, Quantity, and Reel Number before submitting."
      setFeedback({ type: 'err', text: msg })
      triggerErrorPopup(msg, "Missing Unit Details")
      return
    }

    if (cleanUnits.some((r) => !r.reel_number || !r.reel_number.trim())) {
      setSubmitting(false)
      const msg = "Reel Number is required for every unit row before saving the Daily Unit Report."
      setFeedback({ type: 'err', text: msg })
      triggerErrorPopup(msg, "Missing Reel Number")
      return
    }
    const cleanEmployees = employeeRows.filter((r) => r.employee_name.trim().length > 0)

    const { error } = await supabase.from('daily_reports').insert({
      job_id: job.id,
      org_id: orgId && orgId.trim() ? orgId.trim() : null,
      submitted_by: userId,
      crew_type: crewType,
      contract_name: contractName.trim() || null,
      foreman_name: foremanName.trim() || null,
      work_date: workDate,
      day_of_week: dayOfWeek || getDayOfWeekFromDate(workDate),
      crew_number: crewNumber.trim() || null,
      job_number: jobNumber.trim() || null,
      exchange: exchange.trim() || null,
      street_address: streetAddress.trim() || null,
      city: city.trim() || null,
      county: county.trim() || null,
      state: stateCode.trim() || 'SC',
      warehouse_number: warehouseNumber.trim() || null,
      arpa_info: arpaInfo.trim() || null,
      unit_rows: cleanUnits,
      employee_rows: cleanEmployees,
      photo_paths: uploadedPhotos.map((p) => p.path),
      supervisor_signature: supervisorSignature.trim() || null,
      supervisor_signed_date: workDate,
      status: 'Submitted',
    })

    setSubmitting(false)

    if (error) {
      const errText = `Could not save Daily Report: ${error.message}`
      setFeedback({ type: 'err', text: errText })
      triggerErrorPopup(errText, "Could Not Save Daily Report")
      return
    }

    setFeedback({
      type: 'ok',
      text: '✓ Daily Unit Report submitted & synced live to K.S. Trenchco Admin!',
    })
    triggerSuccessPopup("Daily Unit Report submitted & synced live to K.S. Trenchco Admin!", "Daily Report Saved")
    setUnitRows([
      { id_code: '', qty: '', reel_number: '', material_description: '', pg_number: '', explanation: '' },
    ])
    setUploadedPhotos([])
    await onSubmitted()
  }

  const dailyPhotos = jobGallery.filter((g) => g.category === 'Daily')

  return (
    <div className="space-y-6">
      <form noValidate onSubmit={handleSubmit} className={reportStyles.formCard}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-blue-600" />
              <span>JOB Data Sheet • Daily Report</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Job header details auto-fill below. Log units, crew hours, and site photos.
            </p>
          </div>
          <span className={reportStyles.autoBadge}>Auto-Filled Job Header</span>
        </div>

        {/* Accordion: Section 1 - Job Header & Date */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection("header")}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left bg-slate-50 hover:bg-slate-100 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">1. Job Header &amp; Date</p>
              <p className="text-xs text-slate-500 truncate">
                {contractName || "Contract"} • {workDate || "Select date"} • {foremanName || "Foreman"}
              </p>
            </div>
            {openSections.header ? (
              <ChevronDown className="w-5 h-5 text-slate-500 shrink-0" />
            ) : (
              <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
            )}
          </button>
          {openSections.header && (
            <div className="p-4 space-y-4">
        {/* 1. Auto-Filled Job Header */}
        <div className={reportStyles.autoHeaderBox}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={reportStyles.label}>CONTRACT</label>
              <input
                type="text"
                value={contractName}
                onChange={(e) => setContractName(e.target.value)}
                placeholder="e.g. Comporium"
                className={reportStyles.input}
              />
            </div>
            <div>
              <label className={reportStyles.label}>Job #</label>
              <input
                type="text"
                value={jobNumber}
                onChange={(e) => setJobNumber(e.target.value)}
                placeholder="e.g. KST-104"
                className={reportStyles.input}
              />
            </div>
            <div>
              <label className={reportStyles.label}>WAREHOUSE #</label>
              <input
                type="text"
                value={warehouseNumber}
                onChange={(e) => setWarehouseNumber(e.target.value)}
                placeholder="e.g. WH-02"
                className={reportStyles.input}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className={reportStyles.label}>Exchange</label>
              <input
                type="text"
                value={exchange}
                onChange={(e) => setExchange(e.target.value)}
                placeholder="Exchange"
                className={reportStyles.input}
              />
            </div>
            <div className="sm:col-span-3">
              <label className={reportStyles.label}>Location: Street</label>
              <input
                type="text"
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                placeholder="Street address or corridor"
                className={reportStyles.input}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={reportStyles.label}>City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={reportStyles.input}
              />
            </div>
            <div>
              <label className={reportStyles.label}>County</label>
              <input
                type="text"
                value={county}
                onChange={(e) => setCounty(e.target.value)}
                className={reportStyles.input}
              />
            </div>
            <div>
              <label className={reportStyles.label}>State</label>
              <input
                type="text"
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                className={reportStyles.input}
              />
            </div>
          </div>
        </div>

        {/* 2. Shift & Crew Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={reportStyles.label}>Work Date</label>
            <input
              type="date" style={{ WebkitAppearance: "none", maxWidth: "100%", minWidth: 0 }}
              required
              value={workDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>Day of Week (Auto)</label>
            <input
              type="text"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(e.target.value)}
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>KS Trenchco Foreman</label>
            <input
              type="text"
              required
              value={foremanName}
              onChange={(e) => setForemanName(e.target.value)}
              placeholder="Foreman full name"
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>JOB Data Sheet</label>
            <input
              type="text"
              value={crewNumber}
              onChange={(e) => setCrewNumber(e.target.value)}
              placeholder="e.g. Crew 4"
              className={reportStyles.input}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={reportStyles.label}>ARPA (if applicable)</label>
            <input
              type="text"
              value={arpaInfo}
              onChange={(e) => setArpaInfo(e.target.value)}
              placeholder="Optional ARPA code or note"
              className={reportStyles.input}
            />
          </div>
        </div>

            </div>
          )}
        </div>

        {/* Accordion: Section 2 - Production Units & Reels */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection("units")}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left bg-blue-50/70 hover:bg-blue-50 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">2. Production Units &amp; Reels</p>
              <p className="text-xs text-slate-600">{unitRows.length} row(s)</p>
            </div>
            {openSections.units ? (
              <ChevronDown className="w-5 h-5 text-[#1560BD] shrink-0" />
            ) : (
              <ChevronRight className="w-5 h-5 text-[#1560BD] shrink-0" />
            )}
          </button>
          {openSections.units && (
            <div className="p-4 space-y-4">
        {/* 3. Unit / Material Log Rows */}
        <div className={reportStyles.sectionDivider}>
          <div className="flex items-center justify-between">
            <h3 className={reportStyles.sectionHeading}>Production Units &amp; Reels</h3>
            <span className="text-xs font-bold text-slate-500">{unitRows.length} row(s)</span>
          </div>

          <div className="space-y-3">
            {unitRows.map((row, idx) => (
              <div key={idx} className={reportStyles.rowCard}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-blue-700">Unit Row #{idx + 1}</span>
                  {unitRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setUnitRows((prev) => prev.filter((_, i) => i !== idx))}
                      className={reportStyles.removeRowBtn}
                    >
                      <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className={reportStyles.label}>ID</label>
                    <input
                      type="text"
                      value={row.id_code}
                      onChange={(e) => updateUnitRow(idx, 'id_code', e.target.value)}
                      placeholder="Unit ID"
                      className={reportStyles.input}
                    />
                  </div>
                  <div>
                    <label className={reportStyles.label}>QTY</label>
                    <input
                      type="text"
                      value={row.qty}
                      onChange={(e) => updateUnitRow(idx, 'qty', e.target.value)}
                      placeholder="e.g. 450"
                      className={reportStyles.input}
                    />
                  </div>
                  <div>
                    <label className={reportStyles.label}>REEL #</label>
                    <input
                      type="text"
                      value={row.reel_number}
                      onChange={(e) => updateUnitRow(idx, 'reel_number', e.target.value)}
                      placeholder="Reel #"
                      className={reportStyles.input}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className={reportStyles.label}>MATERIAL / DESCRIPTION</label>
                    <input
                      type="text"
                      value={row.material_description}
                      onChange={(e) => updateUnitRow(idx, 'material_description', e.target.value)}
                      placeholder="e.g. 2-inch HDPE Bore / 144ct Fiber"
                      className={reportStyles.input}
                    />
                  </div>
                  <div>
                    <label className={reportStyles.label}>PG #</label>
                    <input
                      type="text"
                      value={row.pg_number}
                      onChange={(e) => updateUnitRow(idx, 'pg_number', e.target.value)}
                      placeholder="Page #"
                      className={reportStyles.input}
                    />
                  </div>
                </div>

                <div>
                  <label className={reportStyles.label}>EXPLANATION</label>
                  <input
                    type="text"
                    value={row.explanation}
                    onChange={(e) => updateUnitRow(idx, 'explanation', e.target.value)}
                    placeholder="Station notes, soil conditions, or bore explanation"
                    className={reportStyles.input}
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setUnitRows((prev) => [
                ...prev,
                {
                  id_code: '',
                  qty: '',
                  reel_number: '',
                  material_description: '',
                  pg_number: '',
                  explanation: '',
                },
              ])
            }
            className={reportStyles.addRowBtn}
          >
            <Plus className="w-4 h-4" />
            <span>Add Another Unit / Reel Row</span>
          </button>
        </div>

            </div>
          )}
        </div>

        {/* Accordion: Section 3 - Crew Time & Employee Signatures */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection("crew")}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left bg-slate-50 hover:bg-slate-100 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">3. Crew Time &amp; Employee Signatures</p>
              <p className="text-xs text-slate-500">{employeeRows.length} crew member(s)</p>
            </div>
            {openSections.crew ? (
              <ChevronDown className="w-5 h-5 text-slate-500 shrink-0" />
            ) : (
              <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
            )}
          </button>
          {openSections.crew && (
            <div className="p-4 space-y-4">
        {/* 4. Employee Time & Signature Rows */}
        <div className={reportStyles.sectionDivider}>
          <div className="flex items-center justify-between">
            <h3 className={reportStyles.sectionHeading}>Crew Time &amp; Employee Signatures</h3>
            <span className="text-xs font-bold text-slate-500">{employeeRows.length} crew</span>
          </div>

          <div className="space-y-3">
            {employeeRows.map((emp, idx) => (
              <div key={idx} className={reportStyles.rowCard}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-700">Crew Member #{idx + 1}</span>
                  {employeeRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEmployeeRows((prev) => prev.filter((_, i) => i !== idx))}
                      className={reportStyles.removeRowBtn}
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-3">
                    <label className={reportStyles.label}>EMPLOYEE NAME</label>
                    <input
                      type="text"
                      value={emp.employee_name}
                      onChange={(e) => updateEmployeeRow(idx, 'employee_name', e.target.value)}
                      placeholder="Full Name"
                      className={reportStyles.input}
                    />
                  </div>
                  <div>
                    <label className={reportStyles.label}>START</label>
                    <input
                      type="time" style={{ WebkitAppearance: "none", maxWidth: "100%", minWidth: 0 }}
                      value={emp.start_time}
                      onChange={(e) => updateEmployeeRow(idx, 'start_time', e.target.value)}
                      className={reportStyles.input}
                    />
                  </div>
                  <div>
                    <label className={reportStyles.label}>STOP</label>
                    <input
                      type="time" style={{ WebkitAppearance: "none", maxWidth: "100%", minWidth: 0 }}
                      value={emp.stop_time}
                      onChange={(e) => updateEmployeeRow(idx, 'stop_time', e.target.value)}
                      className={reportStyles.input}
                    />
                  </div>
                  <div>
                    <label className={reportStyles.label}>EMPLOYEE SIGNATURE</label>
                    <input
                      type="text"
                      value={emp.signature}
                      onChange={(e) => updateEmployeeRow(idx, 'signature', e.target.value)}
                      placeholder="Type full name to sign"
                      className={reportStyles.input + ' italic'}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setEmployeeRows((prev) => [
                ...prev,
                { employee_name: '', start_time: '07:00', stop_time: '17:00', signature: '' },
              ])
            }
            className={reportStyles.addRowBtn}
          >
            <Plus className="w-4 h-4" />
            <span>Add Crew Member</span>
          </button>
        </div>

            </div>
          )}
        </div>

        {/* Accordion: Section 4 - Daily Site Photos & Supervisor Sign-Off */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection("photos")}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left bg-slate-50 hover:bg-slate-100 transition-colors"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">4. Daily Site Photos &amp; Sign-Off</p>
              <p className="text-xs text-slate-500">Attach photos, sign, and submit</p>
            </div>
            {openSections.photos ? (
              <ChevronDown className="w-5 h-5 text-slate-500 shrink-0" />
            ) : (
              <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
            )}
          </button>
          {openSections.photos && (
            <div className="p-4 space-y-4">
        {/* 5. Daily Field Photos Uploader */}
        <div className={reportStyles.sectionDivider}>
          <h3 className={reportStyles.sectionHeading}>
            <Camera className="w-4 h-4 text-blue-600" />
            <span>Daily Site Photos ({uploadedPhotos.length} attached to this report)</span>
          </h3>

          <div className="relative">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => setPhotoMenuOpen((prev) => !prev)}
              className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
            >
              <Camera className="w-4 h-4 text-amber-400" />
              <span>{uploadingPhoto ? 'Uploading Photo...' : 'Add Daily Site Photos'}</span>
              <ChevronDown className="w-4 h-4" />
            </button>

            {photoMenuOpen && (
              <div className={reportStyles.dropdownMenu}>
                <label className={reportStyles.dropdownItem}>
                  <Camera className="w-5 h-5 text-blue-600 shrink-0" />
                  <span>Take Photo (Camera)</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      handlePhotoSelect(e.target.files)
                      e.target.value = ''
                    }}
                    className="hidden"
                  />
                </label>
                <label className={reportStyles.dropdownItem}>
                  <ImageIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>Select from Camera Roll</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      handlePhotoSelect(e.target.files)
                      e.target.value = ''
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          {uploadedPhotos.length > 0 && (
            <div className={reportStyles.galleryGrid}>
              {uploadedPhotos.map((p, idx) => (
                <div key={p.path} className={reportStyles.galleryCard}>
                  <img src={p.url} alt={`Daily ${idx + 1}`} className={reportStyles.galleryImg} />
                  <div className={reportStyles.galleryCaption}>Ready for PDF #{idx + 1}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 6. Supervisor Signature & Submit */}
        <div className={reportStyles.sectionDivider}>
          <div>
            <label className={reportStyles.label}>Supervisor Signature (Type Full Name)</label>
            <input
              type="text"
              required
              value={supervisorSignature}
              onChange={(e) => setSupervisorSignature(e.target.value)}
              placeholder="Supervisor Full Name"
              className={reportStyles.input + ' italic font-serif text-base'}
            />
          </div>

          <button type="submit" disabled={submitting} className={reportStyles.submitDailyBtn}>
            <FileText className="w-5 h-5 text-amber-300" />
            <span>
              {submitting ? 'Saving & Generating PDF...' : 'Submit Daily Unit Report & Save PDF'}
            </span>
          </button>
        </div>
            </div>
          )}
        </div>
      </form>

      {/* Submitted Daily Reports + Job-Isolated Daily Photo Gallery Underneath */}
      <section className={reportStyles.formCard}>
        <h3 className={reportStyles.sectionHeading}>
          Submitted Daily Unit Reports ({existingReports.length})
        </h3>

        {existingReports.length === 0 ? (
          <p className="text-xs text-slate-500">No Daily Unit Reports submitted on this job yet.</p>
        ) : (
          <div className="space-y-2.5">
            {existingReports.map((rep) => (
              <div
                key={rep.id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                    {rep.work_date} ({rep.day_of_week || 'Daily'}) • Foreman: {rep.foreman_name || 'N/A'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {(rep.unit_rows || []).length} unit row(s) • {(rep.photo_paths || []).length} photo(s) •{' '}
                    Status: {rep.status}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenPdf(rep)}
                  className={reportStyles.pdfBtn}
                >
                  <FileText className="w-4 h-4 text-amber-400" />
                  <span>View / Save PDF</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Job-Isolated Daily Photo Gallery */}
        <div className={reportStyles.sectionDivider}>
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Job Daily Photo Gallery ({dailyPhotos.length})
          </h4>
          {dailyPhotos.length === 0 ? (
            <p className="text-xs text-slate-400">No daily site photos uploaded for this job yet.</p>
          ) : (
            <div className={reportStyles.galleryGrid}>
              {dailyPhotos.map((photo) => (
                <a
                  key={photo.path}
                  href={photo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={reportStyles.galleryCard}
                >
                  <img src={photo.url} alt={photo.label} className={reportStyles.galleryImg} />
                  <div className={reportStyles.galleryCaption}>{photo.label}</div>
                </a>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
