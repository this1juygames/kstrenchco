"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getSubmittedComplianceSummary } from "@/lib/compliance/submission-status";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Mail,
  Lock,
  ArrowRight,
  ArrowLeft,
  Briefcase,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

// Quick-edit visual theme tokens (white / #fffb00 1px border / denim blue / click flash)
const styles = {
  page: "min-h-dvh w-full bg-[rgb(255,255,255)] text-[#1E3A5F] p-4 sm:p-8 flex flex-col items-center sm:justify-center",
  card: "w-full max-w-[460px] flex-1 sm:flex-none flex flex-col justify-between bg-[rgb(255,255,255)] border border-[#fffb00] rounded-2xl p-6 sm:p-8 shadow-[0_8px_30px_rgba(30,58,95,0.08)]",
  topSection: "flex flex-col items-center text-center",
  brandStack:
    "flex flex-col items-center text-center w-full pb-5 mb-5 border-b border-[#D6E2EE]",
  brandIconBox:
    "w-11 h-11 rounded-xl bg-[#1560BD] text-white flex items-center justify-center shadow-xs mb-2.5",
  brandName:
    "text-xl font-extrabold tracking-tight text-[#1E3A5F] leading-tight",
  brandEyebrow:
    "text-[10px] font-bold uppercase tracking-[0.16em] text-[#1560BD] mt-1",
  heading: "text-2xl font-extrabold text-[#1560BD] tracking-tight",
  subheading: "text-sm font-bold text-[#1E3A5F] mt-3.5",
  middleSection: "w-full my-auto py-6 sm:my-6 sm:py-0",
  label: "block text-xs font-bold uppercase tracking-wide text-[#1E3A5F] mb-1.5",
  inputWrap: "relative",
  inputIcon:
    "w-4 h-4 text-[#1560BD]/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none",
  input:
    "w-full min-h-[48px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] pl-10 pr-4 text-sm text-[#1E3A5F] placeholder-[#1E3A5F]/40 focus:outline-none focus:bg-white focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition",
  inputPassword:
    "w-full min-h-[48px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] pl-10 pr-12 text-sm text-[#1E3A5F] placeholder-[#1E3A5F]/40 focus:outline-none focus:bg-white focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition",
  eyeBtnBase:
    "absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg transition-all duration-150 cursor-pointer",
  eyeBtnIdle: "text-[#1E3A5F]/60 hover:text-[#1560BD] hover:bg-[#D6E2EE]/40",
  forgotRow: "flex justify-center pt-1",
  forgotBtnBase:
    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-150 cursor-pointer",
  forgotBtnIdle: "text-[#1560BD] hover:bg-[#F2F6FA] hover:text-[#10468C]",
  submitBtnBase:
    "w-full min-h-[50px] px-6 rounded-xl disabled:opacity-50 font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-all duration-150 cursor-pointer",
  submitBtnIdle: "bg-[#1560BD] hover:bg-[#10468C] text-white",
  errorBanner:
    "mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs sm:text-sm font-medium text-red-800 flex items-start gap-2",
  successBanner:
    "mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs sm:text-sm font-medium text-emerald-800 flex items-start gap-2",
  signupBox: "mt-6 pt-5 border-t border-[#D6E2EE] space-y-2.5 text-center",
  signupTitle: "text-sm font-bold text-[#1E3A5F]",
  signupLinkBase:
    "min-h-[46px] px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer",
  signupLinkIdle:
    "bg-[#F2F6FA] hover:bg-[#E6EEF6] border-[#D6E2EE] hover:border-[#1560BD] text-[#1560BD]",
  bottomSection: "w-full pt-4 border-t border-[#D6E2EE] text-center",
  footerLinks:
    "flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-semibold",
  footerLinkBase:
    "inline-flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all duration-150 cursor-pointer",
  footerLinkIdle: "text-[#1E3A5F]/80 hover:text-[#1560BD]",

  // Brief click/tap flash highlight tokens
  flashSolid: "bg-emerald-500 text-white shadow-sm scale-[0.98]",
  flashSoft:
    "bg-emerald-500 border-emerald-600 text-white shadow-xs scale-[0.98]",
  flashSubtle: "bg-emerald-100 text-emerald-700 scale-[0.96]",
};

