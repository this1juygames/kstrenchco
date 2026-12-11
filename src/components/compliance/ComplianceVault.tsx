"use client";

import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import NdaDocumentModal from "@/components/compliance/NdaDocumentModal";
import FilePreviewModal from "@/components/ui/FilePreviewModal";
import {
  isDigitalNdaPath,
  parseDigitalNda,
  serializeDigitalNda,
} from "@/lib/legal/nda-template";
import { Upload, Calendar, X, FileText, Image as ImageIcon, CheckCircle2 } from "lucide-react";

type ComplianceDoc = {
  id: string;
  org_id: string;
  doc_type: string;
  file_path: string;
  expiration_date: string | null;
  status: "Pending" | "Approved" | "Rejected" | "Expired" | string;
  rejection_reason?: string | null;
};

type RequiredDocConfig = {
  key: "W-9" | "COI" | "License" | "NDA";
  matchTypes: string[];
  title: string;
  description: string;
  requiresExpiration: boolean;
  isDigitalNda?: boolean;
};

const REQUIRED_DOCS: RequiredDocConfig[] = [
  {
    key: "W-9",
    matchTypes: ["W-9", "W9"],
    title: "IRS Form W-9",
    description: "Signed current-year Request for Taxpayer Identification Number.",
    requiresExpiration: false,
  },
  {
    key: "COI",
    matchTypes: ["COI", "General Liability COI", "General_Liability_COI", "Insurance"],
    title: "General Liability COI",
    description: "Certificate of Insurance naming K.S. Trenchco as Certificate Holder.",
    requiresExpiration: true,
  },
  {
    key: "License",
    matchTypes: ["License", "Trade License", "Trade_License"],
    title: "Contractor / Trade License",
    description: "Active state utility, excavation, or directional boring license.",
    requiresExpiration: true,
  },
  {
    key: "NDA",
    matchTypes: ["NDA", "Confidentiality Agreement"],
    title: "Confidentiality Agreement (NDA)",
    description: "Review and sign K.S. Trenchco, LLC's Confidentiality Agreement online.",
    requiresExpiration: false,
    isDigitalNda: true,
  },
];

