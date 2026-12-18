export type ComplianceDocSummaryInput = {
  id?: string;
  doc_type: string;
  status: string;
  expiration_date?: string | null;
};

export type RequiredComplianceGroup = {
  key: "W-9" | "COI" | "License" | "NDA";
  label: string;
  matchTypes: string[];
  requiresExpiration: boolean;
  isDigitalNda?: boolean;
};

export const REQUIRED_COMPLIANCE_GROUPS: RequiredComplianceGroup[] = [
  {
    key: "W-9",
    label: "IRS Form W-9",
    matchTypes: ["W-9", "W9"],
    requiresExpiration: false,
  },
  {
    key: "COI",
    label: "General Liability COI",
    matchTypes: [
      "COI",
      "General Liability COI",
      "General_Liability_COI",
      "Insurance",
    ],
    requiresExpiration: true,
  },
  {
    key: "License",
    label: "Contractor / Trade License",
    matchTypes: ["License", "Trade License", "Trade_License"],
    requiresExpiration: true,
  },
  {
    key: "NDA",
    label: "Confidentiality Agreement (NDA)",
    matchTypes: ["NDA", "Confidentiality Agreement"],
    requiresExpiration: false,
    isDigitalNda: true,
  },
];

export type ComplianceSubmissionSummary = {
  submittedCount: number;
  approvedCount: number;
  totalCount: number;
  missingKeys: string[];
  rejectedKeys: string[];
  allSubmitted: boolean;
  allApproved: boolean;
};

export function pickBestDocForGroup<T extends ComplianceDocSummaryInput>(
  docs: T[],
  matchTypes: string[]
): T | undefined {
  const matches = docs.filter((d) => matchTypes.includes(d.doc_type));
  return (
    matches.find((d) => d.status === "Approved") ||
    matches.find((d) => d.status === "Pending") ||
    matches[0]
  );
}

export function getSubmittedComplianceSummary(
  docs: ComplianceDocSummaryInput[]
): ComplianceSubmissionSummary {
  let submittedCount = 0;
  let approvedCount = 0;
  const missingKeys: string[] = [];
  const rejectedKeys: string[] = [];

  for (const group of REQUIRED_COMPLIANCE_GROUPS) {
    const doc = pickBestDocForGroup(docs, group.matchTypes);
    if (!doc) {
      missingKeys.push(group.key);
      continue;
    }
    if (doc.status === "Approved") {
      submittedCount += 1;
      approvedCount += 1;
    } else if (doc.status === "Pending") {
      submittedCount += 1;
    } else {
      missingKeys.push(group.key);
      if (doc.status === "Rejected") {
        rejectedKeys.push(group.key);
      }
    }
  }

  const totalCount = REQUIRED_COMPLIANCE_GROUPS.length;
  return {
    submittedCount,
    approvedCount,
    totalCount,
    missingKeys,
    rejectedKeys,
    allSubmitted: missingKeys.length === 0,
    allApproved: approvedCount === totalCount,
  };
}
