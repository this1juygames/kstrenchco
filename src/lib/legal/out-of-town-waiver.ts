export const OUT_OF_TOWN_WAIVER_TEXT = `OUT-OF-TOWN SUBCONTRACTOR PER DIEM, LODGING & TRAVEL EXPENSE WAIVER

By signing below on behalf of the assigned Subcontractor organization, Subcontractor acknowledges and agrees to the following terms for this K.S. Trenchco, LLC project assignment:

1. SOLE RESPONSIBILITY FOR TRAVEL & PER DIEM: Subcontractor is an independent contractor and is solely responsible for all out-of-town expenses incurred by its owners, employees, crews, and agents, including but not limited to daily per diem, meals, hotel/lodging accommodations, fuel, vehicle mileage, tolls, and travel time.

2. NO REIMBURSEMENT UNLESS APPROVED IN WRITING: Unless explicitly agreed to in a separate written Change Order signed by an authorized officer of K.S. Trenchco, LLC prior to mobilization, K.S. Trenchco, LLC shall have zero obligation to pay or reimburse any per diem, lodging, or travel charges.

3. INVOICE COMPLIANCE: Subcontractor agrees not to add unapproved per diem, lodging, or travel line items to invoices submitted for this Job Number.`;

export function resolve811Link(
  ticketUrl?: string | null,
  stateCode?: string | null
): {
  href: string;
  isDirectTicket: boolean;
  label: string;
  portalName: string;
} {
  const st = (stateCode || "SC").trim().toUpperCase();
  const portalMap: Record<string, { url: string; name: string }> = {
    SC: { url: "https://exactix.sc811.com", name: "SC811 Portal" },
    NC: { url: "https://www.nc811.org", name: "NC811 Portal" },
    GA: { url: "https://www.georgia811.com", name: "Georgia 811 Portal" },
    VA: { url: "https://va811.com", name: "VA811 Portal" },
    TN: { url: "https://www.tennessee811.com", name: "Tennessee 811 Portal" },
  };

  const fallback = portalMap[st] || {
    url: "https://call811.com/811-In-Your-State",
    name: "811 Portal Website",
  };

  const trimmed = (ticketUrl || "").trim();
  if (trimmed) {
    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    return {
      href: normalized,
      isDirectTicket: true,
      label: "View 811 Ticket",
      portalName: fallback.name,
    };
  }

  return {
    href: fallback.url,
    isDirectTicket: false,
    label: `Open ${fallback.name}`,
    portalName: fallback.name,
  };
}
