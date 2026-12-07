'use client'

import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { reportStyles } from '@/styles/reports.styles'
import {
  JobHeaderContext,
  DamageReportRecord,
  GalleryItem,
  LOCATE_CAUSE_CODES,
  DIG_CAUSE_CODES,
} from './types'
import {
  AlertTriangle,
  Camera,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  FileText,
  CheckCircle2,
  X,
} from 'lucide-react'

interface DamageReportFormProps {
  job: JobHeaderContext
  orgId: string
  userId: string
  crewType: 'In_House' | 'Subcontractor'
  existingReports: DamageReportRecord[]
  jobGallery: GalleryItem[]
  onSubmitted: () => Promise<void>
  onOpenPdf: (report: DamageReportRecord) => void
}

export default function DamageReportForm({
  job,
  orgId,
  userId,
  crewType,
  existingReports,
  jobGallery,
  onSubmitted,
  onOpenPdf,
}: DamageReportFormProps) {
  const supabase = createClient()
  const today = new Date().toISOString().split('T')[0]

  // Auto-filled header
  const [jobNumber, setJobNumber] = useState(job.job_number || '')
  const [warehouseNumber, setWarehouseNumber] = useState(job.warehouse_number || '')
  const [contractName, setContractName] = useState(job.contract_name || '')
  const [streetAddress, setStreetAddress] = useState(job.street_address || job.location || '')
  const [city, setCity] = useState(job.job_city || '')
  const [county, setCounty] = useState(job.job_county || '')
  const [stateCode, setStateCode] = useState(job.job_state || 'SC')

  // Page 1 fields
  const [reportDate, setReportDate] = useState(today)
  const [machineOperator, setMachineOperator] = useState('')
  const [operatorSupervisor, setOperatorSupervisor] = useState('')
  const [locateDate, setLocateDate] = useState('')
  const [damageDatetime, setDamageDatetime] = useState('')
  const [ticketNumber, setTicketNumber] = useState('')
  const [locateCompany, setLocateCompany] = useState('')
  const [utilityOwner, setUtilityOwner] = useState('')
  const [utilityDamaged, setUtilityDamaged] = useState('')
  const [utilitySize, setUtilitySize] = useState('')
  const [liveOrAbandoned, setLiveOrAbandoned] = useState<'Live' | 'Abandoned'>('Live')

  const [locateAccurate, setLocateAccurate] = useState<boolean>(true)
  const [offFeet, setOffFeet] = useState('')
  const [offInches, setOffInches] = useState('')
  const [locatesPainted, setLocatesPainted] = useState(true)
  const [locatesFlagged, setLocatesFlagged] = useState(false)
  const [sketchAttached, setSketchAttached] = useState(false)
  const [sketchOnSite, setSketchOnSite] = useState(true)
  const [handDig24, setHandDig24] = useState<boolean>(true)
  const [exposedByHand, setExposedByHand] = useState<boolean>(true)
  const [damageBy, setDamageBy] = useState<'Hand' | 'Machine'>('Machine')
  const [causeCode, setCauseCode] = useState('LO4')

  const [whatHappened, setWhatHappened] = useState('')
  const [whyItHappened, setWhyItHappened] = useState('')
  const [preventionSteps, setPreventionSteps] = useState('')
  const [damageComments, setDamageComments] = useState('')

  // Signatures
  const [operatorSignature, setOperatorSignature] = useState('')
  const [supervisorSignature, setSupervisorSignature] = useState('')

  // Slide-down Damage Photos Drawer & Action Dropdown
  const [photosDrawerOpen, setPhotosDrawerOpen] = useState(true)
  const [photoDropdownOpen, setPhotoDropdownOpen] = useState(false)
  const [uploadedPhotos, setUploadedPhotos] = useState<{ path: string; url: string }[]>([])
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  // Big Pop-Up Warning when 0 photos attached
  const [showMissingPhotoPopup, setShowMissingPhotoPopup] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const handlePhotoSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setPhotoDropdownOpen(false)
    setPhotosDrawerOpen(true)
    setUploadingPhoto(true)
    setFeedback(null)

    try {
      const added: { path: string; url: string }[] = []
      for (const file of Array.from(files)) {
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
        const storagePath = `${orgId}/${job.id}/damage/${Date.now()}_${Math.random()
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
      setShowMissingPhotoPopup(false)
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

    // Enforce mandatory at least 1 photo with big pop-up screen
    if (uploadedPhotos.length === 0) {
      setPhotosDrawerOpen(true)
      setShowMissingPhotoPopup(true)
      return
    }

    const missingFields: string[] = []
    if (!damageDatetime) missingFields.push("Date & Time of Damage")
    if (!machineOperator.trim()) missingFields.push("Machine Operator")
    if (!operatorSupervisor.trim()) missingFields.push("Operator Supervisor")
    if (!utilityOwner.trim()) missingFields.push("Utility Owner")
    if (!utilityDamaged.trim()) missingFields.push("Utility Damaged")
    if (!whatHappened.trim()) missingFields.push("What Happened")
    if (!whyItHappened.trim()) missingFields.push("Why It Happened")
    if (!preventionSteps.trim()) missingFields.push("Prevention Steps")
    if (!operatorSignature.trim()) missingFields.push("Operator Signature")
    if (!supervisorSignature.trim()) missingFields.push("Supervisor Signature")

    if (missingFields.length > 0) {
      const msg = `Please complete the following required field(s): ${missingFields.join(", ")}.`
      setFeedback({ type: 'err', text: msg })
      triggerErrorPopup(msg, "Missing Required Info")
      return
    }

    setSubmitting(true)
    setFeedback(null)

    const { error } = await supabase.from('damage_reports').insert({
      job_id: job.id,
      org_id: orgId,
      submitted_by: userId,
      crew_type: crewType,
      job_number: jobNumber.trim() || null,
      warehouse_number: warehouseNumber.trim() || null,
      contract_name: contractName.trim() || null,
      street_address: streetAddress.trim() || null,
      city: city.trim() || null,
      county: county.trim() || null,
      state: stateCode.trim() || 'SC',
      report_date: reportDate,
      machine_operator: machineOperator.trim() || null,
      locate_date: locateDate || null,
      damage_datetime: damageDatetime ? new Date(damageDatetime).toISOString() : null,
      ticket_number: ticketNumber.trim() || null,
      locate_company: locateCompany.trim() || null,
      utility_owner: utilityOwner.trim() || null,
      utility_damaged: utilityDamaged.trim() || null,
      utility_size: utilitySize.trim() || null,
      live_or_abandoned: liveOrAbandoned,
      locate_accurate: locateAccurate,
      measurement_off_feet: !locateAccurate && offFeet ? Number(offFeet) : null,
      measurement_off_inches: !locateAccurate && offInches ? Number(offInches) : null,
      locates_painted: locatesPainted,
      locates_flagged: locatesFlagged,
      pictures_taken: true,
      pictures_count: uploadedPhotos.length,
      locate_sketch_attached: sketchAttached,
      locate_sketch_on_site: sketchOnSite,
      hand_dig_24_inches: handDig24,
      line_exposed_by_hand: exposedByHand,
      damage_by: damageBy,
      cause_code: causeCode,
      operator_supervisor: operatorSupervisor.trim() || null,
      what_happened: whatHappened.trim() || null,
      why_it_happened: whyItHappened.trim() || null,
      prevention_steps: preventionSteps.trim() || null,
      damage_comments: damageComments.trim() || null,
      photo_paths: uploadedPhotos.map((p) => p.path),
      operator_signature: operatorSignature.trim() || null,
      operator_signed_date: reportDate,
      supervisor_signature: supervisorSignature.trim() || null,
      supervisor_signed_date: reportDate,
      status: 'Submitted',
    })

    setSubmitting(false)

    if (error) {
      const errText = `Could not submit Damage Report: ${error.message}`
      setFeedback({ type: 'err', text: errText })
      triggerErrorPopup(errText, "Could Not Submit Damage Report")
      return
    }

    setFeedback({
      type: 'ok',
      text: '✓ Utility Damage Report submitted & synced live to K.S. Trenchco Admin!',
    })
    triggerSuccessPopup("Utility Damage Report submitted & synced live to K.S. Trenchco Admin!", "Damage Report Saved")
    setUploadedPhotos([])
    setWhatHappened('')
    setWhyItHappened('')
    setPreventionSteps('')
    setDamageComments('')
    await onSubmitted()
  }

  const damagePhotosGallery = jobGallery.filter((g) => g.category === 'Damage')

  return (
    <div className="space-y-6">
      <form noValidate onSubmit={handleSubmit} className={reportStyles.formCard}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              <span>Construction Utility Damage Report</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Auto-filled with job location &amp; job #. At least one damage photo is required.
            </p>
          </div>
          <span className={reportStyles.autoBadge}>Auto-Filled Job Header</span>
        </div>

        {feedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
              feedback.type === 'err'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Auto-Filled Job Header */}
        <div className={reportStyles.autoHeaderBox}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={reportStyles.label}>Job #</label>
              <input
                type="text"
                value={jobNumber}
                onChange={(e) => setJobNumber(e.target.value)}
                className={reportStyles.input}
              />
            </div>
            <div>
              <label className={reportStyles.label}>Warehouse #</label>
              <input
                type="text"
                value={warehouseNumber}
                onChange={(e) => setWarehouseNumber(e.target.value)}
                className={reportStyles.input}
              />
            </div>
            <div>
              <label className={reportStyles.label}>Contract</label>
              <input
                type="text"
                value={contractName}
                onChange={(e) => setContractName(e.target.value)}
                className={reportStyles.input}
              />
            </div>
            <div>
              <label className={reportStyles.label}>County / State</label>
              <input
                type="text"
                value={`${county}${county && stateCode ? ', ' : ''}${stateCode}`}
                onChange={(e) => setCounty(e.target.value)}
                className={reportStyles.input}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={reportStyles.label}>Street Location</label>
              <input
                type="text"
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                className={reportStyles.input}
              />
            </div>
            <div>
              <label className={reportStyles.label}>City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={reportStyles.input}
              />
            </div>
          </div>
        </div>

        {/* Incident & Locate Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={reportStyles.label}>DATE OF REPORT</label>
            <input
              type="date"
              required
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>DATE AND TIME OF DAMAGE</label>
            <input
              type="datetime-local"
              required
              value={damageDatetime}
              onChange={(e) => setDamageDatetime(e.target.value)}
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>MACHINE OPERATOR</label>
            <input
              type="text"
              required
              value={machineOperator}
              onChange={(e) => setMachineOperator(e.target.value)}
              placeholder="Operator Full Name"
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>NAME OF MACHINE OPERATORS SUPERVISOR</label>
            <input
              type="text"
              required
              value={operatorSupervisor}
              onChange={(e) => setOperatorSupervisor(e.target.value)}
              placeholder="Supervisor Full Name"
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>DATE OF LOCATE</label>
            <input
              type="date"
              value={locateDate}
              onChange={(e) => setLocateDate(e.target.value)}
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>811 TICKET #</label>
            <input
              type="text"
              value={ticketNumber}
              onChange={(e) => setTicketNumber(e.target.value)}
              placeholder="Locate Ticket #"
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>NAME OF LOCATE COMPANY</label>
            <input
              type="text"
              value={locateCompany}
              onChange={(e) => setLocateCompany(e.target.value)}
              placeholder="e.g. USIC"
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>UTILITY OWNER</label>
            <input
              type="text"
              required
              value={utilityOwner}
              onChange={(e) => setUtilityOwner(e.target.value)}
              placeholder="e.g. Comporium, Duke Energy, County Water"
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>UTILITY DAMAGED</label>
            <input
              type="text"
              required
              value={utilityDamaged}
              onChange={(e) => setUtilityDamaged(e.target.value)}
              placeholder="e.g. Fiber Drop, Water Main, Gas Service"
              className={reportStyles.input}
            />
          </div>
          <div>
            <label className={reportStyles.label}>SIZE</label>
            <input
              type="text"
              value={utilitySize}
              onChange={(e) => setUtilitySize(e.target.value)}
              placeholder='e.g. 2", 3/4", 144ct'
              className={reportStyles.input}
            />
          </div>
        </div>

        {/* Thumb-Friendly YES / NO Site Checklist */}
        <div className={reportStyles.sectionDivider}>
          <h3 className={reportStyles.sectionHeading}>Site &amp; Hand-Dig Verification</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={reportStyles.label}>LIVE OR ABANDONED</label>
              <div className={reportStyles.toggleGroup}>
                <button
                  type="button"
                  onClick={() => setLiveOrAbandoned('Live')}
                  className={
                    liveOrAbandoned === 'Live' ? reportStyles.toggleNoActive : reportStyles.toggleIdle
                  }
                >
                  LIVE
                </button>
                <button
                  type="button"
                  onClick={() => setLiveOrAbandoned('Abandoned')}
                  className={
                    liveOrAbandoned === 'Abandoned'
                      ? reportStyles.toggleYesActive
                      : reportStyles.toggleIdle
                  }
                >
                  ABANDONED
                </button>
              </div>
            </div>

            <div>
              <label className={reportStyles.label}>DAMAGE BY HAND OR MACHINE</label>
              <div className={reportStyles.toggleGroup}>
                <button
                  type="button"
                  onClick={() => setDamageBy('Hand')}
                  className={
                    damageBy === 'Hand' ? reportStyles.toggleYesActive : reportStyles.toggleIdle
                  }
                >
                  HAND
                </button>
                <button
                  type="button"
                  onClick={() => setDamageBy('Machine')}
                  className={
                    damageBy === 'Machine' ? reportStyles.toggleNoActive : reportStyles.toggleIdle
                  }
                >
                  MACHINE
                </button>
              </div>
            </div>

            <div>
              <label className={reportStyles.label}>LOCATE ACCURATE</label>
              <div className={reportStyles.toggleGroup}>
                <button
                  type="button"
                  onClick={() => setLocateAccurate(true)}
                  className={locateAccurate ? reportStyles.toggleYesActive : reportStyles.toggleIdle}
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setLocateAccurate(false)}
                  className={!locateAccurate ? reportStyles.toggleNoActive : reportStyles.toggleIdle}
                >
                  NO
                </button>
              </div>
            </div>

            {!locateAccurate && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={reportStyles.label}>OFF BY (FEET)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={offFeet}
                    onChange={(e) => setOffFeet(e.target.value)}
                    placeholder="Feet"
                    className={reportStyles.input}
                  />
                </div>
                <div>
                  <label className={reportStyles.label}>OFF BY (INCHES)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={offInches}
                    onChange={(e) => setOffInches(e.target.value)}
                    placeholder="Inches"
                    className={reportStyles.input}
                  />
                </div>
              </div>
            )}

            <div>
              <label className={reportStyles.label}>LOCATES MARKED AS (TAP ALL THAT APPLY)</label>
              <div className={reportStyles.toggleGroup}>
                <button
                  type="button"
                  onClick={() => setLocatesPainted((p) => !p)}
                  className={locatesPainted ? reportStyles.toggleYesActive : reportStyles.toggleIdle}
                >
                  PAINTED {locatesPainted ? '✓' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setLocatesFlagged((p) => !p)}
                  className={locatesFlagged ? reportStyles.toggleYesActive : reportStyles.toggleIdle}
                >
                  FLAGGED {locatesFlagged ? '✓' : ''}
                </button>
              </div>
            </div>

            <div>
              <label className={reportStyles.label}>WAS HAND DIG COMPLETED 24&quot; EACH SIDE OF MARK</label>
              <div className={reportStyles.toggleGroup}>
                <button
                  type="button"
                  onClick={() => setHandDig24(true)}
                  className={handDig24 ? reportStyles.toggleYesActive : reportStyles.toggleIdle}
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setHandDig24(false)}
                  className={!handDig24 ? reportStyles.toggleNoActive : reportStyles.toggleIdle}
                >
                  NO
                </button>
              </div>
            </div>

            <div>
              <label className={reportStyles.label}>WAS LINE FOUND AND EXPOSED BY HAND</label>
              <div className={reportStyles.toggleGroup}>
                <button
                  type="button"
                  onClick={() => setExposedByHand(true)}
                  className={exposedByHand ? reportStyles.toggleYesActive : reportStyles.toggleIdle}
                >
                  YES
                </button>
                <button
                  type="button"
                  onClick={() => setExposedByHand(false)}
                  className={!exposedByHand ? reportStyles.toggleNoActive : reportStyles.toggleIdle}
                >
                  NO
                </button>
              </div>
            </div>

            <div>
              <label className={reportStyles.label}>LOCATE SKETCH ATTACHED / ON JOB SITE</label>
              <div className={reportStyles.toggleGroup}>
                <button
                  type="button"
                  onClick={() => setSketchAttached((p) => !p)}
                  className={sketchAttached ? reportStyles.toggleYesActive : reportStyles.toggleIdle}
                >
                  ATTACHED: {sketchAttached ? 'YES' : 'NO'}
                </button>
                <button
                  type="button"
                  onClick={() => setSketchOnSite((p) => !p)}
                  className={sketchOnSite ? reportStyles.toggleYesActive : reportStyles.toggleIdle}
                >
                  ON SITE: {sketchOnSite ? 'YES' : 'NO'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Cause Code & Incident Narrative */}
        <div className={reportStyles.sectionDivider}>
          <div>
            <label className={reportStyles.label}>CAUSE CODE (LOCATE ERROR OR DIG ERROR)</label>
            <select
              value={causeCode}
              onChange={(e) => setCauseCode(e.target.value)}
              className={reportStyles.input + ' font-bold'}
            >
              <optgroup label="CAUSE CODES — LOCATE ERROR">
                {LOCATE_CAUSE_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="CAUSE CODES — DIG ERROR">
                {DIG_CAUSE_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label className={reportStyles.label}>WHAT HAPPENED TO CAUSE THIS DAMAGE</label>
            <textarea
              rows={2}
              required
              value={whatHappened}
              onChange={(e) => setWhatHappened(e.target.value)}
              className={reportStyles.textarea}
            />
          </div>

          <div>
            <label className={reportStyles.label}>WHY DID THIS HAPPEN</label>
            <textarea
              rows={2}
              required
              value={whyItHappened}
              onChange={(e) => setWhyItHappened(e.target.value)}
              className={reportStyles.textarea}
            />
          </div>

          <div>
            <label className={reportStyles.label}>
              WHAT IS BEING DONE TO INSURE THIS WILL NOT HAPPEN AGAIN
            </label>
            <textarea
              rows={2}
              required
              value={preventionSteps}
              onChange={(e) => setPreventionSteps(e.target.value)}
              className={reportStyles.textarea}
            />
          </div>

          <div>
            <label className={reportStyles.label}>COMMENTS ON DAMAGES</label>
            <textarea
              rows={2}
              value={damageComments}
              onChange={(e) => setDamageComments(e.target.value)}
              className={reportStyles.textarea}
            />
          </div>
        </div>

        {/* Slide-Down Damage Photos Drawer with Camera / Camera Roll Dropdown */}
        <div className={reportStyles.slideDownShell}>
          <button
            type="button"
            onClick={() => setPhotosDrawerOpen((prev) => !prev)}
            className={reportStyles.slideDownTrigger}
          >
            <div className="flex items-center gap-2.5">
              <Camera className="w-5 h-5 text-amber-800 shrink-0" />
              <div>
                <span className="block text-sm font-extrabold text-slate-950">
                  Damage Photos ({uploadedPhotos.length} Attached — Required)
                </span>
                <span className="block text-[11px] font-semibold text-amber-950">
                  PICTURES TAKEN: {uploadedPhotos.length > 0 ? `YES (${uploadedPhotos.length})` : 'NO — Tap to add'}
                </span>
              </div>
            </div>
            {photosDrawerOpen ? (
              <ChevronUp className="w-5 h-5 text-slate-800 shrink-0" />
            ) : (
              <ChevronDown className="w-5 h-5 text-slate-800 shrink-0" />
            )}
          </button>

          {photosDrawerOpen && (
            <div className="p-4 space-y-3 bg-white">
              <div className="relative">
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => setPhotoDropdownOpen((prev) => !prev)}
                  className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  <Camera className="w-4 h-4 text-amber-400" />
                  <span>{uploadingPhoto ? 'Uploading Damage Photo...' : 'Add Damage Photos'}</span>
                  <ChevronDown className="w-4 h-4" />
                </button>

                {photoDropdownOpen && (
                  <div className={reportStyles.dropdownMenu}>
                    <label className={reportStyles.dropdownItem}>
                      <Camera className="w-5 h-5 text-red-600 shrink-0" />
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
                      <ImageIcon className="w-5 h-5 text-blue-600 shrink-0" />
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
                      <img src={p.url} alt={`Damage ${idx + 1}`} className={reportStyles.galleryImg} />
                      <div className={reportStyles.galleryCaption}>Damage Photo #{idx + 1}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Field Signatures */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div>
            <label className={reportStyles.label}>MACHINE OPERATORS SIGNATURE</label>
            <input
              type="text"
              required
              value={operatorSignature}
              onChange={(e) => setOperatorSignature(e.target.value)}
              placeholder="Operator Full Name"
              className={reportStyles.input + ' italic font-serif'}
            />
          </div>
          <div>
            <label className={reportStyles.label}>SUPERVISOR SIGNATURE</label>
            <input
              type="text"
              required
              value={supervisorSignature}
              onChange={(e) => setSupervisorSignature(e.target.value)}
              placeholder="Supervisor Full Name"
              className={reportStyles.input + ' italic font-serif'}
            />
          </div>
        </div>

        <button type="submit" disabled={submitting} className={reportStyles.submitDamageBtn}>
          <AlertTriangle className="w-5 h-5 text-amber-300" />
          <span>
            {submitting
              ? 'Submitting Damage Report...'
              : 'Submit Utility Damage Report & Save PDF'}
          </span>
        </button>
      </form>

      {/* Big Mandatory Photo Pop-Up Modal */}
      {showMissingPhotoPopup && (
        <div className={reportStyles.popupOverlay}>
          <div className={reportStyles.popupCard}>
            <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl font-black text-red-700 uppercase">
                At Least One Picture Must Be Submitted
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                K.S. Trenchco requires at least one photo of the damaged utility, locate marks, or trench before a Damage Report can be submitted.
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <label className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition">
                <Camera className="w-5 h-5" />
                <span>Take Photo Now</span>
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

              <label className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition">
                <ImageIcon className="w-5 h-5 text-amber-400" />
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

              <button
                type="button"
                onClick={() => setShowMissingPhotoPopup(false)}
                className="w-full min-h-[42px] text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1"
              >
                <X className="w-4 h-4" />
                <span>Back to Form</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submitted Damage Reports + Job-Isolated Damage Photo Gallery Underneath */}
      <section className={reportStyles.formCard}>
        <h3 className={reportStyles.sectionHeading}>
          Submitted Damage Reports ({existingReports.length})
        </h3>

        {existingReports.length === 0 ? (
          <p className="text-xs text-slate-500">No Utility Damage Reports submitted on this job.</p>
        ) : (
          <div className="space-y-2.5">
            {existingReports.map((rep) => (
              <div
                key={rep.id}
                className="p-3.5 rounded-xl bg-red-50/60 border border-red-200 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                    {rep.report_date} • {rep.utility_damaged || 'Utility'} ({rep.utility_owner || 'Owner'})
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Cause: <strong>{rep.cause_code}</strong> • {(rep.photo_paths || []).length} photo(s) •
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

        {/* Job-Isolated Damage Photo Gallery */}
        <div className={reportStyles.sectionDivider}>
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Job Damage Photo Gallery ({damagePhotosGallery.length})
          </h4>
          {damagePhotosGallery.length === 0 ? (
            <p className="text-xs text-slate-400">No damage photos uploaded for this job yet.</p>
          ) : (
            <div className={reportStyles.galleryGrid}>
              {damagePhotosGallery.map((photo) => (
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
