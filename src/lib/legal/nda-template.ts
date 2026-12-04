export type DigitalNdaRecord = {
  version: "1.0";
  companyName: string;
  subSignerName: string;
  subSignedAt: string;
  subUserId: string;
  adminSignerName: string | null;
  adminSignedAt: string | null;
  adminUserId: string | null;
};

const DIGITAL_NDA_PREFIX = "digital-nda:";

export function isDigitalNdaPath(filePath: string | null | undefined): boolean {
  return Boolean(filePath && filePath.startsWith(DIGITAL_NDA_PREFIX));
}

export function serializeDigitalNda(record: DigitalNdaRecord): string {
  return `${DIGITAL_NDA_PREFIX}${encodeURIComponent(JSON.stringify(record))}`;
}

export function parseDigitalNda(filePath: string | null | undefined): DigitalNdaRecord | null {
  if (!isDigitalNdaPath(filePath) || !filePath) return null;
  try {
    const raw = decodeURIComponent(filePath.slice(DIGITAL_NDA_PREFIX.length));
    const parsed = JSON.parse(raw) as Partial<DigitalNdaRecord>;
    if (!parsed.subSignerName || !parsed.subSignedAt) return null;
    return {
      version: "1.0",
      companyName: parsed.companyName || parsed.subSignerName,
      subSignerName: parsed.subSignerName,
      subSignedAt: parsed.subSignedAt,
      subUserId: parsed.subUserId || "",
      adminSignerName: parsed.adminSignerName ?? null,
      adminSignedAt: parsed.adminSignedAt ?? null,
      adminUserId: parsed.adminUserId ?? null,
    };
  } catch {
    return null;
  }
}

export function formatWitnessDateParts(isoDate?: string | null): {
  dayOrdinal: string;
  month: string;
  year: string;
  fullFormatted: string;
} {
  const date = isoDate ? new Date(isoDate) : new Date();
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const day = validDate.getDate();
  const suffix =
    day % 10 === 1 && day !== 11
      ? "st"
      : day % 10 === 2 && day !== 12
      ? "nd"
      : day % 10 === 3 && day !== 13
      ? "rd"
      : "th";

  const month = validDate.toLocaleString("en-US", { month: "long" });
  const year = String(validDate.getFullYear());

  return {
    dayOrdinal: `${day}${suffix}`,
    month,
    year,
    fullFormatted: validDate.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
  };
}

export const NDA_LEGAL_TEXT = {
  title: "CONFIDENTIALITY AGREEMENT",
  recitals: [
    "WHEREAS Employee acknowledges that KS Trenchco's success is attributable largely to the ownership, use and development of certain valuable trade secrets, confidential and proprietary information (\"Confidential Information\"), and that the undersigned's employment with KS Trenchco involves access to and work with such information.",
    "WHEREAS, in the performance of the Employee's work for KS Trenchco, it will be necessary that KS Trenchco disclose and divulge certain Confidential Information to the Employee; and",
    "WHEREAS the Employee acknowledges and agrees that in order to protect legitimate interests of KS Trenchco, it is necessary for KS Trenchco to protect Confidential Information to be disclosed to the Employee and the Employee further acknowledges the necessity for this Confidentiality Agreement.",
  ],
  leadIn:
    "NOW, THEREFORE, in consideration of the premises, covenants and representations hereinafter set forth and other good and valuable consideration, the parties hereto agree as follows:",
  clauses: [
    "For the purposes of this Agreement, the term \"Confidential Information\" shall mean manufacturing processes and methods, know-how techniques, computer programs and machines, software, information regarding costs, purchasing, operating procedures and systems, price, customer lists, sales to customers or other customer data, information relating to future development such as research and development or future production and marketing and product information and any other like confidential materials.",
    "The Employee will protect and safeguard all Confidential Information, which s/he has received or may receive during his/her employment with KS Trenchco against unauthorized publication or disclosure.",
    "The Employee will not use any Confidential Information obtained during his/her employment except for such purposes as authorized by KS Trenchco.",
    "The Employee will return all of KS Trenchco's materials, including all documents, notes, programs, and data (including any copies thereof) in his/her possession at the time of his/her termination of employment with KS Trenchco.",
    "The parties agree that the Employee's breach of this Agreement would cause irreparable harm. Therefore, in addition to its other remedies at law and equity and under this Agreement, the parties agree that KS Trenchco is entitled to immediate injunctive relief, for a breach of any provisions of this Agreement by the Employee.",
    "The parties hereto have carefully read all the terms herein and agree that such restraints contained herein are necessary, reasonable, and proper in order to protect the business of KS Trenchco.",
    "This Agreement shall be governed and construed in accordance with the substantive laws of the state of North and South Carolina.",
    "It is the desire and intent of the Employee and KS Trenchco that the provisions of this Agreement shall be enforced to the fullest extent permitted by law. Accordingly, if any particular provision of this Agreement is determined to be invalid or unenforceable, such adjudication shall apply only with respect to the operation of that provision and all other provisions shall continue in full force and effect.",
    "This Confidentiality Agreement constitutes the entire agreement between the parties with respect to the subject matter hereof.",
  ],
} as const;
