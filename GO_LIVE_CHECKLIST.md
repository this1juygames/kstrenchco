# K.S. Trencho Portal — Go-Live Checklist

## 1. Switch Auth From Testing to Production
- [ ] **Re-enable Email Verification:** In **Supabase Dashboard -> Authentication -> Providers -> Email**, toggle **Confirm email** back **ON** and save.
- [ ] **Connect Custom SMTP (Resend):** Configure custom domain SMTP in Supabase Auth settings so subcontractor invites, verifications, and password resets do not hit Supabase's hourly rate limit.

## 2. Clean Up Test Accounts & Sample Data
- [ ] **Delete Test Users:** Remove `sub2@test.com` and any temporary test logins in **Supabase Dashboard -> Authentication -> Users**.
- [ ] **Purge Dummy Records:** Delete test rows in `organizations`, `jobs`, `job_bids`, `job_messages`, `compliance_docs`, and `invoices`, plus any test files in the `compliance-files` and `job-media` storage buckets.

## 3. Production Environment & Remaining Build Items
- [ ] **Verify Vercel Environment Variables:** Confirm `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are set in Vercel before pointing the live domain.
- [ ] **Compliance Vault Fixes (Queued):** Resolve `compliance_docs` `400` insert mismatch and `/api/pdfs/nda` `500` error before live subcontractor document uploads.
- [ ] **Client Sign-Off Items (Queued):** Confirm Active Job Workspace (`/dashboard/jobs/[id]`) and Phase B field modules with Kyle, Kathy, and Will.
