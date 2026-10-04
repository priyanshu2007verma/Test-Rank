"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { StudentGuard } from "@/features/auth/AuthContext";
import { StudentShell } from "@/layouts/StudentShell";

export default function StudentRootLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isExamScreen = pathname.startsWith("/student/attempts/") && !pathname.endsWith("/result");

  return (
    <StudentGuard>{isExamScreen ? children : <StudentShell>{children}</StudentShell>}</StudentGuard>
  );
}
