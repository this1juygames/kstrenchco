"use client";

import { triggerSuccessPopup, triggerErrorPopup } from "@/components/ui/FeedbackPopupProvider";
import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import NdaDocumentModal from "@/components/compliance/NdaDocumentModal";
import {
  isDigitalNdaPath,
  parseDigitalNda,
  serializeDigitalNda,
} from "@/lib/legal/nda-template";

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
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(
    null
  );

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
    return matches.find((d) => d.status === "Approved") || matches.find((d) => d.status === "Pending") || matches[0];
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

  async function handleUpload(config: RequiredDocConfig, file: File | undefined) {
    if (!file || !orgId) return;
    setFeedback(null);

    const chosenExp = expDates[config.key] || null;
    if (config.requiresExpiration && !chosenExp) {
      const msg = `Please enter the expiration date for ${config.title} before uploading.`;
      setFeedback({ type: "error", text: msg });
      triggerErrorPopup(msg, "Missing Expiration Date");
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

      const okMsg = `${config.title} uploaded and sent to K.S. Trenchco for review.`;
      setFeedback({ type: "success", text: okMsg });
      triggerSuccessPopup(okMsg, "Document Uploaded");
      await fetchDocs();
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "message" in err && typeof err.message === "string"
          ? err.message
          : "Upload failed.";
      setFeedback({ type: "error", text: message });
      triggerErrorPopup(message, "Upload Failed");
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleNdaSignSubmit(typedSignerName: string) {
    if (!orgId) return;
    setSubmittingNda(true);
    setFeedback(null);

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
      const ndaMsg = "Confidentiality Agreement signed and submitted to K.S. Trenchco for countersignature.";
      setFeedback({ type: "success", text: ndaMsg });
      triggerSuccessPopup(ndaMsg, "NDA Signed");
      await fetchDocs();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "NDA submission failed.";
      setFeedback({ type: "error", text: message });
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
    setFeedback(null);

    const { data, error } = await supabase.storage
      .from("compliance-files")
      .createSignedUrl(filePath, 60);

    setPreviewingKey(null);

    if (error || !data?.signedUrl) {
      const prevErr = "Could not generate a secure preview link. Please try again.";
      setFeedback({ type: "error", text: prevErr });
      triggerErrorPopup(prevErr, "Preview Unavailable");
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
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
            Action Required • Bidding & Payouts Held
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

      {feedback && (
        <div
          className={`rounded-xl p-3.5 text-sm border ${
            feedback.type === "error"
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-emerald-50 border-emerald-200 text-emerald-700"
          }`}
        >
          {feedback.text}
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
                      Expiration Date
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
                      ? "Loading Preview..."
                      : req.isDigitalNda
                      ? "View Signed NDA"
                      : "Preview Uploaded File"}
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
                  <label className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center cursor-pointer transition">
                    {uploadingKey === req.key
                      ? "Uploading..."
                      : doc
                      ? "Replace Document"
                      : "Upload PDF / Photo"}
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      disabled={uploadingKey === req.key}
                      onChange={(e) => {
                        handleUpload(req, e.target.files?.[0]);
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
