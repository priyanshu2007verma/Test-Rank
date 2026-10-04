"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { useAuth } from "@/features/auth/AuthContext";

import {
  LayersIcon,
  BookOpenIcon,
  BarChartIcon,
  LogOutIcon,
  MenuIcon,
  XIcon,
  HomeIcon,
  UsersIcon,
  ClipboardListIcon,
  FileTextIcon,
  ShieldIcon,
  SettingsIcon,
  AlertTriangleIcon,
} from "@/components/ui/icons";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const workspaceNav = [
    {
      name: "Assessments",
      href: "/admin/tests",
      icon: LayersIcon,
      active: pathname.startsWith("/admin/tests"),
    },
    {
      name: "Question Bank",
      href: "/admin/questions",
      icon: BookOpenIcon,
      active: pathname.startsWith("/admin/questions"),
    },
  ];

  const peopleNav = [
    {
      name: "Candidates",
      href: "/admin/students",
      icon: UsersIcon,
      active: pathname.startsWith("/admin/students"),
    },
    {
      name: "Attempts",
      href: "/admin/attempts",
      icon: ClipboardListIcon,
      active: pathname.startsWith("/admin/attempts"),
    },
    {
      name: "Results",
      href: "/admin/results",
      icon: FileTextIcon,
      active: pathname.startsWith("/admin/results"),
    },
  ];

  const insightsNav = [
    {
      name: "Analytics",
      href: "/admin/analytics",
      icon: BarChartIcon,
      active: pathname.startsWith("/admin/analytics"),
    },
  ];

  const governanceNav = [
    {
      name: "Audit Logs",
      href: "/admin/audit-logs",
      icon: ShieldIcon,
      active: pathname.startsWith("/admin/audit-logs"),
    },
    {
      name: "Security",
      href: "/admin/security",
      icon: AlertTriangleIcon,
      active: pathname.startsWith("/admin/security"),
    },
    {
      name: "Settings",
      href: "/admin/settings",
      icon: SettingsIcon,
      active: pathname.startsWith("/admin/settings"),
    },
  ];

  const handleLogout = async () => {
    await logout();
    router.push("/admin/login");
  };

  const renderNavGroup = (label: string, items: typeof workspaceNav) => {
    return (
      <div className="space-y-1">
        <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
          {label}
        </div>

        {items.map((item) => {
          const Icon = item.icon;

          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={`
                group relative flex items-center gap-3
                rounded-md px-3 py-2.5
                text-[13px] font-medium
                transition-all duration-150
                ${
                  item.active
                    ? "bg-slate-100 text-slate-950"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                }
              `}
            >
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-r bg-blue-600"
                />
              )}

              <Icon
                size={16}
                className={
                  item.active
                    ? "text-blue-600"
                    : "text-slate-400 transition-colors group-hover:text-slate-700"
                }
              />

              <span>{item.name}</span>
            </Link>
          );
        })}
      </div>
    );
  };

  return (
    <div
      className="min-h-screen bg-[#f5f7fa] text-slate-900 md:flex"
      style={{
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      {/* =========================================================
          MOBILE HEADER
      ========================================================= */}

      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
        <Link
          href="/admin"
          className="flex items-center gap-2.5"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-slate-950 text-[10px] font-bold text-white">
            TR
          </div>

          <div>
            <div className="text-[13px] font-semibold tracking-[-0.01em] text-slate-950">
              TESTRANK
            </div>

            <div className="text-[8px] font-medium uppercase tracking-[0.16em] text-slate-400">
              Admin Console
            </div>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <XIcon size={19} /> : <MenuIcon size={19} />}
        </button>
      </header>

      {/* =========================================================
          MOBILE BACKDROP
      ========================================================= */}

      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/30 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* =========================================================
          SIDEBAR
      ========================================================= */}

      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col
          border-r border-slate-200 bg-white
          shadow-[1px_0_0_rgba(15,23,42,0.02)]
          transition-transform duration-200
          md:sticky md:top-0 md:h-screen md:translate-x-0
          ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
      >
        {/* =====================================================
            BRAND
        ===================================================== */}

        <div className="flex h-[72px] shrink-0 items-center border-b border-slate-200 px-5">
          <Link
            href="/admin"
            className="flex items-center gap-3"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-sm bg-slate-950 text-[10px] font-bold tracking-tight text-white">
              TR
            </div>

            <div>
              <div className="text-[14px] font-semibold tracking-[-0.02em] text-slate-950">
                TESTRANK
              </div>

              <div className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.16em] text-slate-400">
                Admin Console
              </div>
            </div>
          </Link>
        </div>

        {/* =====================================================
            NAVIGATION
        ===================================================== */}

        <nav className="flex-1 overflow-y-auto px-3 py-6">
          {/* Overview */}
          <div className="mb-7">
            <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Overview
            </div>

            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className={`
                group relative flex items-center gap-3
                rounded-md px-3 py-2.5
                text-[13px] font-medium
                transition-all duration-150
                ${
                  pathname === "/admin"
                    ? "bg-slate-100 text-slate-950"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                }
              `}
            >
              {pathname === "/admin" && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-r bg-blue-600"
                />
              )}

              <HomeIcon
                size={16}
                className={
                  pathname === "/admin"
                    ? "text-blue-600"
                    : "text-slate-400 group-hover:text-slate-700"
                }
              />

              <span>Dashboard</span>
            </Link>
          </div>

          <div className="space-y-7">
            {renderNavGroup("Workspace", workspaceNav)}
            {renderNavGroup("People", peopleNav)}
            {renderNavGroup("Intelligence", insightsNav)}
            {renderNavGroup("Governance", governanceNav)}
          </div>
        </nav>

        {/* =====================================================
            USER FOOTER
        ===================================================== */}

        <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-950 text-[11px] font-semibold text-white">
              {(user?.username || "A").charAt(0).toUpperCase()}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-semibold text-slate-900">
                {user?.username || "Administrator"}
              </p>

              <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.12em] text-slate-400">
                Administrator
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <LogOutIcon size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* =========================================================
          MAIN WORKSPACE
      ========================================================= */}

      <div className="min-w-0 flex-1">
        <main className="mx-auto min-h-screen w-full max-w-[1440px] px-5 py-6 sm:px-7 md:px-10 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
