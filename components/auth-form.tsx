"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

type AuthFormProps = { mode: "login" | "register" };

export function AuthForm({ mode }: AuthFormProps) {
  const isRegister = mode === "register";
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const formData = new FormData(event.currentTarget);
    const fields = Object.fromEntries(formData.entries());
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(fields),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok || result.error) {
        setError(result.error ?? "We could not sign you in. Try again.");
        return;
      }
      router.replace("/home");
      router.refresh();
    } catch {
      setError("Connection failed. Check your internet and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link href="/login" className="auth-brand" aria-label="Social and Chats sign in">
          <span className="brand-mark" aria-hidden="true">&</span>
          <span>Social <span aria-hidden="true">&</span> Chats</span>
        </Link>
        <span className="eyebrow">YOUR SPACE, TOGETHER</span>
        <h1 id="auth-title">{isRegister ? "Create your account." : "Welcome back."}</h1>
        <p className="auth-description">{isRegister ? "A new home for your conversations and community." : "Sign in to pick up where your people are."}</p>

        <div className="auth-switch" aria-label="Account access">
          <Link href="/login" aria-current={!isRegister ? "page" : undefined}>Sign in</Link>
          <Link href="/register" aria-current={isRegister ? "page" : undefined}>Create account</Link>
        </div>

        <form className="auth-form" onSubmit={submit}>
          {isRegister && (
            <>
              <label htmlFor="displayName">Display name</label>
              <input id="displayName" name="displayName" type="text" autoComplete="name" maxLength={80} required />
              <label htmlFor="username">Username</label>
              <input id="username" name="username" type="text" autoComplete="username" minLength={3} maxLength={24} pattern="[a-zA-Z0-9_]{3,24}" autoCapitalize="none" required />
              <span className="auth-hint">3–24 letters, numbers, or underscores.</span>
            </>
          )}
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} minLength={8} maxLength={256} required />
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="button button-primary auth-submit" type="submit" disabled={pending}>
            {pending ? "Please wait…" : isRegister ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="auth-privacy">Your 10-digit account ID is assigned securely after registration.</p>
      </section>
    </main>
  );
}
