import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { LoginForm } from "@/components/login-form";

export const metadata = {
  title: "Sign in · Ganpati Sales",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      redirect("/account");
    }
  }

  const params = await searchParams;
  const initialError =
    params.error === "link_expired"
      ? "That login link has expired or was already used. Enter your email to get a new code."
      : undefined;

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <LoginForm initialError={initialError} />
    </div>
  );
}
