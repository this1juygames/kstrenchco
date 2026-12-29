"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { getSubmittedComplianceSummary } from "@/lib/compliance/submission-status";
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
  Loader2,
  MapPin,
  FileCheck2,
  HardHat,
} from "lucide-react";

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
  const [authSuccess, setAuthSuccess] = useState(false);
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
    setAuthSuccess(false);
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
      setAuthSuccess(true);

      const { data: profile } = await supabase
        .from("profiles")
        .select(
          "role, org_id, requires_compliance, employment_type, application_status"
        )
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
    <main className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-white overflow-x-hidden">
      <style jsx>{`
        @keyframes shimmerSweep {
          0% {
            transform: translateX(-100%);
          }
          100% {
            transform: translateX(200%);
          }
        }
        .btn-shimmer::after {
          content: "";
          position: absolute;
          inset: 0;
          width: 55%;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 255, 255, 0.28),
            transparent
          );
          animation: shimmerSweep 1.35s ease-in-out infinite;
        }
      `}</style>

      {/* LEFT / TOP PANEL */}
      <section className="relative w-full lg:w-[60%] bg-[#14181F] text-white overflow-hidden flex flex-col justify-between px-5 py-7 sm:px-8 sm:py-9 lg:px-12 lg:py-10 shrink-0">
        {/* Subtle technical grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />

        {/* Subsurface Earth Strata & Directional Bore Conduit SVG */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 680"
          preserveAspectRatio="xMidYMax slice"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        >
          <defs>
            <linearGradient id="borePipe" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#B45309" stopOpacity="0.65" />
              <stop offset="50%" stopColor="#D97706" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#64748B" stopOpacity="0.5" />
            </linearGradient>
          </defs>
          <path
            d="M0 300 Q 260 288, 520 306 T 1000 296"
            fill="none"
            stroke="#92745A"
            strokeOpacity="0.32"
            strokeWidth="1.5"
          />
          <path
            d="M0 390 Q 320 404, 620 384 T 1000 396"
            fill="none"
            stroke="#78634E"
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />
          <path
            d="M0 490 Q 280 475, 580 500 T 1000 486"
            fill="none"
            stroke="#57534E"
            strokeOpacity="0.32"
            strokeWidth="1.2"
          />
          <path
            d="M 48 302 C 70 460, 145 552, 340 558 L 1000 558"
            fill="none"
            stroke="url(#borePipe)"
            strokeWidth="14"
            strokeLinecap="round"
            opacity="0.45"
          />
          <path
            d="M 48 302 C 70 460, 145 552, 340 558 L 1000 558"
            fill="none"
            stroke="#E2E8F0"
            strokeOpacity="0.18"
            strokeWidth="2"
            strokeDasharray="10 10"
          />
          <path
            d="M 860 298 L 860 442 C 860 472, 838 490, 795 495"
            fill="none"
            stroke="#94A3B8"
            strokeOpacity="0.32"
            strokeWidth="4"
          />
          <line
            x1="835"
            y1="298"
            x2="890"
            y2="298"
            stroke="#94A3B8"
            strokeOpacity="0.4"
            strokeWidth="3"
          />
          <g
            fill="#94A3B8"
            fillOpacity="0.42"
            fontSize="13"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            <text x="928" y="348">
              -4ft
            </text>
            <text x="928" y="422">
              -8ft
            </text>
            <text x="928" y="496">
              -12ft
            </text>
            <text x="928" y="568">
              -16ft
            </text>
          </g>
        </svg>

        {/* Top Brand Row */}
        <div className="relative z-10 flex flex-col items-center text-center lg:mt-auto lg:mb-6">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 lg:w-14 lg:h-14 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shadow-sm backdrop-blur-xs shrink-0">
              <ShieldCheck className="w-6 h-6 lg:w-8 lg:h-8 text-white" />
            </div>
            <div>
              <p className="text-xl sm:text-2xl lg:text-3xl xl:text-4xl font-extrabold tracking-tight text-white leading-tight">
                K.S. Trenchco LLC
              </p>
              <p className="text-[10px] sm:text-[11px] lg:text-xs font-bold uppercase tracking-[0.16em] text-slate-300 mt-1">
                Field &amp; Operations Portal
              </p>
            </div>
          </div>

          <div className="mt-3.5 inline-flex items-center gap-2 rounded-full bg-white/[0.06] border border-[#D97706]/35 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-200">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] animate-pulse" />
            <span>Boring • Trenching • Flagging Crews</span>
          </div>
        </div>

        {/* Desktop Bento Cards (Equal Size, Centered, Inline -> Stacked) */}
        <div className="relative z-10 hidden lg:flex items-center justify-center lg:mb-auto">
          <div className="w-full max-w-3xl grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
            {/* Card 1: Active Jobs & 811 */}
            <div className="h-full rounded-2xl bg-[#1A2029]/85 backdrop-blur-sm border border-white/10 p-5 flex flex-col items-center text-center justify-start shadow-lg">
              <div className="flex items-center justify-center h-16 w-full mb-3 shrink-0">
                <div className="w-14 h-14 rounded-2xl bg-[#1560BD]/20 border border-[#60A5FA]/35 flex items-center justify-center">
                  <MapPin className="w-8 h-8 text-[#60A5FA]" />
                </div>
              </div>
              <div>
                <h2 className="text-sm font-bold text-white leading-snug min-h-[2.5rem] flex items-center justify-center">
                  Active Jobs &amp; 811
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Live jobs &amp; locate tickets nationwide
                </p>
              </div>
            </div>

            {/* Card 2: Onboarding & Docs */}
            <div className="h-full rounded-2xl bg-[#1A2029]/85 backdrop-blur-sm border border-white/10 p-5 flex flex-col items-center text-center justify-start shadow-lg">
              <div className="flex items-center justify-center h-16 w-full mb-3 shrink-0">
                <div className="w-14 h-14 rounded-2xl bg-[#1560BD]/20 border border-[#60A5FA]/35 flex items-center justify-center">
                  <FileCheck2 className="w-8 h-8 text-[#60A5FA]" />
                </div>
              </div>
              <div>
                <h2 className="text-sm font-bold text-white leading-snug min-h-[2.5rem] flex items-center justify-center">
                  Onboarding &amp; Docs
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  W-9, COI, license &amp; NDA verification
                </p>
              </div>
            </div>

            {/* Card 3: Boring, Trenching & Flagging */}
            <div className="h-full rounded-2xl bg-[#1A2029]/85 backdrop-blur-sm border border-white/10 p-5 flex flex-col items-center text-center justify-start shadow-lg">
              <div className="flex items-center justify-center h-16 w-full mb-3 shrink-0">
                <div className="w-14 h-14 rounded-2xl bg-[#D97706]/15 border border-[#D97706]/40 flex items-center justify-center">
                  <HardHat className="w-8 h-8 text-[#F59E0B]" />
                </div>
              </div>
              <div>
                <h2 className="text-sm font-bold text-white leading-snug min-h-[2.5rem] flex items-center justify-center">
                  Boring, Trenching &amp; Flagging
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  In-house &amp; sub crews • Dailies, damages &amp; invoices
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Left Metadata */}
        <p className="relative z-10 hidden lg:block text-[11px] font-medium text-slate-400">
          K.S. Trenchco Portal • Field &amp; Operations Gateway
        </p>
      </section>

      {/* RIGHT / BOTTOM PANEL */}
      <section className="flex-1 w-full bg-white flex flex-col justify-center px-5 py-8 sm:px-10 lg:px-14 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-[400px] mx-auto">
          <div className="flex flex-col items-center text-center mb-7">
            <div className="w-11 h-11 rounded-xl bg-[#1560BD]/10 border border-[#1560BD]/20 text-[#1560BD] flex items-center justify-center mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-900">
              {view === "forgot" ? "Reset Password" : "Welcome Back"}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {view === "forgot"
                ? "Enter your account email to receive a reset link."
                : "Access the K.S. Trenchco Command Portal"}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs sm:text-sm font-medium text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {resetSent && (
            <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs sm:text-sm font-medium text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                If an account exists for that email, a password reset link has
                been sent. Check your inbox and spam folder.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full min-h-[48px] rounded-xl bg-slate-50 border border-slate-200 pl-10 pr-4 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition"
                />
              </div>
            </div>

            {view === "login" && (
              <div>
                <label
                  htmlFor="login-password"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[48px] rounded-xl bg-slate-50 border border-slate-200 pl-10 pr-12 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      flashClick("eye");
                      setShowPassword((prev) => !prev);
                    }}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className={`absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg transition cursor-pointer touch-manipulation ${
                      clickedId === "eye"
                        ? "bg-slate-200 text-[#1560BD]"
                        : "text-slate-400 hover:text-[#1560BD] hover:bg-slate-100"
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
              disabled={loading || authSuccess}
              onClick={() => flashClick("submit")}
              className={`relative overflow-hidden w-full min-h-[52px] px-6 rounded-xl font-bold text-sm text-white flex flex-col items-center justify-center shadow-sm transition-all duration-200 cursor-pointer touch-manipulation active:scale-[0.99] ${
                authSuccess
                  ? "bg-emerald-600"
                  : loading
                    ? "bg-[#1560BD] btn-shimmer"
                    : "bg-[#1560BD] hover:bg-[#114e9a]"
              }`}
            >
              {authSuccess ? (
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Access Granted</span>
                </span>
              ) : loading ? (
                <>
                  <span className="inline-flex items-center gap-2 text-sm font-bold leading-tight">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {view === "forgot" ? "Sending Link..." : "Signing In..."}
                    </span>
                  </span>
                  {view === "login" && (
                    <span className="text-[11px] font-medium text-blue-100 leading-tight mt-0.5">
                      Verifying Credentials
                    </span>
                  )}
                </>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <span>
                    {view === "forgot" ? "Send Reset Link" : "Sign In"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </span>
              )}
            </button>

            <div className="flex justify-center pt-1">
              {view === "login" ? (
                <button
                  type="button"
                  onClick={() => {
                    flashClick("forgot");
                    setView("forgot");
                    setError(null);
                    setResetSent(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#1560BD] hover:bg-slate-50 transition cursor-pointer touch-manipulation"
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#1560BD] hover:bg-slate-50 transition cursor-pointer touch-manipulation"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </button>
              )}
            </div>
          </form>

          {view === "login" && (
            <div className="mt-6 pt-5 border-t border-slate-100 space-y-2.5 text-center">
              <p className="text-xs font-semibold text-slate-600">
                New to K.S. Trenchco?{" "}
                <span className="text-[#1560BD] font-bold">
                  Create an account
                </span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  href="/invite"
                  onClick={() => flashClick("sub")}
                  className={`min-h-[46px] px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer touch-manipulation ${
                    clickedId === "sub"
                      ? "bg-slate-100 border-[#1560BD] text-[#1560BD]"
                      : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800"
                  }`}
                >
                  <span>Subcontractor</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#1560BD]" />
                </Link>
                <Link
                  href="/invite?type=in-house"
                  onClick={() => flashClick("inhouse")}
                  className={`min-h-[46px] px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer touch-manipulation ${
                    clickedId === "inhouse"
                      ? "bg-slate-100 border-[#1560BD] text-[#1560BD]"
                      : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800"
                  }`}
                >
                  <span>In-House Crew</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#1560BD]" />
                </Link>
              </div>
            </div>
          )}

          {/* Footer Quick Links */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-semibold">
            <Link
              href="/jobs"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-slate-600 hover:text-[#1560BD] transition touch-manipulation"
            >
              <Briefcase className="w-3.5 h-3.5 text-[#1560BD]" />
              <span>Browse Open Jobs</span>
            </Link>
            <span className="text-slate-200 hidden sm:inline">|</span>
            <a
              href={
                process.env.NEXT_PUBLIC_MAIN_WEBSITE_URL ||
                "https://kstrenchco.com"
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-slate-600 hover:text-[#1560BD] transition touch-manipulation"
            >
              <span>K.S. Trenchco Website</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#1560BD]" />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
