"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { authStyles as styles } from "@/styles/auth-theme";
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  Phone,
  Building2,
  FileCheck2,
  ArrowRight,
  Briefcase,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type WorkerClassification =
  | "Subcontractor_Company"
  | "1099_Day_Rate"
  | "W2_In_House";

type EmploymentTrack = "In_House" | "Subcontractor";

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
      : initialTypeParam === "day-rate" ||
        initialTypeParam === "day-rate-in-house" ||
        initialTypeParam === "day-rate-sub"
      ? "1099_Day_Rate"
      : "Subcontractor_Company";

  const defaultDayRateTrack: EmploymentTrack =
    initialTypeParam === "day-rate-sub" ? "Subcontractor" : "In_House";

  const [classification, setClassification] =
    useState<WorkerClassification>(defaultClassification);
  const [dayRateTrack, setDayRateTrack] =
    useState<EmploymentTrack>(defaultDayRateTrack);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState(
    searchParams.get("company") || ""
  );
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [clickedId, setClickedId] = useState<string | null>(null);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setClassification(defaultClassification);
    setDayRateTrack(defaultDayRateTrack);
  }, [defaultClassification, defaultDayRateTrack]);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    };
  }, []);

  function flashClick(id: string) {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    setClickedId(id);
    clickTimerRef.current = setTimeout(() => {
      setClickedId(null);
    }, 220);
  }

  const isCompanySub = classification === "Subcontractor_Company";
  const isDayRate = classification === "1099_Day_Rate";
  const employmentType: EmploymentTrack =
    classification === "W2_In_House"
      ? "In_House"
      : classification === "1099_Day_Rate"
      ? dayRateTrack
      : "Subcontractor";
  const requiresCompliance = employmentType === "Subcontractor";
  const resolvedRole =
    employmentType === "In_House" ? "Field_Crew" : "Sub_Owner";

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedCompany = companyName.trim();

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          full_name: trimmedName,
          phone: trimmedPhone || null,
          company_name: isCompanySub ? trimmedCompany : trimmedCompany || null,
          worker_classification: classification,
          employment_type: employmentType,
          requires_compliance: requiresCompliance,
          application_status: "pending",
        },
      },
    });

    if (signUpError) {
      setLoading(false);
      setError(signUpError.message);
      return;
    }

    if (data.session && data.user) {
      const { error: profileError } = await supabase.from("profiles").upsert(
        {
          id: data.user.id,
          email: data.user.email,
          full_name: trimmedName,
          phone: trimmedPhone || null,
          role: resolvedRole,
          worker_classification: classification,
          employment_type: employmentType,
          requires_compliance: requiresCompliance,
          application_status: "pending",
        },
        { onConflict: "id" }
      );

      if (profileError) {
        setLoading(false);
        setError(
          `Account created, but saving your application details failed: ${profileError.message}`
        );
        return;
      }

      setLoading(false);
      if (requiresCompliance) {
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
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.topSection}>
          <div className={styles.brandStack}>
            <div className={styles.brandIconBox}>
              <ShieldCheck className="w-6 h-6" />
            </div>
            <p className={styles.brandName}>K.S. Trenchco LLC</p>
            <p className={styles.brandEyebrow}>Field And Operations</p>
          </div>

          <h1 className={styles.heading}>
            {success ? "Application Submitted" : "Create Account"}
          </h1>
          <p className={styles.subheading}>
            {success
              ? requiresCompliance
                ? "Verify your email to finish your profile and upload compliance docs."
                : "Check your email to confirm your address."
              : "Select your role to submit your application."}
          </p>
        </div>

        <div className={styles.middleSection}>
          {error && (
            <div className={styles.errorBanner}>
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success ? (
            <div className={styles.successCard}>
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <div className="space-y-1.5 text-sm text-emerald-900">
                <p className="font-bold">You&apos;re almost set!</p>
                {requiresCompliance ? (
                  <p className="text-xs leading-relaxed text-emerald-800">
                    Open the confirmation email we sent and tap the link. You
                    will be taken straight to finish your qualification profile
                    and upload your <strong>W-9</strong>, <strong>COI</strong>,{" "}
                    <strong>Trade License</strong>, and signed{" "}
                    <strong>NDA</strong>.
                  </p>
                ) : (
                  <p className="text-xs leading-relaxed text-emerald-800">
                    Open the confirmation email we sent and tap the link to
                    verify your address. Our office will review and approve your
                    account.
                  </p>
                )}
              </div>
              <Link
                href="/login"
                onClick={() => flashClick("success-login")}
                className={`${styles.submitBtnBase} ${
                  clickedId === "success-login"
                    ? styles.flashSolid
                    : styles.submitBtnIdle
                }`}
              >
                <span>Return to Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <label className={styles.label}>Account Type</label>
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
                        title: "1099 Day-Rate / Footage",
                        desc: "Bore leads, regulars & day-rate workers (pick In-House or Sub below)",
                      },
                      {
                        value: "Subcontractor_Company",
                        title: "Subcontractor Company",
                        desc: "Contracting company • Bidding, compliance vault & invoicing",
                      },
                    ] as const
                  ).map((opt) => {
                    const selected = classification === opt.value;
                    const isFlashing = clickedId === `role-${opt.value}`;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          flashClick(`role-${opt.value}`);
                          setClassification(opt.value);
                        }}
                        className={`${styles.roleCardBase} ${
                          isFlashing
                            ? styles.flashSoft
                            : selected
                            ? styles.roleCardActive
                            : styles.roleCardIdle
                        }`}
                      >
                        <div className="text-sm font-bold flex items-center justify-between gap-2">
                          <span>{opt.title}</span>
                          {selected && !isFlashing && (
                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#1560BD] text-white text-[10px] font-extrabold uppercase">
                              Selected
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs mt-1 ${
                            isFlashing
                              ? "text-emerald-50"
                              : "text-[#1E3A5F]/70"
                          }`}
                        >
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isDayRate && (
                <div className={styles.trackWrap}>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wide text-[#1560BD]">
                    Which team are you joining?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        {
                          value: "In_House",
                          title: "In-House Crew",
                          desc: "Bore lead / regular crew paid by day rate or footage",
                        },
                        {
                          value: "Subcontractor",
                          title: "Subcontractor",
                          desc: "Independent contractor with compliance & bidding",
                        },
                      ] as const
                    ).map((track) => {
                      const active = dayRateTrack === track.value;
                      const isFlashing = clickedId === `track-${track.value}`;
                      return (
                        <button
                          key={track.value}
                          type="button"
                          onClick={() => {
                            flashClick(`track-${track.value}`);
                            setDayRateTrack(track.value);
                          }}
                          className={`${styles.trackBtnBase} ${
                            isFlashing
                              ? styles.flashSoft
                              : active
                              ? styles.trackBtnActive
                              : styles.trackBtnIdle
                          }`}
                        >
                          <p className="text-xs font-extrabold">{track.title}</p>
                          <p
                            className={`text-[11px] mt-0.5 ${
                              isFlashing
                                ? "text-emerald-50"
                                : active
                                ? "text-blue-100"
                                : "text-[#1E3A5F]/70"
                            }`}
                          >
                            {track.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {requiresCompliance && (
                <div className="rounded-xl bg-[#F2F6FA] border border-[#fffb00] p-3.5 shadow-[0_4px_14px_rgba(30,58,95,0.06)] flex items-start gap-2.5 text-left">
                  <FileCheck2 className="w-4 h-4 text-[#1560BD] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[#1560BD]">
                      Next Step: Compliance Documents
                    </p>
                    <p className="text-xs text-[#1E3A5F] leading-relaxed">
                      Right after creating your account, you&apos;ll complete
                      your quick profile and upload your <strong>W-9</strong>,{" "}
                      <strong>COI</strong>, <strong>Trade License</strong>, and
                      signed <strong>NDA</strong> to unlock office approval and
                      bidding.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="invite-name" className={styles.label}>
                  Full Name
                </label>
                <div className={styles.inputWrap}>
                  <User className={styles.inputIcon} />
                  <input
                    id="invite-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="John Smith"
                    className={styles.input}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="invite-phone" className={styles.label}>
                  Phone Number{" "}
                  <span className="font-normal normal-case tracking-normal text-[#1E3A5F]/60">
                    (for application follow-up)
                  </span>
                </label>
                <div className={styles.inputWrap}>
                  <Phone className={styles.inputIcon} />
                  <input
                    id="invite-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(803) 555-0199"
                    className={styles.input}
                  />
                </div>
              </div>

              {isCompanySub && (
                <div>
                  <label htmlFor="invite-company" className={styles.label}>
                    Company Name
                  </label>
                  <div className={styles.inputWrap}>
                    <Building2 className={styles.inputIcon} />
                    <input
                      id="invite-company"
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Carolina Directional Boring LLC"
                      className={styles.input}
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="invite-email" className={styles.label}>
                  Work Email
                </label>
                <div className={styles.inputWrap}>
                  <Mail className={styles.inputIcon} />
                  <input
                    id="invite-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="john@company.com"
                    className={styles.input}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="invite-password" className={styles.label}>
                  Create Password
                </label>
                <div className={styles.inputWrap}>
                  <Lock className={styles.inputIcon} />
                  <input
                    id="invite-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className={styles.inputPassword}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      flashClick("eye");
                      setShowPassword((prev) => !prev);
                    }}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className={`${styles.eyeBtnBase} ${
                      clickedId === "eye"
                        ? styles.flashSubtle
                        : styles.eyeBtnIdle
                    }`}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                onClick={() => flashClick("submit")}
                className={`${styles.submitBtnBase} ${
                  clickedId === "submit"
                    ? styles.flashSolid
                    : styles.submitBtnIdle
                }`}
              >
                <span>
                  {loading
                    ? "Submitting Application..."
                    : requiresCompliance
                    ? "Create Account & Continue"
                    : "Submit Application"}
                </span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}

          {!success && (
            <div className={styles.secondaryBox}>
              <p className={styles.secondaryTitle}>Already have an account?</p>
              <Link
                href="/login"
                onClick={() => flashClick("signin")}
                className={`${styles.secondaryLinkBase} ${
                  clickedId === "signin"
                    ? styles.flashSoft
                    : styles.secondaryLinkIdle
                }`}
              >
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>

        <div className={styles.bottomSection}>
          <div className={styles.footerLinks}>
            <Link
              href="/jobs"
              onClick={() => flashClick("jobs")}
              className={`${styles.footerLinkBase} ${
                clickedId === "jobs"
                  ? styles.flashSubtle
                  : styles.footerLinkIdle
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 text-[#1560BD]" />
              <span>Browse Open Jobs</span>
            </Link>
            <span className="text-[#D6E2EE] hidden sm:inline">|</span>
            <a
              href={
                process.env.NEXT_PUBLIC_MAIN_WEBSITE_URL ||
                "https://kstrenchco.com"
              }
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => flashClick("website")}
              className={`${styles.footerLinkBase} ${
                clickedId === "website"
                  ? styles.flashSubtle
                  : styles.footerLinkIdle
              }`}
            >
              <span>K.S. Trenchco Website</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#1560BD]" />
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[rgb(255,255,255)]" />}>
      <InviteForm />
    </Suspense>
  );
}