export default function LoginPage() {
  const router = useRouter();
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [view, setView] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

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
    clickTimerRef.current = setTimeout(() => {
      setClickedId(null);
    }, 220);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResetSent(false);

    if (view === "forgot") {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        }
      );

      setLoading(false);
      if (resetError) {
        setError(resetError.message);
      } else {
        setResetSent(true);
      }
      return;
    }

    const { data, error: signInError } = await supabase.auth.signInWithPassword(
      {
        email: email.trim(),
        password,
      }
    );

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }

    if (data.user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, org_id, requires_compliance, employment_type, application_status")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profile?.role === "Admin" || profile?.role === "Internal_Admin") {
        router.push("/admin");
      } else {
        const needsCompliance =
          typeof profile?.requires_compliance === "boolean"
            ? profile.requires_compliance
            : profile?.employment_type === "Subcontractor";
        const isOpenReview =
          profile?.application_status !== "denied" &&
          profile?.application_status !== "approved";

        if (isOpenReview && needsCompliance) {
          if (!profile?.org_id) {
            router.push("/onboarding");
          } else {
            const { data: docs } = await supabase
              .from("compliance_docs")
              .select("doc_type, status")
              .eq("org_id", profile.org_id);
            const summary = getSubmittedComplianceSummary(docs || []);
            router.push(
              summary.allSubmitted ? "/dashboard" : "/onboarding?step=compliance"
            );
          }
        } else {
          router.push("/dashboard");
        }
      }
      router.refresh();
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        {/* Top: Centered Uniform Brand & Heading */}
        <div className={styles.topSection}>
          <div className={styles.brandStack}>
            <div className={styles.brandIconBox}>
              <ShieldCheck className="w-6 h-6" />
            </div>
            <p className={styles.brandName}>K.S. Trenchco LLC</p>
            <p className={styles.brandEyebrow}>Field And Operations</p>
          </div>

          <h1 className={styles.heading}>
            {view === "forgot" ? "Reset Password" : "Portal Access"}
          </h1>
          <p className={styles.subheading}>
            {view === "forgot"
              ? "Enter your account email to receive a reset link."
              : "Admin, Subcontractor, and In-House Crew access."}
          </p>
        </div>

        {/* Middle: Sign-In or Forgot Password Form + Create Account */}
        <div className={styles.middleSection}>
          {error && (
            <div className={styles.errorBanner}>
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {resetSent && (
            <div className={styles.successBanner}>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                If an account exists for that email, a password reset link has
                been sent. Check your inbox and spam folder.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className={styles.label}>
                Email Address
              </label>
              <div className={styles.inputWrap}>
                <Mail className={styles.inputIcon} />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className={styles.input}
                />
              </div>
            </div>

            {view === "login" && (
              <div>
                <label htmlFor="login-password" className={styles.label}>
                  Password
                </label>
                <div className={styles.inputWrap}>
                  <Lock className={styles.inputIcon} />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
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
            )}

            <button
              type="submit"
              disabled={loading}
              onClick={() => flashClick("submit")}
              className={`${styles.submitBtnBase} ${
                clickedId === "submit" ? styles.flashSolid : styles.submitBtnIdle
              }`}
            >
              <span>
                {loading
                  ? "Working..."
                  : view === "forgot"
                  ? "Send Reset Link"
                  : "Sign In"}
              </span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>

            <div className={styles.forgotRow}>
              {view === "login" ? (
                <button
                  type="button"
                  onClick={() => {
                    flashClick("forgot");
                    setView("forgot");
                    setError(null);
                    setResetSent(false);
                  }}
                  className={`${styles.forgotBtnBase} ${
                    clickedId === "forgot"
                      ? styles.flashSubtle
                      : styles.forgotBtnIdle
                  }`}
                >
                  <span>Forgot Password?</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    flashClick("back-login");
                    setView("login");
                    setError(null);
                    setResetSent(false);
                  }}
                  className={`${styles.forgotBtnBase} ${
                    clickedId === "back-login"
                      ? styles.flashSubtle
                      : styles.forgotBtnIdle
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </button>
              )}
            </div>
          </form>

          {view === "login" && (
            <div className={styles.signupBox}>
              <p className={styles.signupTitle}>
                New to K.S. Trenchco? Create an account
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  href="/invite"
                  onClick={() => flashClick("sub")}
                  className={`${styles.signupLinkBase} ${
                    clickedId === "sub"
                      ? styles.flashSoft
                      : styles.signupLinkIdle
                  }`}
                >
                  <span>Subcontractor</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/invite?type=in-house"
                  onClick={() => flashClick("inhouse")}
                  className={`${styles.signupLinkBase} ${
                    clickedId === "inhouse"
                      ? styles.flashSoft
                      : styles.signupLinkIdle
                  }`}
                >
                  <span>In-House Crew</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Bottom: Compact Quick Links */}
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
