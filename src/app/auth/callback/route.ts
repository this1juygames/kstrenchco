import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSubmittedComplianceSummary } from "@/lib/compliance/submission-status";

type WorkerClassification =
  | "W2_In_House"
  | "1099_Day_Rate"
  | "Subcontractor_Company";

type EmploymentTrack = "In_House" | "Subcontractor";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next");
  const typeParam = searchParams.get("type");

  if (code) {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          },
        },
      }
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      if (nextParam === "/reset-password" || typeParam === "recovery") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const metaClass = user.user_metadata?.worker_classification as
          | WorkerClassification
          | undefined;
        const metaEmploymentType = user.user_metadata?.employment_type as
          | EmploymentTrack
          | undefined;
        const metaPhone =
          typeof user.user_metadata?.phone === "string"
            ? user.user_metadata.phone.trim() || null
            : null;
        const metaFullName =
          typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name.trim() || null
            : null;

        const resolvedEmploymentType: EmploymentTrack =
          metaClass === "W2_In_House"
            ? "In_House"
            : metaClass === "1099_Day_Rate"
            ? metaEmploymentType === "In_House"
              ? "In_House"
              : "Subcontractor"
            : "Subcontractor";

        const resolvedRequiresCompliance =
          typeof user.user_metadata?.requires_compliance === "boolean"
            ? user.user_metadata.requires_compliance
            : resolvedEmploymentType === "Subcontractor";

        const resolvedRole =
          resolvedEmploymentType === "In_House" ? "Field_Crew" : "Sub_Owner";

        const { data: profile } = await supabase
          .from("profiles")
          .select(
            "role, org_id, phone, worker_classification, employment_type, requires_compliance, application_status, application_reviewed_at"
          )
          .eq("id", user.id)
          .maybeSingle();

        if (!profile && metaClass) {
          await supabase.from("profiles").upsert(
            {
              id: user.id,
              email: user.email ?? null,
              full_name: metaFullName,
              phone: metaPhone,
              role: resolvedRole,
              worker_classification: metaClass,
              employment_type: resolvedEmploymentType,
              requires_compliance: resolvedRequiresCompliance,
              application_status: "pending",
            },
            { onConflict: "id" }
          );
        } else if (profile && metaClass) {
          const isNonAdmin =
            profile.role !== "Admin" && profile.role !== "Internal_Admin";
          const isUnreviewed =
            !profile.application_reviewed_at &&
            (!profile.application_status ||
              profile.application_status === "pending");

          const needsRoleSync = isNonAdmin && profile.role !== resolvedRole;
          const needsClassSync = profile.worker_classification !== metaClass;
          const needsEmploymentSync =
            profile.employment_type !== resolvedEmploymentType;
          const needsPhoneSync = Boolean(metaPhone && !profile.phone);

          if (
            isUnreviewed &&
            isNonAdmin &&
            (needsRoleSync ||
              needsClassSync ||
              needsEmploymentSync ||
              needsPhoneSync)
          ) {
            await supabase
              .from("profiles")
              .update({
                role: resolvedRole,
                worker_classification: metaClass,
                employment_type: resolvedEmploymentType,
                requires_compliance: resolvedRequiresCompliance,
                phone: profile.phone || metaPhone,
                application_status: profile.application_status || "pending",
              })
              .eq("id", user.id);
          }
        }

        if (profile?.role === "Admin" || profile?.role === "Internal_Admin") {
          return NextResponse.redirect(`${origin}/admin`);
        }

        const effectiveStatus = profile?.application_status || "pending";
        if (effectiveStatus === "denied" || effectiveStatus === "approved") {
          return NextResponse.redirect(`${origin}/dashboard`);
        }

        const isReviewed = Boolean(
          profile?.application_reviewed_at ||
            (profile?.application_status &&
              profile.application_status !== "pending")
        );

        const effectiveRequiresCompliance = isReviewed
          ? typeof profile?.requires_compliance === "boolean"
            ? profile.requires_compliance
            : profile?.employment_type === "Subcontractor"
          : metaClass
          ? resolvedRequiresCompliance
          : typeof profile?.requires_compliance === "boolean"
          ? profile.requires_compliance
          : profile?.employment_type === "Subcontractor";

        if (effectiveRequiresCompliance) {
          if (!profile?.org_id) {
            return NextResponse.redirect(`${origin}/onboarding`);
          }
          const { data: docs } = await supabase
            .from("compliance_docs")
            .select("doc_type, status")
            .eq("org_id", profile.org_id);
          const summary = getSubmittedComplianceSummary(docs || []);
          if (!summary.allSubmitted) {
            return NextResponse.redirect(`${origin}/onboarding?step=compliance`);
          }
        }
      }

      return NextResponse.redirect(`${origin}/dashboard`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
