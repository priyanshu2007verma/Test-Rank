"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { ApiClientError } from "@/lib/api-client";
import { validatePasswordStrength, PASSWORD_REQUIREMENTS } from "@/lib/password-validation";
import { normalizeError } from "@/lib/error-utils";

function EyeIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}

function EyeOffIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6 0 9.5 7 9.5 7a17.4 17.4 0 0 1-3.1 3.8" />
      <path d="M6.6 6.6C3.9 8.4 2.5 12 2.5 12s3.5 7 9.5 7c1.5 0 2.8-.4 4-.9" />
    </svg>
  );
}

function UserIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.5 3.1-5.5 7-5.5s6.2 2 7 5.5" />
    </svg>
  );
}

function LinkIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.2 1.2" />
      <path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.2-1.2" />
    </svg>
  );
}

function StudentRegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get("returnUrl") || "/student";

  const { isAuthenticated, isStudent, registerStudent } = useAuth();

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [discordId, setDiscordId] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated && isStudent) {
      router.push(returnUrl);
    }
  }, [isAuthenticated, isStudent, returnUrl, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedUsername = username.trim();
    const trimmedDisplayName = displayName.trim();

    if (!trimmedUsername || !trimmedDisplayName || !password) {
      setErrorMsg("Please fill in all required fields.");
      return;
    }

    if (trimmedUsername.length < 3) {
      setErrorMsg("Username must be at least 3 characters long.");
      return;
    }

    // Backend only allows letters, numbers, and underscores (no hyphens)
    if (!/^[a-zA-Z0-9_]+$/.test(trimmedUsername)) {
      setErrorMsg("Username may only contain letters, numbers, and underscores.");
      return;
    }

    // Validate password against the exact backend policy (TR-SPEC-001)
    const pwResult = validatePasswordStrength(password);
    if (!pwResult.valid) {
      setErrorMsg(pwResult.error);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setIsLoading(true);

    try {
      await registerStudent({
        username: trimmedUsername,
        display_name: trimmedDisplayName,
        password,
        discord_id: discordId.trim() || null,
      });

      router.push(returnUrl);
    } catch (err: unknown) {
      // Use normalizeError to surface backend 422 validation details to the user
      const normalized = normalizeError(err, "Registration failed. Please verify your details.");

      if (normalized.errors.length > 0) {
        // Show the first specific field error from the backend
        setErrorMsg(normalized.errors[0]);
      } else {
        setErrorMsg(normalized.message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="overflow-hidden border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.07)]">
      <CardContent className="p-0">
        {/* Header */}
        <div className="border-b border-slate-100 px-6 py-6 sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-600">
                Candidate Registration
              </p>

              <h2 className="mt-2 text-[25px] font-bold tracking-[-0.025em] text-slate-950">
                Create your account
              </h2>

              <p className="mt-1.5 max-w-sm text-[13px] leading-5 text-slate-500">
                Set up your candidate profile to access assessments and track your results.
              </p>
            </div>

            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 sm:flex">
              <UserIcon size={17} />
            </div>
          </div>
        </div>

        {/* Form */}
        <div className="px-6 py-6 sm:px-8 sm:py-7">
          <form onSubmit={handleSubmit} className="space-y-6">
            {errorMsg && (
              <Alert variant="error" title="Unable to create account">
                {errorMsg}
              </Alert>
            )}

            {/* Identity */}
            <section>
              <div className="mb-3">
                <h3 className="text-[13px] font-semibold text-slate-900">Candidate details</h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  This information identifies you within TestRank.
                </p>
              </div>

              <div className="space-y-4">
                <Input
                  id="display_name"
                  name="display_name"
                  label="Full Name / Display Name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex Johnson"
                  disabled={isLoading}
                />

                <Input
                  id="username"
                  name="username"
                  label="Username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. alexj"
                  disabled={isLoading}
                />

                <p className="-mt-2 text-[11px] leading-4 text-slate-400">
                  3–32 characters. Letters, numbers, and underscores only.
                </p>
              </div>
            </section>

            {/* Security */}
            <section className="border-t border-slate-100 pt-5">
              <div className="mb-3">
                <h3 className="text-[13px] font-semibold text-slate-900">Account security</h3>
                {/* Password requirements — visible before submission */}
                <ul className="mt-1.5 space-y-0.5">
                  {PASSWORD_REQUIREMENTS.map((req) => (
                    <li key={req} className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span
                        aria-hidden="true"
                        className="h-1 w-1 shrink-0 rounded-full bg-slate-300"
                      />
                      {req}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-4">
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    disabled={isLoading}
                    className="pr-11"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    disabled={isLoading}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-[34px] flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-50"
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>

                <div className="relative">
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    label="Confirm Password"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    disabled={isLoading}
                    className="pr-11"
                  />

                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((current) => !current)}
                    disabled={isLoading}
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirmation password"
                        : "Show confirmation password"
                    }
                    className="absolute right-3 top-[34px] flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-50"
                  >
                    {showConfirmPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              </div>
            </section>

            {/* Optional integration */}
            <section className="border-t border-slate-100 pt-5">
              <div className="mb-3 flex items-start gap-2.5">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-50 text-slate-500">
                  <LinkIcon size={14} />
                </div>

                <div>
                  <h3 className="text-[13px] font-semibold text-slate-900">
                    Discord connection
                    <span className="ml-1.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                      Optional
                    </span>
                  </h3>

                  <p className="mt-0.5 text-[11px] leading-4 text-slate-400">
                    Connect your Discord identity if your TestRank environment uses Discord-linked
                    features.
                  </p>
                </div>
              </div>

              <Input
                label="Discord User ID"
                type="text"
                value={discordId}
                onChange={(e) => setDiscordId(e.target.value)}
                placeholder="Optional numeric ID"
                disabled={isLoading}
              />
            </section>

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="h-11 w-full text-[13px] font-semibold"
              isLoading={isLoading}
            >
              Create candidate account
            </Button>
          </form>

          {/* Login link */}
          <div className="mt-6 border-t border-slate-100 pt-5 text-center">
            <p className="text-[13px] text-slate-500">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-slate-900 underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function StudentRegisterPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7fa] px-4 py-10 sm:px-6">
      <div className="w-full max-w-[430px]">
        {/* Brand */}
        <div className="mb-8 text-center">
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label="TestRank home">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950 text-[13px] font-bold tracking-tight text-white shadow-sm">
              TR
            </span>

            <span className="text-[17px] font-bold tracking-[-0.02em] text-slate-950">
              TESTRANK
            </span>
          </Link>

          <p className="mt-3 text-[12px] text-slate-500">Candidate registration portal</p>
        </div>

        <Suspense
          fallback={
            <Card className="border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.07)]">
              <CardContent className="p-8 text-center">
                <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-slate-800" />

                <p className="mt-4 text-[12px] text-slate-400">Loading registration form...</p>
              </CardContent>
            </Card>
          }
        >
          <StudentRegisterForm />
        </Suspense>

        {/* Footer */}
        <div className="mt-6 flex flex-col items-center gap-3 text-center">
          <p className="text-[12px] text-slate-400">
            Administrator?{" "}
            <Link
              href="/admin/login"
              className="font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
            >
              Admin Control Plane
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
