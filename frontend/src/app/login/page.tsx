"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UserIcon } from "@/components/ui/icons";
import { ApiClientError } from "@/lib/api-client";

function StudentLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get("returnUrl") || "/student";

  const { isAuthenticated, isStudent, loginStudent } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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
      await loginStudent({ username: username.trim(), password });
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
    <Card className="border-slate-300 shadow-md">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2 text-slate-800">
          <UserIcon size={18} />
          <CardTitle>Candidate Sign In</CardTitle>
        </div>
        <CardDescription>
          Enter your candidate credentials to access assessments, view instructions, and take tests.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <Alert variant="error" title="Sign In Error">
              {errorMsg}
            </Alert>
          )}

          <Input
            label="Username"
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. johndoe"
            disabled={isLoading}
          />

          <Input
            label="Password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            disabled={isLoading}
          />

          <Button
            type="submit"
            variant="primary"
            size="md"
            className="w-full"
            isLoading={isLoading}
          >
            Sign In to Candidate Portal
          </Button>

          <div className="pt-2 text-center text-xs text-slate-500">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="text-slate-900 font-semibold hover:underline">
              Register here
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function StudentLoginPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-slate-900 text-white font-bold text-sm shadow-sm">
            TR
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">TESTRANK V2</h1>
          <p className="text-xs text-slate-500 font-mono">HIGH-INTEGRITY ASSESSMENT PLATFORM</p>
        </div>

        <Suspense
          fallback={
            <Card className="p-8 text-center text-xs text-slate-400">
              Loading sign in portal...
            </Card>
          }
        >
          <StudentLoginForm />
        </Suspense>

        <p className="text-center text-xs text-slate-400">
          Administrator?{" "}
          <Link href="/admin/login" className="text-slate-600 hover:underline">
            Go to Admin Control Plane
          </Link>
        </p>
      </div>
    </div>
  );
}
