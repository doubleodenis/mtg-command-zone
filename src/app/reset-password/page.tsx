import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { NewPasswordForm } from "./new-password-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Choose a new password | CommandZone" };

/** Opened from a password reset email, or from account settings. */
export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?mode=forgot");

  return (
    <AuthCard>
      <NewPasswordForm email={user.email ?? ""} />
    </AuthCard>
  );
}
