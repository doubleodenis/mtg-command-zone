"use client";

import { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const PASSWORD_RULE = "At least 6 characters, with a lowercase letter, a capital and a number.";

type AuthMode = "signin" | "signup";
type LoadingState = "google" | "discord" | "email" | null;

function LoginContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const redirectTo = searchParams.get("redirectTo") || "/";
  const urlError = searchParams.get("error");
  const initialMode = searchParams.get("mode") === "signup" ? "signup" : "signin";
  
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [isLoading, setIsLoading] = useState<LoadingState>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(urlError ? "Sign in didn't work. Try again." : null);
  const [signupComplete, setSignupComplete] = useState(false);

  const handleOAuthLogin = async (provider: "google" | "discord") => {
    setIsLoading(provider);
    setError(null);
    const supabase = createClient();

    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${redirectTo}`,
      },
    });

    if (error) {
      console.error("[Auth] OAuth error:", {
        provider,
        message: error.message,
        status: error.status,
        code: error.code,
      });
      setError(error.message);
      setIsLoading(null);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }

    if (mode === "signup") {
      if (!displayName.trim()) {
        setError("Enter a display name.");
        return;
      }
      if (password.length < 6 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
        setError(PASSWORD_RULE);
        return;
      }
    }

    setIsLoading("email");
    const supabase = createClient();

    if (mode === "signup") {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${redirectTo}`,
          data: {
            display_name: displayName.trim(),
          },
        },
      });

      if (error) {
        console.error("[Auth] Sign up error:", {
          email,
          message: error.message,
          status: error.status,
          code: error.code,
        });
        setError(error.message);
        setIsLoading(null);
        return;
      }

      setSignupComplete(true);
      setIsLoading(null);
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        console.error("[Auth] Sign in error:", {
          email,
          message: error.message,
          status: error.status,
          code: error.code,
        });
        setError(error.message);
        setIsLoading(null);
        return;
      }

      router.push(redirectTo);
    }
  };

  const toggleMode = () => {
    setMode(mode === "signin" ? "signup" : "signin");
    setError(null);
    setSignupComplete(false);
  };

  if (signupComplete) {
    return (
      <div className="flex flex-col items-center gap-4 py-2 text-center">
        <h1 className="font-display text-2xl font-bold text-text-1">Check your email</h1>
        <p className="text-text-2">
          We sent a link to <span className="font-semibold text-text-1">{email}</span>. Open it to finish
          making your account.
          {redirectTo !== "/" && " You'll come back to where you left off."}
        </p>
        <button type="button" onClick={toggleMode} className="text-sm text-accent hover:underline">
          Already verified? Log in
        </button>
      </div>
    );
  }

  const busy = isLoading !== null;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-center font-display text-2xl font-bold text-text-1">
        {mode === "signin" ? "Log in" : "Create your account"}
      </h1>

      {error && (
        <p role="alert" className="rounded-lg border border-loss/40 bg-loss/10 p-3 text-center text-sm text-loss">
          {error}
        </p>
      )}

      {/* Quickest path first. Brand buttons stay flat: only primary actions glow. */}
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() => handleOAuthLogin("discord")}
          disabled={busy}
          className={oauthClass("bg-[#5865f2] hover:bg-[#4f5ce0] text-white")}
        >
          {isLoading === "discord" ? <Spinner /> : <><DiscordIcon />Continue with Discord</>}
        </button>
        <button
          type="button"
          onClick={() => handleOAuthLogin("google")}
          disabled={busy}
          className={oauthClass("bg-card-raised border border-card-border hover:border-card-border-hi text-text-1")}
        >
          {isLoading === "google" ? <Spinner /> : <><GoogleIcon />Continue with Google</>}
        </button>
      </div>

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-card-border" />
        <span className="text-xs text-text-3">or use email</span>
        <div className="h-px flex-1 bg-card-border" />
      </div>

      <form onSubmit={handleEmailAuth} className="flex flex-col gap-3">
        {mode === "signup" && (
          <Field label="Display name" htmlFor="display-name">
            <Input
              id="display-name"
              type="text"
              placeholder="What your pod calls you"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={busy}
              autoComplete="name"
              required
            />
          </Field>
        )}
        <Field label="Email" htmlFor="email">
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            autoComplete="email"
          />
        </Field>
        <Field label="Password" htmlFor="password">
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              className="pr-16"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-semibold text-text-2 hover:text-text-1"
              aria-pressed={showPassword}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {mode === "signup" && <p className="mt-1 text-xs text-text-3">{PASSWORD_RULE}</p>}
        </Field>
        <Button type="submit" variant="secondary" disabled={busy} className="h-11 w-full text-base">
          {isLoading === "email" ? <Spinner /> : mode === "signin" ? "Sign in" : "Create account"}
        </Button>
      </form>

      {mode === "signup" && (
        <p className="text-center text-xs text-text-3">
          By creating an account you agree to the{" "}
          <Link href="/privacy-policy" className="underline hover:text-text-2">
            privacy policy
          </Link>
          .
        </p>
      )}

      <p className="text-center text-sm text-text-2">
        {mode === "signin" ? "New here? " : "Have an account? "}
        <button type="button" onClick={toggleMode} disabled={busy} className="text-accent hover:underline">
          {mode === "signin" ? "Create an account" : "Log in"}
        </button>
      </p>
    </div>
  );
}

function oauthClass(extra: string) {
  return cn(
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-md font-display text-sm font-semibold tracking-wide",
    "transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] disabled:opacity-50",
    extra,
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold text-text-1">
        {label}
      </label>
      {children}
    </div>
  );
}

function Spinner() {
  return <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

function DiscordIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

function LoginFallback() {
  return (
    <div className="flex flex-col gap-3">
      <div className="h-11 w-full animate-pulse rounded-md bg-card-raised" />
      <div className="h-11 w-full animate-pulse rounded-md bg-card-raised" />
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4">
      <Link href="/" className="mb-6 text-wordmark text-xl text-text-1">
        Command<span className="text-accent">Zone</span>
      </Link>

      <Card className="w-full max-w-md p-6">
        <Suspense fallback={<LoginFallback />}>
          <LoginContent />
        </Suspense>
      </Card>

      <p className="mt-6 text-sm text-text-2">
        Just looking?{" "}
        <Link href="/" className="text-accent hover:underline">
          Search for players
        </Link>
      </p>
    </div>
  );
}
