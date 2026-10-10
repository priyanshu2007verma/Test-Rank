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

function LockIcon({ size = 16 }: { size?: number }) {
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
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function StudentLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get("returnUrl") || "/student";

  const { isAuthenticated, isStudent, loginStudent } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated && isStudent) {
      router.push(returnUrl);
    }
  }, [isAuthenticated, isStudent, returnUrl, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username.trim() || !password) {
      setErrorMsg("Please enter both username and password.");
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      await loginStudent({
        username: username.trim(),
        password,
      });

      router.push(returnUrl);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message || "Invalid username or password.");
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Failed to authenticate. Please check your connection.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="overflow-hidden border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.07)]">
      <CardContent className="p-0">
        <div className="border-b border-slate-100 px-6 py-6 sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-600">
                Candidate Portal
              </p>

              <h2 className="mt-2 text-[25px] font-bold tracking-[-0.025em] text-slate-950">
                Welcome back
              </h2>

              <p className="mt-1.5 max-w-sm text-[13px] leading-5 text-slate-500">
                Sign in to access your assessments, active attempts, and results.
              </p>
            </div>

            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 sm:flex">
              <LockIcon size={16} />
            </div>
          </div>
        </div>

        <div className="px-6 py-6 sm:px-8 sm:py-7">
          <form onSubmit={handleSubmit} className="space-y-5">
            {errorMsg && (
              <Alert variant="error" title="Unable to sign in">
                {errorMsg}
              </Alert>
            )}

            <div className="space-y-1.5">
              <Input
                id="username"
                name="username"
                label="Username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                disabled={isLoading}
              />
            </div>

            <div className="space-y-1.5">
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  label="Password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              className="mt-1 h-11 w-full text-[13px] font-semibold"
              isLoading={isLoading}
            >
              Sign in to TestRank
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center">
            <p className="text-[13px] text-slate-500">
              New to TestRank?{" "}
              <Link
                href="/register"
                className="font-semibold text-slate-900 underline-offset-4 hover:underline"
              >
                Create a candidate account
              </Link>
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function StudentLoginPage() {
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

          <p className="mt-3 text-[12px] text-slate-500">Secure candidate assessment portal</p>
        </div>

        <Suspense
          fallback={
            <Card className="border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.07)]">
              <CardContent className="p-8 text-center">
                <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-slate-800" />
                <p className="mt-4 text-[12px] text-slate-400">Loading sign in portal...</p>
              </CardContent>
            </Card>
          }
        >
          <StudentLoginForm />
        </Suspense>

        {/* Security / Admin footer */}
        <div className="mt-6 flex flex-col items-center gap-3 text-center">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <LockIcon size={12} />
            <span>Protected candidate session</span>
          </div>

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
