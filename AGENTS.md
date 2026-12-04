# K.S. Trenchco Portal — Front-End & Architecture Guardrails

## Protected Backend & Data Contracts (DO NOT MODIFY DURING UI STYLING)
- **Database Tables & Columns:** Never rename, drop, or alter Supabase queries for `organizations`, `profiles`, `compliance_docs`, `jobs`, `job_bids`, or `invoices`.
- **Storage Buckets:** Uploaded W-9, COI, and License files live in the private `compliance-files` bucket. Do not alter bucket names or signed-URL logic.
- **Digital NDA Serialization:** Digital NDAs are stored in `compliance_docs.file_path` using the `digital-nda:` prefix via `src/lib/legal/nda-template.ts`. Do not replace this with binary PDF generation.
- **Legal Wording Lock:** `NDA_LEGAL_TEXT` in `src/lib/legal/nda-template.ts` is verbatim from K.S. Trenchco, LLC's official Confidentiality Agreement. Never paraphrase or edit the legal clauses when restyling UI components.
- **Role-Based Access & Permissions:**
  - Public job board browsing requires no login; bidding, profile management, and compliance uploads require an authenticated subcontractor account.
  - Job posting and admin approvals/countersignatures are restricted to authorized admin roles (`Kathy`, `Will`, `Kyle` / `Admin` / `Internal_Admin`).

## Front-End Styling & UX Standards
- **Mobile-First:** Design every layout for 375px viewports first, scaling cleanly to desktop (`sm:`, `md:`, `lg:`, `xl:`). All interactive buttons and inputs must keep a minimum `44px` touch target (`min-h-[44px]`).
- **Component Separation:** Keep business logic and Supabase calls inside hooks/services/handlers while keeping visual Tailwind classes modular and easy to re-theme globally.
- **Signature Typography:** Electronic signatures use `font-family: var(--font-signature), cursive` configured in `src/app/layout.tsx`.
