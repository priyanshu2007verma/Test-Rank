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

    if (!/^[a-zA-Z0-9_-]+$/.test(trimmedUsername)) {
      setErrorMsg("Username may only contain letters, numbers, underscores, and hyphens.");
      return;
    }

    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters long.");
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
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message || "Registration failed. Please verify details.");
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Failed to register. Please check your network connection.");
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
          <CardTitle>Candidate Registration</CardTitle>
        </div>
        <CardDescription>
          Create your TestRank candidate account to take tests and track assessment results.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <Alert variant="error" title="Registration Error">
              {errorMsg}
            </Alert>
          )}

          <Input
            label="Full Name / Display Name"
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Alex Johnson"
            disabled={isLoading}
          />

          <Input
            label="Username"
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. alexj (letters, numbers, _, -)"
            disabled={isLoading}
          />

          <Input
            label="Password"
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 8 characters"
            disabled={isLoading}
          />

          <Input
            label="Confirm Password"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            disabled={isLoading}
          />

          <Input
            label="Discord User ID (Optional)"
            type="text"
            value={discordId}
            onChange={(e) => setDiscordId(e.target.value)}
            placeholder="Optional numeric ID"
            disabled={isLoading}
          />

          <Button
            type="submit"
            variant="primary"
            size="md"
            className="w-full"
            isLoading={isLoading}
          >
            Create Candidate Account
          </Button>

          <div className="pt-2 text-center text-xs text-slate-500">
            Already have an account?{" "}
            <Link href="/login" className="text-slate-900 font-semibold hover:underline">
              Sign in here
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function StudentRegisterPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-slate-900 text-white font-bold text-sm shadow-sm">
            TR
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">TESTRANK V2</h1>
          <p className="text-xs text-slate-500 font-mono">CANDIDATE REGISTRATION</p>
        </div>

        <Suspense
          fallback={
            <Card className="p-8 text-center text-xs text-slate-400">
              Loading registration form...
            </Card>
          }
        >
          <StudentRegisterForm />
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
