"use client";

import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import NdaDocumentModal from "@/components/compliance/NdaDocumentModal";
import FilePreviewModal from "@/components/ui/FilePreviewModal";
import {
  isDigitalNdaPath,
  parseDigitalNda,
  serializeDigitalNda,
} from "@/lib/legal/nda-template";
import {
  getSubmittedComplianceSummary,
  pickBestDocForGroup,
  type ComplianceSubmissionSummary,
} from "@/lib/compliance/submission-status";
import {
  Upload,
  Calendar,
  X,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Eye,
  FileSignature,
} from "lucide-react";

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

type ComplianceVaultProps = {
  orgId: string;
  mode?: "dashboard" | "onboarding";
  onSubmissionChange?: (summary: ComplianceSubmissionSummary) => void;
};

export default function ComplianceVault({
  orgId,
  mode = "dashboard",
  onSubmissionChange,
}: ComplianceVaultProps) {
  const supabase = useMemo(() => createClient(), []);
  const onSubmissionChangeRef = useRef(onSubmissionChange);
  useEffect(() => {
    onSubmissionChangeRef.current = onSubmissionChange;
  }, [onSubmissionChange]);

  const [docs, setDocs] = useState<ComplianceDoc[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [defaultSignerName, setDefaultSignerName] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [previewingKey, setPreviewingKey] = useState<string | null>(null);
  const [expDates, setExpDates] = useState<Record<string, string>>({});

  const [stagedUpload, setStagedUpload] = useState<{
    config: RequiredDocConfig;
    file: File;
    localPreviewUrl: string | null;
    isImage: boolean;
  } | null>(null);
  const [modalExpDate, setModalExpDate] = useState("");
  const [modalDateWarning, setModalDateWarning] = useState<string | null>(null);

  const [activePreview, setActivePreview] = useState<{
    url: string;
    title: string;
    filePath: string;
  } | null>(null);

  const [ndaModalMode, setNdaModalMode] = useState<"sign" | "view" | null>(null);
  const [submittingNda, setSubmittingNda] = useState(false);

  const [clickedId, setClickedId] = useState<string | null>(null);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    };
  }, []);

  function flashClick(id: string) {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    setClickedId(id);
    clickTimerRef.current = setTimeout(() => setClickedId(null), 220);
  }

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
        const found = pickBestDocForGroup(data as ComplianceDoc[], req.matchTypes);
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

  const submissionSummary = useMemo(
    () => getSubmittedComplianceSummary(docs),
    [docs]
  );

  useEffect(() => {
    if (!loading) {
      onSubmissionChangeRef.current?.(submissionSummary);
    }
  }, [loading, submissionSummary]);

  function getDocForConfig(config: RequiredDocConfig): ComplianceDoc | undefined {
    return pickBestDocForGroup(docs, config.matchTypes);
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
    const effectiveStatus = !doc
      ? "Missing"
      : mode === "dashboard" && expired
      ? "Expired"
      : doc.status;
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
        `${config.title} uploaded and ready for K.S. Trenchco review.`,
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
        "Confidentiality Agreement signed and attached to your application.",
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
      <div className="rounded-2xl bg-[rgb(255,255,255)] border border-[#fffb00] shadow-[0_8px_30px_rgba(30,58,95,0.08)] p-6 text-[#1E3A5F] font-semibold text-sm">
        Loading compliance vault...
      </div>
    );
  }

  const ndaDoc = getDocForConfig(REQUIRED_DOCS.find((d) => d.key === "NDA")!);
  const parsedNda = parseDigitalNda(ndaDoc?.file_path);

  return (
    <section className="space-y-4">
      {mode === "onboarding" ? (
        submissionSummary.rejectedKeys.length > 0 ? (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-4 sm:p-5 space-y-1">
            <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-red-700">
              Replacement Needed
            </span>
            <h2 className="text-base sm:text-lg font-extrabold text-red-900">
              Please re-upload: {submissionSummary.rejectedKeys.join(", ")}
            </h2>
            <p className="text-xs sm:text-sm text-red-800">
              Check the admin note on the flagged card(s) below, upload the updated file, and submit again.
            </p>
          </div>
        ) : submissionSummary.allSubmitted ? (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 sm:p-5 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              All 4 Documents Uploaded ({submissionSummary.submittedCount}/{submissionSummary.totalCount})
            </span>
            <h2 className="text-base sm:text-lg font-extrabold text-emerald-950">
              Ready to submit your application for review
            </h2>
            <p className="text-xs sm:text-sm text-emerald-900">
              Your W-9, COI, Trade License, and signed NDA are attached. Click &ldquo;Submit Application for Review&rdquo; below to finish.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F2F6FA] border border-[#D6E2EE] p-4 sm:p-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-[#1560BD]">
                  Submission Progress
                </span>
                <h2 className="text-base font-extrabold text-[#1E3A5F]">
                  {submissionSummary.submittedCount} of {submissionSummary.totalCount} required documents uploaded
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full bg-white border border-[#D6E2EE] text-xs font-extrabold text-[#1560BD]">
                Remaining: {submissionSummary.missingKeys.join(", ")}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#DCE6F2] overflow-hidden">
              <div
                className="h-full bg-[#1560BD] transition-all duration-300"
                style={{
                  width: `${(submissionSummary.submittedCount / submissionSummary.totalCount) * 100}%`,
                }}
              />
            </div>
          </div>
        )
      ) : (
        <>
          {healthState === "green" && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 sm:p-5">
              <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                All Clear • Approved Subcontractor
              </span>
              <h2 className="text-lg font-extrabold text-[#1E3A5F] mt-0.5">
                All 4 compliance documents are approved and active.
              </h2>
              <p className="text-sm text-[#1E3A5F]/80">
                You are cleared to bid on open K.S. Trenchco jobs and submit daily reports.
              </p>
            </div>
          )}

          {healthState === "amber" && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 sm:p-5">
              <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-amber-800">
                Expiring Soon • Action Recommended
              </span>
              <h2 className="text-lg font-extrabold text-[#1E3A5F] mt-0.5">
                {expiringSoonItems.map((i) => i.req.title).join(", ")} expires within 30 days.
              </h2>
              <p className="text-sm text-[#1E3A5F]/80 mt-0.5">
                Upload your renewed certificate before expiration to avoid a hold on bidding or payouts.
              </p>
            </div>
          )}

          {healthState === "red" && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 sm:p-5">
              <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-red-700">
                Action Required • Bidding &amp; Payouts Held
              </span>
              <h2 className="text-lg font-extrabold text-[#1E3A5F] mt-0.5">
                {actionNeededItems.length} required{" "}
                {actionNeededItems.length === 1 ? "document needs" : "documents need"} attention
              </h2>
              <p className="text-sm text-[#1E3A5F]/80 mt-0.5">
                Needs approval:{" "}
                {actionNeededItems
                  .map((i) => `${i.req.title} (${i.effectiveStatus})`)
                  .join(" • ")}
              </p>
            </div>
          )}
        </>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {evaluated.map(({ req, doc, effectiveStatus, expiringSoon }) => {
          const badgeStyle =
            effectiveStatus === "Approved"
              ? expiringSoon
                ? "bg-amber-100 text-amber-800 border-amber-300"
                : "bg-emerald-100 text-emerald-800 border-emerald-300"
              : effectiveStatus === "Pending"
              ? "bg-[#E6F0FC] text-[#1560BD] border-[#B8D2F2]"
              : "bg-red-100 text-red-800 border-red-200";

          const statusLabel =
            effectiveStatus === "Pending"
              ? mode === "onboarding"
                ? "Uploaded"
                : "Pending Review"
              : effectiveStatus;

          return (
            <div
              key={req.key}
              className="rounded-2xl bg-[rgb(255,255,255)] border border-[#fffb00] shadow-[0_6px_22px_rgba(30,58,95,0.07)] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#1560BD] leading-snug">
                    {req.title}
                  </h3>
                  <span
                    className={`shrink-0 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badgeStyle}`}
                  >
                    {statusLabel}
                  </span>
                </div>

                <p className="text-xs text-[#1E3A5F]/80 leading-relaxed">{req.description}</p>

                {effectiveStatus === "Rejected" && doc?.rejection_reason && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                    <span className="font-bold text-red-900 block mb-0.5">Admin Note:</span>
                    {doc.rejection_reason}
                  </div>
                )}

                {req.requiresExpiration && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wide text-[#1E3A5F] mb-1">
                      Expiration Date{" "}
                      <span className="text-[#1E3A5F]/50 normal-case font-normal">
                        (or set on upload)
                      </span>
                    </label>
                    <input
                      type="date"
                      value={expDates[req.key] || ""}
                      onChange={(e) =>
                        setExpDates((prev) => ({ ...prev, [req.key]: e.target.value }))
                      }
                      className="w-full min-h-[42px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] px-3 text-xs font-semibold text-[#1E3A5F] focus:outline-none focus:border-[#1560BD] focus:bg-white"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-[#E6EEF6]">
                {doc?.file_path && (
                  <button
                    type="button"
                    onClick={() => {
                      flashClick(`preview-${req.key}`);
                      handlePreview(req, doc.file_path);
                    }}
                    disabled={previewingKey === req.key}
                    className={`w-full min-h-[40px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer ${
                      clickedId === `preview-${req.key}`
                        ? "bg-emerald-500 border-emerald-600 text-white scale-[0.98]"
                        : "bg-[#F2F6FA] hover:bg-[#E6EEF6] border-[#D6E2EE] text-[#1560BD]"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>
                      {previewingKey === req.key
                        ? "Opening Viewer..."
                        : req.isDigitalNda
                        ? "View Signed NDA"
                        : "View Uploaded File"}
                    </span>
                  </button>
                )}

                {req.isDigitalNda ? (
                  <button
                    type="button"
                    onClick={() => {
                      flashClick(`sign-${req.key}`);
                      setNdaModalMode("sign");
                    }}
                    className={`w-full min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer ${
                      clickedId === `sign-${req.key}`
                        ? "bg-emerald-500 text-white scale-[0.98]"
                        : "bg-[#1560BD] hover:bg-[#10468C] text-white shadow-xs"
                    }`}
                  >
                    <FileSignature className="w-4 h-4" />
                    <span>
                      {doc ? "Re-Sign Confidentiality Agreement" : "Review & Sign NDA"}
                    </span>
                  </button>
                ) : (
                  <label
                    onClick={() => flashClick(`upload-${req.key}`)}
                    className={`w-full min-h-[44px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all duration-150 ${
                      clickedId === `upload-${req.key}`
                        ? "bg-emerald-500 text-white scale-[0.98]"
                        : "bg-[#1560BD] hover:bg-[#10468C] text-white shadow-xs"
                    }`}
                  >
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

      {/* Upload & Expiration Confirmation Modal */}
      {stagedUpload && (
        <div
          className="fixed inset-0 z-50 bg-[#1E3A5F]/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={closeStagedModal}
        >
          <div
            className="w-full max-w-md bg-[rgb(255,255,255)] rounded-2xl border border-[#fffb00] shadow-[0_12px_40px_rgba(30,58,95,0.2)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#1560BD] text-white flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                  Document Upload
                </span>
                <h3 className="text-base font-extrabold">{stagedUpload.config.title}</h3>
              </div>
              <button
                type="button"
                onClick={closeStagedModal}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#10468C] hover:bg-red-600 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmStagedUpload} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] space-y-2.5">
                <div className="flex items-center gap-2.5">
                  {stagedUpload.isImage ? (
                    <ImageIcon className="w-5 h-5 text-[#1560BD] shrink-0" />
                  ) : (
                    <FileText className="w-5 h-5 text-[#1560BD] shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-[#1E3A5F] truncate">
                      {stagedUpload.file.name}
                    </p>
                    <p className="text-[11px] text-[#1E3A5F]/65">
                      {(stagedUpload.file.size / 1024).toFixed(0)} KB • Ready to upload
                    </p>
                  </div>
                </div>

                {stagedUpload.isImage && stagedUpload.localPreviewUrl && (
                  <img
                    src={stagedUpload.localPreviewUrl}
                    alt="Selected document preview"
                    className="w-full max-h-44 object-contain rounded-lg border border-[#D6E2EE] bg-white"
                  />
                )}
              </div>

              {stagedUpload.config.requiresExpiration && (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E3A5F]">
                    <Calendar className="w-3.5 h-3.5 text-[#1560BD]" />
                    <span>Enter Document Expiration Date *</span>
                  </label>
                  <input
                    type="date"
                    value={modalExpDate}
                    onChange={(e) => {
                      setModalExpDate(e.target.value);
                      setModalDateWarning(null);
                    }}
                    className="w-full min-h-[46px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] px-3.5 text-sm font-semibold text-[#1E3A5F] focus:outline-none focus:border-[#1560BD] focus:bg-white"
                  />
                  {modalDateWarning && (
                    <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {modalDateWarning}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeStagedModal}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D6E2EE] bg-[#F2F6FA] hover:bg-[#E6EEF6] text-xs font-bold text-[#1560BD] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingKey === stagedUpload.config.key}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#1560BD] hover:bg-[#10468C] disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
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