export default function ComplianceVault({ orgId }: { orgId: string }) {
  const supabase = createClient();

  const [docs, setDocs] = useState<ComplianceDoc[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [defaultSignerName, setDefaultSignerName] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [previewingKey, setPreviewingKey] = useState<string | null>(null);
  const [expDates, setExpDates] = useState<Record<string, string>>({});

  // Staged Upload Modal State (allows picking file BEFORE entering date)
  const [stagedUpload, setStagedUpload] = useState<{
    config: RequiredDocConfig;
    file: File;
    localPreviewUrl: string | null;
    isImage: boolean;
  } | null>(null);
  const [modalExpDate, setModalExpDate] = useState("");
  const [modalDateWarning, setModalDateWarning] = useState<string | null>(null);

  // In-browser File Preview Modal State (prevents photos from auto-downloading)
  const [activePreview, setActivePreview] = useState<{
    url: string;
    title: string;
    filePath: string;
  } | null>(null);

  const [ndaModalMode, setNdaModalMode] = useState<"sign" | "view" | null>(null);
  const [submittingNda, setSubmittingNda] = useState(false);

  const fetchDocs = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);

    const [{ data, error }, { data: orgData }, { data: authData }] = await Promise.all([
      supabase.from("compliance_docs").select("*").eq("org_id", orgId),
      supabase.from("organizations").select("name").eq("id", orgId).maybeSingle(),
      supabase.auth.getUser(),
    ]);

    if (orgData?.name) {
      setCompanyName(orgData.name);
    }

    if (authData?.user) {
      const { data: profileData } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", authData.user.id)
        .maybeSingle();
      if (profileData?.full_name) {
        setDefaultSignerName(profileData.full_name);
      }
    }

    if (!error && data) {
      setDocs(data as ComplianceDoc[]);
      const initialDates: Record<string, string> = {};
      for (const req of REQUIRED_DOCS) {
        const found = (data as ComplianceDoc[]).find((d) => req.matchTypes.includes(d.doc_type));
        if (found?.expiration_date) {
          initialDates[req.key] = found.expiration_date;
        }
      }
      setExpDates((prev) => ({ ...initialDates, ...prev }));
    }
    setLoading(false);
  }, [orgId, supabase]);

  useEffect(() => {
    fetchDocs();
  }, [fetchDocs]);

  function getDocForConfig(config: RequiredDocConfig): ComplianceDoc | undefined {
    const matches = docs.filter((d) => config.matchTypes.includes(d.doc_type));
    return (
      matches.find((d) => d.status === "Approved") ||
      matches.find((d) => d.status === "Pending") ||
      matches[0]
    );
  }

  function isExpired(dateStr: string | null | undefined): boolean {
    if (!dateStr) return false;
    const today = new Date().toISOString().split("T")[0];
    return dateStr < today;
  }

  function isExpiringSoon(dateStr: string | null | undefined): boolean {
    if (!dateStr) return false;
    const today = new Date();
    const exp = new Date(dateStr + "T00:00:00");
    const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= 30;
  }

  const evaluated = REQUIRED_DOCS.map((req) => {
    const doc = getDocForConfig(req);
    const expired = doc ? isExpired(doc.expiration_date) : false;
    const expiringSoon = doc ? isExpiringSoon(doc.expiration_date) : false;
    const effectiveStatus = !doc ? "Missing" : expired ? "Expired" : doc.status;
    return { req, doc, effectiveStatus, expiringSoon };
  });

  const actionNeededItems = evaluated.filter((item) => item.effectiveStatus !== "Approved");
  const expiringSoonItems = evaluated.filter(
    (item) => item.effectiveStatus === "Approved" && item.expiringSoon
  );

  const healthState: "green" | "amber" | "red" =
    actionNeededItems.length > 0
      ? "red"
      : expiringSoonItems.length > 0
      ? "amber"
      : "green";

  // Step 1: User selects a file first -> opens centered Upload & Expiration Modal
  function handleFileSelected(config: RequiredDocConfig, file: File | undefined) {
    if (!file || !orgId) return;

    const isImg = file.type.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(file.name);
    const localUrl = isImg ? URL.createObjectURL(file) : null;

    setModalExpDate(expDates[config.key] || "");
    setModalDateWarning(null);
    setStagedUpload({
      config,
      file,
      localPreviewUrl: localUrl,
      isImage: isImg,
    });
  }

  function closeStagedModal() {
    if (stagedUpload?.localPreviewUrl) {
      URL.revokeObjectURL(stagedUpload.localPreviewUrl);
    }
    setStagedUpload(null);
    setModalDateWarning(null);
  }

  // Step 2: Confirm date & upload file
  async function handleConfirmStagedUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!stagedUpload || !orgId) return;

    const { config, file } = stagedUpload;
    const chosenExp = modalExpDate.trim() || null;

    if (config.requiresExpiration && !chosenExp) {
      const warn = `Please select the expiration date shown on your ${config.title} before finishing upload.`;
      setModalDateWarning(warn);
      triggerErrorPopup(warn, "Expiration Date Needed");
      return;
    }

    setUploadingKey(config.key);

    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
      const cleanKey = config.key.toLowerCase().replace(/[^a-z0-9]/g, "");
      const filePath = `${orgId}/${cleanKey}_${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("compliance-files")
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const existing = getDocForConfig(config);

      if (existing) {
        const { error: updateError } = await supabase
          .from("compliance_docs")
          .update({
            doc_type: config.key,
            file_path: filePath,
            expiration_date: chosenExp,
            status: "Pending",
            rejection_reason: "",
          })
          .eq("id", existing.id);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase.from("compliance_docs").insert({
          org_id: orgId,
          doc_type: config.key,
          file_path: filePath,
          expiration_date: chosenExp,
          status: "Pending",
          rejection_reason: "",
        });

        if (insertError) throw insertError;
      }

      if (chosenExp) {
        setExpDates((prev) => ({ ...prev, [config.key]: chosenExp }));
      }

      closeStagedModal();
      triggerSuccessPopup(
        `${config.title} uploaded and submitted to K.S. Trenchco for review.`,
        "Document Uploaded"
      );
      await fetchDocs();
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "message" in err && typeof err.message === "string"
          ? err.message
          : "Upload failed.";
      triggerErrorPopup(message, "Upload Failed");
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleNdaSignSubmit(typedSignerName: string) {
    if (!orgId) return;
    setSubmittingNda(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const serialized = serializeDigitalNda({
        version: "1.0",
        companyName: companyName || typedSignerName,
        subSignerName: typedSignerName,
        subSignedAt: new Date().toISOString(),
        subUserId: user?.id || "",
        adminSignerName: null,
        adminSignedAt: null,
        adminUserId: null,
      });

      const ndaConfig = REQUIRED_DOCS.find((d) => d.key === "NDA")!;
      const existing = getDocForConfig(ndaConfig);

      if (existing) {
        const { error: updateErr } = await supabase
          .from("compliance_docs")
          .update({
            doc_type: "NDA",
            file_path: serialized,
            status: "Pending",
            rejection_reason: "",
          })
          .eq("id", existing.id);
        if (updateErr) throw updateErr;
      } else {
        const { error: insertErr } = await supabase.from("compliance_docs").insert({
          org_id: orgId,
          doc_type: "NDA",
          file_path: serialized,
          status: "Pending",
          rejection_reason: "",
        });
        if (insertErr) throw insertErr;
      }

      setNdaModalMode(null);
      triggerSuccessPopup(
        "Confidentiality Agreement signed and submitted to K.S. Trenchco for countersignature.",
        "NDA Signed"
      );
      await fetchDocs();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "NDA submission failed.";
      triggerErrorPopup(message, "NDA Submission Failed");
    } finally {
      setSubmittingNda(false);
    }
  }

  async function handlePreview(config: RequiredDocConfig, filePath: string) {
    if (isDigitalNdaPath(filePath)) {
      setNdaModalMode("view");
      return;
    }

    setPreviewingKey(config.key);

    const { data, error } = await supabase.storage
      .from("compliance-files")
      .createSignedUrl(filePath, 300);

    setPreviewingKey(null);

    if (error || !data?.signedUrl) {
      triggerErrorPopup(
        "Could not generate a secure preview link. Please try again.",
        "Preview Unavailable"
      );
      return;
    }

    setActivePreview({
      url: data.signedUrl,
      title: config.title,
      filePath,
    });
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-6 text-slate-500 text-sm">
        Loading compliance vault...
      </div>
    );
  }

  const ndaDoc = docs.find((d) => ["NDA", "Confidentiality Agreement"].includes(d.doc_type));
  const parsedNda = parseDigitalNda(ndaDoc?.file_path);

  return (
    <section className="space-y-5">
      {healthState === "green" && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 sm:p-5">
          <span className="inline-block text-xs font-bold uppercase tracking-wider text-emerald-600">
            All Clear • Approved Subcontractor
          </span>
          <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
            All 4 compliance documents are approved and active.
          </h2>
          <p className="text-sm text-slate-600">
            You are cleared to bid on open K.S. Trenchco jobs and submit daily reports.
          </p>
        </div>
      )}

      {healthState === "amber" && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/40 p-4 sm:p-5">
          <span className="inline-block text-xs font-bold uppercase tracking-wider text-amber-700">
            Expiring Soon • Action Recommended
          </span>
          <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
            {expiringSoonItems.map((i) => i.req.title).join(", ")} expires within 30 days.
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Upload your renewed certificate before expiration to avoid a hold on bidding or payouts.
          </p>
        </div>
      )}

      {healthState === "red" && (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/40 p-4 sm:p-5">
          <span className="inline-block text-xs font-bold uppercase tracking-wider text-red-600">
            Action Required • Bidding &amp; Payouts Held
          </span>
          <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
            {actionNeededItems.length} required{" "}
            {actionNeededItems.length === 1 ? "document needs" : "documents need"} attention
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Needs approval:{" "}
            {actionNeededItems
              .map((i) => `${i.req.title} (${i.effectiveStatus})`)
              .join(" • ")}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {evaluated.map(({ req, doc, effectiveStatus, expiringSoon }) => {
          const badgeStyle =
            effectiveStatus === "Approved"
              ? expiringSoon
                ? "bg-amber-100 text-amber-800 border-amber-300"
                : "bg-emerald-100 text-emerald-800 border-emerald-300"
              : effectiveStatus === "Pending"
              ? "bg-sky-100 text-sky-800 border-sky-300"
              : "bg-red-100 text-red-800 border-red-300";

          return (
            <div
              key={req.key}
              className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">{req.title}</h3>
                  <span
                    className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border ${badgeStyle}`}
                  >
                    {effectiveStatus === "Pending" ? "Pending Review" : effectiveStatus}
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{req.description}</p>

                {effectiveStatus === "Rejected" && doc?.rejection_reason && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                    <span className="font-semibold text-red-900 block mb-0.5">Admin Note:</span>
                    {doc.rejection_reason}
                  </div>
                )}

                {req.requiresExpiration && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Expiration Date{" "}
                      <span className="text-slate-400 font-normal">(or set during upload)</span>
                    </label>
                    <input
                      type="date"
                      value={expDates[req.key] || ""}
                      onChange={(e) =>
                        setExpDates((prev) => ({ ...prev, [req.key]: e.target.value }))
                      }
                      className="w-full min-h-[44px] rounded-xl bg-slate-50 border border-slate-300 px-3 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                {doc?.file_path && (
                  <button
                    type="button"
                    onClick={() => handlePreview(req, doc.file_path)}
                    disabled={previewingKey === req.key}
                    className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-medium transition"
                  >
                    {previewingKey === req.key
                      ? "Opening Viewer..."
                      : req.isDigitalNda
                      ? "View Signed NDA"
                      : "View Uploaded File"}
                  </button>
                )}

                {req.isDigitalNda ? (
                  <button
                    type="button"
                    onClick={() => setNdaModalMode("sign")}
                    className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
                  >
                    {doc ? "Re-Sign Confidentiality Agreement" : "Review & Sign NDA"}
                  </button>
                ) : (
                  <label className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition">
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingKey === req.key
                        ? "Uploading..."
                        : doc
                        ? "Replace Document"
                        : "Select PDF / Photo"}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      disabled={uploadingKey === req.key}
                      onChange={(e) => {
                        handleFileSelected(req, e.target.files?.[0]);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* CENTERED UPLOAD & EXPIRATION DATE CONFIRMATION MODAL */}
      {stagedUpload && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={closeStagedModal}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
                  Document Upload
                </span>
                <h3 className="text-base font-extrabold">{stagedUpload.config.title}</h3>
              </div>
              <button
                type="button"
                onClick={closeStagedModal}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 hover:bg-red-600 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmStagedUpload} className="p-5 space-y-4">
              {/* Selected File Card / Thumbnail */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center gap-2.5">
                  {stagedUpload.isImage ? (
                    <ImageIcon className="w-5 h-5 text-blue-600 shrink-0" />
                  ) : (
                    <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      {stagedUpload.file.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {(stagedUpload.file.size / 1024).toFixed(0)} KB • Ready to submit
                    </p>
                  </div>
                </div>

                {stagedUpload.isImage && stagedUpload.localPreviewUrl && (
                  <img
                    src={stagedUpload.localPreviewUrl}
                    alt="Selected document preview"
                    className="w-full max-h-44 object-contain rounded-lg border border-slate-200 bg-white"
                  />
                )}
              </div>

              {stagedUpload.config.requiresExpiration && (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    <span>Enter Document Expiration Date *</span>
                  </label>
                  <input
                    type="date"
                    value={modalExpDate}
                    onChange={(e) => {
                      setModalExpDate(e.target.value);
                      setModalDateWarning(null);
                    }}
                    className="w-full min-h-[46px] rounded-xl bg-slate-50 border border-slate-300 px-3.5 text-sm font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                  {modalDateWarning && (
                    <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {modalDateWarning}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeStagedModal}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingKey === stagedUpload.config.key}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {uploadingKey === stagedUpload.config.key
                      ? "Uploading..."
                      : "Confirm & Upload"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IN-BROWSER PHOTO & PDF VIEWER MODAL */}
      <FilePreviewModal
        open={activePreview !== null}
        url={activePreview?.url || null}
        title={activePreview?.title || "Document Preview"}
        filePath={activePreview?.filePath || null}
        onClose={() => setActivePreview(null)}
      />

      <NdaDocumentModal
        open={ndaModalMode !== null}
        mode={ndaModalMode || "sign"}
        companyName={companyName}
        defaultSignerName={defaultSignerName}
        existingRecord={parsedNda}
        submitting={submittingNda}
        onClose={() => setNdaModalMode(null)}
        onSubmitSign={handleNdaSignSubmit}
      />
    </section>
  );
}
