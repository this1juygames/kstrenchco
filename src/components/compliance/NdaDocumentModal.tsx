"use client";

import { useState, useEffect } from "react";
import {
  DigitalNdaRecord,
  NDA_LEGAL_TEXT,
  formatWitnessDateParts,
} from "@/lib/legal/nda-template";

type NdaDocumentSheetProps = {
  companyName: string;
  subSignerName: string;
  subSignedAt?: string | null;
  adminSignerName?: string | null;
  adminSignedAt?: string | null;
};

export function NdaDocumentSheet({
  companyName,
  subSignerName,
  subSignedAt,
  adminSignerName,
  adminSignedAt,
}: NdaDocumentSheetProps) {
  const dateParts = formatWitnessDateParts(subSignedAt);
  const displayParty = companyName.trim() || subSignerName.trim() || "Subcontractor / Contractor";
  const subTime = subSignedAt ? formatWitnessDateParts(subSignedAt).fullFormatted : null;
  const adminTime = adminSignedAt ? formatWitnessDateParts(adminSignedAt).fullFormatted : null;

  return (
    <article className="rounded-xl bg-white text-slate-900 border border-slate-300 shadow-sm p-5 sm:p-8 space-y-5 text-xs sm:text-sm leading-relaxed print:border-0 print:shadow-none print:p-0">
      <header className="text-center border-b border-slate-200 pb-4">
        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
          K.S. Trenchco, LLC
        </p>
        <h2 className="text-base sm:text-lg font-extrabold tracking-wide text-slate-950 mt-0.5">
          {NDA_LEGAL_TEXT.title}
        </h2>
      </header>

      <p>
        This Confidentiality Agreement is made by and between{" "}
        <strong className="font-bold text-slate-950">KS Trenchco, LLC</strong>{" "}
        (&ldquo;KS Trenchco&rdquo;) and{" "}
        <span className="inline-block font-bold text-blue-950 border-b border-slate-400 px-1.5 break-words">
          {displayParty}
        </span>{" "}
        (&ldquo;Employee&rdquo;).
      </p>

      <div className="space-y-3">
        <p className="text-center font-bold tracking-widest text-slate-800 text-xs">
          WITNESSETH
        </p>
        {NDA_LEGAL_TEXT.recitals.map((recital, idx) => (
          <p key={idx}>{recital}</p>
        ))}
        <p>{NDA_LEGAL_TEXT.leadIn}</p>
      </div>

      <ol className="list-decimal pl-5 space-y-3">
        {NDA_LEGAL_TEXT.clauses.map((clause, idx) => (
          <li key={idx} className="pl-1">
            {clause}
          </li>
        ))}
      </ol>

      <p className="pt-2">
        IN WITNESS WHEREOF, the parties hereto have duly executed this Agreement, this the{" "}
        <strong className="underline decoration-slate-400 underline-offset-4">
          {dateParts.dayOrdinal}
        </strong>{" "}
        day of{" "}
        <strong className="underline decoration-slate-400 underline-offset-4">
          {dateParts.month}
        </strong>
        ,{" "}
        <strong className="underline decoration-slate-400 underline-offset-4">
          {dateParts.year}
        </strong>
        .
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
        {/* Subcontractor / Employee Signature Block */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            EMPLOYEE / SUBCONTRACTOR
          </p>
          <div className="min-h-[54px] border-b-2 border-slate-800 flex items-end pb-1.5 px-1">
            {subSignerName.trim() ? (
              <span
                style={{ fontFamily: "var(--font-signature), cursive" }}
                className="text-2xl sm:text-3xl text-slate-950 leading-none break-words"
              >
                {subSignerName.trim()}
              </span>
            ) : (
              <span className="text-xs italic text-slate-400">
                Type your full legal name below to preview signature
              </span>
            )}
          </div>
          <p className="text-xs font-semibold text-slate-800 break-words">
            {subSignerName.trim() || "Authorized Signer"}
            {companyName.trim() && companyName.trim() !== subSignerName.trim()
              ? ` • ${companyName.trim()}`
              : ""}
          </p>
          <p className="text-[11px] text-slate-500">
            {subTime ? `Electronically signed ${subTime}` : "Pending signature"}
          </p>
        </div>

        {/* K.S. Trenchco Countersignature Block */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            KS Trenchco, LLC
          </p>
          <div className="min-h-[54px] border-b-2 border-slate-800 flex items-end gap-2 pb-1.5 px-1">
            <span className="text-xs font-bold text-slate-600 shrink-0">By:</span>
            {adminSignerName ? (
              <span
                style={{ fontFamily: "var(--font-signature), cursive" }}
                className="text-2xl sm:text-3xl text-slate-950 leading-none break-words"
              >
                {adminSignerName}
              </span>
            ) : (
              <span className="text-xs italic text-slate-400">
                Countersigned upon K.S. Trenchco review
              </span>
            )}
          </div>
          <p className="text-xs font-semibold text-slate-800">
            {adminSignerName ? `${adminSignerName} • Authorized Officer` : "K.S. Trenchco, LLC"}
          </p>
          <p className="text-[11px] text-slate-500">
            {adminTime
              ? `Countersigned ${adminTime}`
              : "Awaiting countersignature"}
          </p>
        </div>
      </div>
    </article>
  );
}

type NdaDocumentModalProps = {
  open: boolean;
  mode: "sign" | "view";
  companyName: string;
  defaultSignerName?: string;
  existingRecord?: DigitalNdaRecord | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmitSign?: (signerName: string) => Promise<void> | void;
};

export default function NdaDocumentModal({
  open,
  mode,
  companyName,
  defaultSignerName = "",
  existingRecord = null,
  submitting = false,
  onClose,
  onSubmitSign,
}: NdaDocumentModalProps) {
  const [signerName, setSignerName] = useState(defaultSignerName);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (open) {
      setSignerName(existingRecord?.subSignerName || defaultSignerName || "");
      setAgreed(false);
    }
  }, [open, defaultSignerName, existingRecord]);

  if (!open) return null;

  const isViewOnly = mode === "view" && Boolean(existingRecord);

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!signerName.trim() || !agreed || !onSubmitSign) return;
    await onSubmitSign(signerName.trim());
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-700 rounded-2xl p-4 sm:p-6 space-y-4 my-auto text-slate-100 shadow-2xl print:bg-white print:border-0 print:shadow-none print:p-0 print:max-w-none">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3 print:hidden">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
              {isViewOnly ? "Executed Compliance Record" : "Digital Subcontractor Agreement"}
            </p>
            <h3 className="text-lg sm:text-xl font-bold text-white">
              K.S. Trenchco Confidentiality Agreement
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {isViewOnly && (
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[38px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition"
              >
                Print / Save PDF
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
            >
              Close ✕
            </button>
          </div>
        </div>

        <div className="max-h-[58vh] overflow-y-auto pr-0.5 print:max-h-none print:overflow-visible">
          <NdaDocumentSheet
            companyName={existingRecord?.companyName || companyName}
            subSignerName={isViewOnly ? existingRecord!.subSignerName : signerName}
            subSignedAt={isViewOnly ? existingRecord!.subSignedAt : new Date().toISOString()}
            adminSignerName={existingRecord?.adminSignerName ?? null}
            adminSignedAt={existingRecord?.adminSignedAt ?? null}
          />
        </div>

        {!isViewOnly && (
          <form onSubmit={handleFormSubmit} className="space-y-3.5 pt-1 print:hidden">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Type Full Legal Name (Generates your auto-cursive signature above)
              </label>
              <input
                type="text"
                required
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="John A. Miller"
                className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                required
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-400"
              />
              <span>
                I confirm that I am authorized to execute this Confidentiality Agreement on behalf
                of <strong className="text-white">{companyName || "my company"}</strong> and agree
                that my typed electronic signature is legally binding.
              </span>
            </label>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="submit"
                disabled={submitting || !signerName.trim() || !agreed}
                className="flex-1 min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition"
              >
                {submitting ? "Submitting Agreement..." : "Adopt Signature & Submit NDA"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
