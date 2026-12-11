"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";

type WorkerClassification =
  | "Subcontractor_Company"
  | "1099_Day_Rate"
  | "W2_In_House";

function InviteForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const initialTypeParam = searchParams.get("type");
  const defaultClassification: WorkerClassification =
    initialTypeParam === "in-house"
      ? "W2_In_House"
      : initialTypeParam === "day-rate"
      ? "1099_Day_Rate"
      : "Subcontractor_Company";

  const [classification, setClassification] =
    useState<WorkerClassification>(defaultClassification);
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState(
    searchParams.get("company") || ""
  );
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const isCompanySub = classification === "Subcontractor_Company";
  const requiresCompliance = classification !== "W2_In_House";

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedCompany = companyName.trim();

    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          full_name: trimmedName,
          company_name: isCompanySub ? trimmedCompany : trimmedCompany || null,
          worker_classification: classification,
          requires_compliance: requiresCompliance,
        },
      },
    });

    if (signUpError) {
      setLoading(false);
      setError(signUpError.message);
      return;
    }

    // Sync profile immediately if email confirmation is disabled in dev
    if (data.session && data.user) {
      await supabase.from("profiles").upsert(
        {
          id: data.user.id,
          email: data.user.email,
          full_name: trimmedName,
          worker_classification: classification,
          employment_type:
            classification === "W2_In_House" ? "In_House" : "Subcontractor",
          requires_compliance: requiresCompliance,
        },
        { onConflict: "id" }
      );

      setLoading(false);
      if (isCompanySub) {
        router.push("/onboarding");
      } else {
        router.push("/dashboard");
      }
      router.refresh();
      return;
    }

    setLoading(false);
    setSuccess(true);
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            K.S. Trenchco Portal
          </p>
          <h1 className="text-2xl font-bold text-white mt-1">Create Account</h1>
          <p className="text-sm text-slate-400 mt-1">
            Select your role to set up your K.S. Trenchco account.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {success ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-sm text-emerald-300 space-y-2">
            <p className="font-semibold">Account created!</p>
            <p>
              Check your email and click the confirmation link to continue to
              your portal.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSignUp} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">
                Account Type
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    {
                      value: "W2_In_House",
                      title: "W-2 In-House Crew / Employee",
                      desc: "K.S. Trenchco employee • Direct deposit & daily crew dispatch",
                    },
                    {
                      value: "1099_Day_Rate",
                      title: "1099 Day-Rate Subcontractor",
                      desc: "Individual day-rate contractor • Direct deposit & pay stubs",
                    },
                    {
                      value: "Subcontractor_Company",
                      title: "Subcontractor Company",
                      desc: "Contracting company • Bidding, compliance vault & invoicing",
                    },
                  ] as const
                ).map((opt) => {
                  const selected = classification === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setClassification(opt.value)}
                      className={`text-left p-3 rounded-xl border transition ${
                        selected
                          ? "bg-amber-500/15 border-amber-400 text-white"
                          : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <div className="text-sm font-bold flex items-center justify-between">
                        <span>{opt.title}</span>
                        {selected && (
                          <span className="text-[11px] font-extrabold uppercase text-amber-400">
                            Selected
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="John Smith"
                className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            {isCompanySub && (
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  Company Name
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Carolina Directional Boring LLC"
                  className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="john@company.com"
                className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">
                Create Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold transition"
            >
              {loading ? "Creating Account..." : "Create Account & Continue"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-400">
          Already have an account?{" "}
          <Link
            href="/login"
            className="text-amber-400 hover:underline font-medium"
          >
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <InviteForm />
    </Suspense>
  );
}
