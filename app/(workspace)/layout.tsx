import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { getUserProfile, getSessionCookieName, type AppUser } from "@/lib/appwrite/server";

export const instant = false;

export default function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <Suspense fallback={<div className="auth-loading" aria-label="Checking your account" />}><AuthenticatedWorkspace>{children}</AuthenticatedWorkspace></Suspense>;
}

async function AuthenticatedWorkspace({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const sessionSecret = (await cookies()).get(getSessionCookieName())?.value;
  if (!sessionSecret) redirect("/login");

  let user: AppUser | null;
  try {
    user = await getUserProfile(sessionSecret);
  } catch {
    redirect("/login");
  }
  if (!user) redirect("/login");
  return <AppShell title="Your space" profile={user}>{children}</AppShell>;
}
