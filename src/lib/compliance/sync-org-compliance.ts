import type { SupabaseClient } from "@supabase/supabase-js";

const REQUIRED_DOC_GROUPS: { key: string; matchTypes: string[] }[] = [
  { key: "W-9", matchTypes: ["W-9", "W9"] },
  { key: "COI", matchTypes: ["COI", "General Liability COI", "General_Liability_COI", "Insurance"] },
  { key: "License", matchTypes: ["License", "Trade License", "Trade_License"] },
  { key: "NDA", matchTypes: ["NDA", "Confidentiality Agreement"] },
];

export async function syncOrganizationCompliance(
  supabase: SupabaseClient,
  orgId: string
): Promise<{ isCompliant: boolean; missingOrUnapproved: string[] }> {
  const { data: docs, error } = await supabase
    .from("compliance_docs")
    .select("doc_type, status, expiration_date")
    .eq("org_id", orgId);

  if (error || !docs) {
    return { isCompliant: false, missingOrUnapproved: ["Unable to verify documents"] };
  }

  const today = new Date().toISOString().split("T")[0];
  const missingOrUnapproved: string[] = [];

  for (const group of REQUIRED_DOC_GROUPS) {
    const validDoc = docs.find((d) => {
      const matchesType = group.matchTypes.includes(d.doc_type);
      const isApproved = d.status === "Approved" || d.status === "Approved";
      const notExpired = !d.expiration_date || d.expiration_date >= today;
      return matchesType && isApproved && notExpired;
    });

    if (!validDoc) {
      missingOrUnapproved.push(group.key);
    }
  }

  const isCompliant = missingOrUnapproved.length === 0;

  await supabase
    .from("organizations")
    .update({
      is_compliant: isCompliant,
      status: isCompliant ? "Approved" : "Pending",
    })
    .eq("id", orgId);

  return { isCompliant, missingOrUnapproved };
}
