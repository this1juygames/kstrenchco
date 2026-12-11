import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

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
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const metaClass = user.user_metadata?.worker_classification as
          | "W2_In_House"
          | "1099_Day_Rate"
          | "Subcontractor_Company"
          | undefined;

        const { data: profile } = await supabase
          .from("profiles")
          .select("role, org_id, worker_classification, employment_type")
          .eq("id", user.id)
          .maybeSingle();

        // Ensure signup metadata classification is persisted if profile was just created
        if (metaClass && profile && profile.worker_classification !== metaClass) {
          await supabase
            .from("profiles")
            .update({
              worker_classification: metaClass,
              employment_type:
                metaClass === "W2_In_House" ? "In_House" : "Subcontractor",
              requires_compliance:
                typeof user.user_metadata?.requires_compliance === "boolean"
                  ? user.user_metadata.requires_compliance
                  : metaClass !== "W2_In_House",
            })
            .eq("id", user.id);
        }

        const effectiveClass =
          metaClass || profile?.worker_classification || "Subcontractor_Company";

        if (profile?.role === "Admin" || profile?.role === "Internal_Admin") {
          return NextResponse.redirect(`${origin}/admin/subcontractors`);
        }

        if (
          effectiveClass === "Subcontractor_Company" &&
          !profile?.org_id
        ) {
          return NextResponse.redirect(`${origin}/onboarding`);
        }
      }

      return NextResponse.redirect(`${origin}/dashboard`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
