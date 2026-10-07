"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import {
  getCurrentUser,
  fetchCsrfToken,
  loginAdmin as apiLoginAdmin,
  loginStudent as apiLoginStudent,
  registerStudent as apiRegisterStudent,
  logout as apiLogout,
} from "./auth-service";
import { clearCsrfToken } from "@/lib/auth/token-storage";
import type {
  AdminLoginCredentials,
  LoginCredentials,
  RegisterCredentials,
  UserProfile,
} from "./types";
import { useRouter, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { LogOutIcon, LockIcon } from "@/components/ui/icons";

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isStudent: boolean;
  refreshUser: () => Promise<void>;
  loginAdmin: (creds: AdminLoginCredentials) => Promise<void>;
  loginStudent: (creds: LoginCredentials) => Promise<void>;
  registerStudent: (creds: RegisterCredentials) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    try {
      const current = await getCurrentUser();
      setUser(current);
      // Restore the in-memory CSRF token across page reloads for active sessions
      if (current) {
        try {
          await fetchCsrfToken();
        } catch {
          // Non-fatal if CSRF endpoint fails during background initialization
        }
      }
    } catch {
      setUser(null);
      clearCsrfToken();
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const loginAdmin = useCallback(async (creds: AdminLoginCredentials) => {
    setIsLoading(true);
    try {
      const response = await apiLoginAdmin(creds);
      setUser(response.user);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loginStudent = useCallback(async (creds: LoginCredentials) => {
    setIsLoading(true);
    try {
      const response = await apiLoginStudent(creds);
      setUser(response.user);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const registerStudent = useCallback(async (creds: RegisterCredentials) => {
    setIsLoading(true);
    try {
      const response = await apiRegisterStudent(creds);
      setUser(response.user);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      setUser(null);
      clearCsrfToken();
    }
  }, []);

  const isAuthenticated = !!user;
  const isAdmin = user?.role === "ROLE_ADMIN";
  const isStudent = user?.role === "ROLE_STUDENT";

  const contextValue = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated,
      isAdmin,
      isStudent,
      refreshUser,
      loginAdmin,
      loginStudent,
      registerStudent,
      logout,
    }),
    [
      user,
      isLoading,
      isAuthenticated,
      isAdmin,
      isStudent,
      refreshUser,
      loginAdmin,
      loginStudent,
      registerStudent,
      logout,
    ]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isAuthenticated, isAdmin, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !isAuthenticated && pathname !== "/admin/login") {
      const returnUrl = encodeURIComponent(pathname);
      router.push(`/admin/login?returnUrl=${returnUrl}`);
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6 space-y-4">
        <div className="w-full max-w-md p-6 bg-white rounded-lg border border-slate-200 shadow-sm space-y-4">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (isAuthenticated && !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3 text-red-600">
            <LockIcon size={24} />
            <h2 className="text-lg font-bold text-slate-900">Access Denied</h2>
          </div>
          <Alert variant="error" title="Administrator Role Required">
            You are authenticated as <strong>{user?.username}</strong>, but this portal requires
            administrative privileges.
          </Alert>
          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await logout();
                router.push("/admin/login");
              }}
            >
              <LogOutIcon size={16} /> Sign in as Admin
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function StudentGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading, isAuthenticated, isStudent, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !isAuthenticated && pathname !== "/login" && pathname !== "/register") {
      const returnUrl = encodeURIComponent(pathname);
      router.push(`/login?returnUrl=${returnUrl}`);
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  if (pathname === "/login" || pathname === "/register") {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6 space-y-4">
        <div className="w-full max-w-md p-6 bg-white rounded-lg border border-slate-200 shadow-sm space-y-4">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (isAuthenticated && !isStudent) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3 text-amber-600">
            <LockIcon size={24} />
            <h2 className="text-lg font-bold text-slate-900">Candidate Portal</h2>
          </div>
          <Alert variant="warning" title="Student Role Required">
            You are currently signed in as administrator <strong>{user?.username}</strong>. This
            assessment portal is designated for student candidates.
          </Alert>
          <div className="flex justify-between items-center gap-3 pt-2">
            <Button variant="outline" size="sm" onClick={() => router.push("/admin/tests")}>
              Admin Dashboard
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await logout();
                router.push("/login");
              }}
            >
              <LogOutIcon size={16} /> Sign in as Student
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
