"use client";

import React from "react";
import { AdminGuard } from "@/features/auth/AuthContext";
import { AdminShell } from "@/layouts/AdminShell";
import { usePathname } from "next/navigation";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/admin/login";

  return <AdminGuard>{isLoginPage ? children : <AdminShell>{children}</AdminShell>}</AdminGuard>;
}
