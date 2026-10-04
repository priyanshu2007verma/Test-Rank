"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import {
  LayersIcon,
  BookOpenIcon,
  BarChartIcon,
  LogOutIcon,
  UserIcon,
  MenuIcon,
  XIcon,
  ChevronDownIcon,
} from "@/components/ui/icons";
import { Badge } from "@/components/ui/badge";
import { NotificationBell } from "@/features/notifications/NotificationBell";

export function StudentShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
    }
    if (profileDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [profileDropdownOpen]);

  const navigation = [
    {
      name: "Dashboard",
      href: "/student",
      icon: BookOpenIcon,
      active: pathname === "/student",
    },
    {
      name: "Available Tests",
      href: "/student/tests",
      icon: LayersIcon,
      active: pathname.startsWith("/student/tests"),
    },
    {
      name: "Analytics",
      href: "/student/analytics",
      icon: BarChartIcon,
      active: pathname.startsWith("/student/analytics"),
    },
  ];

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  const displayName =
    user && "display_name" in user ? user.display_name : user?.username || "Candidate";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900 font-sans">
      {/* Top Header */}
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur-md sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Brand & Left Navigation */}
            <div className="flex items-center gap-8">
              <Link
                href="/student"
                className="flex items-center gap-2.5 group focus:outline-none focus:ring-2 focus:ring-slate-900 rounded-md"
              >
                <div className="h-8 w-8 rounded-lg bg-slate-950 text-white flex items-center justify-center font-bold text-xs shadow-xs ring-1 ring-white/10 group-hover:bg-slate-900 transition-colors">
                  TR
                </div>
                <div className="flex flex-col">
                  <span className="font-bold tracking-tight text-slate-900 text-base leading-none">
                    TESTRANK V2
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono tracking-wider mt-0.5">
                    CANDIDATE PORTAL
                  </span>
                </div>
              </Link>

              {/* Desktop Nav Links */}
              <nav
                className="hidden md:flex items-center space-x-1"
                aria-label="Candidate Navigation"
              >
                {navigation.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-all ${
                        item.active
                          ? "bg-slate-100 text-slate-950 font-semibold shadow-2xs"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                      }`}
                    >
                      <Icon
                        size={16}
                        className={item.active ? "text-slate-900" : "text-slate-400"}
                      />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Right Profile & Logout */}
            <div className="hidden md:flex items-center gap-3">
              <NotificationBell />

              {/* Profile Dropdown */}
              <div className="relative pl-3 border-l border-slate-200" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900 cursor-pointer"
                  aria-expanded={profileDropdownOpen}
                  aria-haspopup="true"
                >
                  <div className="h-8 w-8 rounded-full bg-slate-950 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="text-xs font-semibold text-slate-900 leading-tight">
                      {displayName}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">@{user?.username}</span>
                  </div>
                  <Badge variant="neutral" size="sm" className="ml-0.5 text-[10px] font-mono">
                    STUDENT
                  </Badge>
                  <ChevronDownIcon
                    size={14}
                    className={`text-slate-400 transition-transform ${profileDropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {profileDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg border border-slate-200 shadow-lg py-1 z-50">
                    <div className="px-3 py-2 border-b border-slate-100">
                      <p className="text-xs font-semibold text-slate-900 truncate">{displayName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        @{user?.username} &bull; Student
                      </p>
                    </div>
                    <div className="py-1">
                      <Link
                        href="/student"
                        onClick={() => setProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <BookOpenIcon size={14} className="text-slate-400" />
                        <span>Candidate Dashboard</span>
                      </Link>
                      <Link
                        href="/student/tests"
                        onClick={() => setProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <LayersIcon size={14} className="text-slate-400" />
                        <span>Available Assessments</span>
                      </Link>
                      <Link
                        href="/student/analytics"
                        onClick={() => setProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <BarChartIcon size={14} className="text-slate-400" />
                        <span>Performance Analytics</span>
                      </Link>
                    </div>
                    <div className="border-t border-slate-100 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          handleLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50/70 font-medium transition-colors text-left cursor-pointer"
                      >
                        <LogOutIcon size={14} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Menu Button */}
            <div className="flex items-center md:hidden gap-2">
              <NotificationBell />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="rounded p-1.5 text-slate-600 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900"
                aria-label="Toggle Navigation Menu"
              >
                {mobileMenuOpen ? <XIcon size={20} /> : <MenuIcon size={20} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-2 pb-4 space-y-2">
            <div className="py-2 border-b border-slate-100 mb-2">
              <p className="text-xs font-semibold text-slate-900">{displayName}</p>
              <p className="text-[11px] text-slate-500 font-mono">@{user?.username} (STUDENT)</p>
            </div>
            {navigation.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    item.active
                      ? "bg-slate-100 text-slate-900 font-semibold"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon size={16} />
                  <span>{item.name}</span>
                </Link>
              );
            })}
            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOutIcon size={16} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
