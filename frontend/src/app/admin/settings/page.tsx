"use client";

import React, { useCallback, useEffect, useState } from "react";

import { getAdminPlatformSettings, type AdminPlatformSettingsResponse } from "@/features/admin-ops";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

import {
  SettingsIcon,
  ShieldIcon,
  LayersIcon,
  RefreshCwIcon,
  AlertCircleIcon,
  CheckCircleIcon,
} from "@/components/ui/icons";

function formatKey(key: string) {
  return key
    .replace(/_/g, " ")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatValue(value: unknown) {
  if (typeof value === "boolean") {
    return value ? "Enabled" : "Disabled";
  }

  if (value === null || value === undefined || value === "") {
    return "Not configured";
  }

  return String(value);
}

function valueTone(value: unknown) {
  if (typeof value === "boolean") {
    return value ? "text-emerald-600" : "text-slate-400";
  }

  return "text-slate-900";
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminPlatformSettingsResponse | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const data = await getAdminPlatformSettings();
      setSettings(data);
    } catch {
      setErrorMsg("Failed to load platform operational settings.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  return (
    <div
      className="min-h-full pb-16"
      style={{
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <div className="space-y-8">
        {/* ================================================================ */}
        {/* HEADER                                                           */}
        {/* ================================================================ */}

        <header className="flex flex-col gap-5 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-600">
              <SettingsIcon size={13} />
              System / Configuration
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Settings
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Read-only platform configuration, security policies, and assessment engine invariants.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchSettings}
            disabled={isLoading}
            className="w-fit"
          >
            <RefreshCwIcon size={14} className={isLoading ? "mr-2 animate-spin" : "mr-2"} />
            Refresh
          </Button>
        </header>

        {/* ================================================================ */}
        {/* ERROR                                                            */}
        {/* ================================================================ */}

        {errorMsg && (
          <Alert variant="error">
            <AlertCircleIcon size={16} />

            <div className="flex-1 text-sm">{errorMsg}</div>

            <Button variant="outline" size="sm" onClick={fetchSettings}>
              Retry
            </Button>
          </Alert>
        )}

        {/* ================================================================ */}
        {/* LOADING                                                          */}
        {/* ================================================================ */}

        {isLoading ? (
          <div className="space-y-5">
            <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr]">
              <Skeleton className="h-48 rounded-2xl" />
              <Skeleton className="h-48 rounded-2xl" />
              <Skeleton className="h-48 rounded-2xl" />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <Skeleton className="h-80 rounded-2xl" />
              <Skeleton className="h-80 rounded-2xl" />
            </div>
          </div>
        ) : settings ? (
          <>
            {/* ============================================================ */}
            {/* SYSTEM SNAPSHOT                                              */}
            {/* ============================================================ */}

            <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr_1fr]">
              {/* Runtime */}
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 p-6 text-white">
                <div className="absolute right-0 top-0 h-36 w-36 translate-x-1/3 -translate-y-1/3 rounded-full border-[20px] border-slate-800" />

                <div className="relative">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                      Runtime Environment
                    </span>

                    <LayersIcon size={17} className="text-blue-400" />
                  </div>

                  <div className="mt-6 flex items-end gap-3">
                    <span className="text-3xl font-semibold tracking-tight">
                      {settings.environment.toUpperCase()}
                    </span>

                    <span className="mb-1.5 rounded-full border border-slate-700 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                      Active
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-800 pt-4">
                    <div>
                      <span className="text-[9px] uppercase tracking-[0.1em] text-slate-500">
                        Application
                      </span>

                      <p className="mt-1 truncate text-xs font-medium text-slate-200">
                        {settings.app_name}
                      </p>
                    </div>

                    <div>
                      <span className="text-[9px] uppercase tracking-[0.1em] text-slate-500">
                        Version
                      </span>

                      <p className="mt-1 font-mono text-xs font-medium text-slate-200">
                        {settings.version}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Database */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                    Database
                  </span>

                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                </div>

                <div className="mt-6">
                  <span className="text-[9px] uppercase tracking-[0.1em] text-slate-400">
                    Active dialect
                  </span>

                  <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-950">
                    {settings.database_dialect}
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4">
                  <span className="text-[9px] uppercase tracking-[0.1em] text-slate-400">
                    API Prefix
                  </span>

                  <p className="mt-1 font-mono text-xs font-medium text-slate-700">
                    {settings.api_prefix}
                  </p>
                </div>
              </div>

              {/* Admin security */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                    Administrator Access
                  </span>

                  <ShieldIcon size={16} className="text-blue-600" />
                </div>

                <div className="mt-6 flex items-end gap-2">
                  <span className="text-4xl font-semibold tracking-tight text-slate-950">
                    {settings.admin_identities.length}
                  </span>

                  <span className="mb-1.5 text-sm text-slate-400">configured identities</span>
                </div>

                <div className="mt-5 flex items-center gap-2 text-xs text-emerald-600">
                  <CheckCircleIcon size={14} />
                  Fixed administrator configuration
                </div>
              </div>
            </section>

            {/* ============================================================ */}
            {/* CONFIGURATION AREA                                           */}
            {/* ============================================================ */}

            <section>
              <div className="mb-5 flex items-end justify-between border-b border-slate-200 pb-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                    Configuration
                  </p>

                  <h2 className="mt-1 text-lg font-semibold text-slate-950">Platform policies</h2>
                </div>

                <Badge variant="neutral" size="sm" className="font-mono">
                  READ ONLY
                </Badge>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                {/* ======================================================== */}
                {/* ADMIN IDENTITIES                                         */}
                {/* ======================================================== */}

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 px-5 py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100">
                          <ShieldIcon size={16} className="text-slate-700" />
                        </div>

                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            Administrator identities
                          </h3>

                          <p className="mt-0.5 text-xs text-slate-500">
                            Fixed privileged access configuration.
                          </p>
                        </div>
                      </div>

                      <Badge variant="success" size="sm">
                        {settings.admin_identities.length} CONFIGURED
                      </Badge>
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                      <div className="flex items-start gap-3">
                        <ShieldIcon size={15} className="mt-0.5 shrink-0 text-blue-600" />

                        <p className="text-xs leading-5 text-blue-800">
                          Fixed administrator identity configuration. Password hashes are verified
                          securely and are not exposed through the platform API.
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {settings.admin_identities.map((adminName, index) => (
                        <div
                          key={adminName || index}
                          className="flex items-center justify-between gap-4 p-4"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-500">
                              {index + 1}
                            </div>

                            <div className="min-w-0">
                              <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                                ADMIN_{index + 1}
                              </p>

                              <p className="mt-1 truncate font-mono text-xs font-semibold text-slate-800">
                                {adminName || "Configured"}
                              </p>
                            </div>
                          </div>

                          <Badge
                            variant="neutral"
                            size="sm"
                            className="shrink-0 font-mono text-[9px]"
                          >
                            ARGON2ID
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* ======================================================== */}
                {/* AUTH POLICY                                               */}
                {/* ======================================================== */}

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 px-5 py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50">
                          <ShieldIcon size={16} className="text-emerald-600" />
                        </div>

                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            Authentication &amp; session
                          </h3>

                          <p className="mt-0.5 text-xs text-slate-500">
                            Current authentication policy parameters.
                          </p>
                        </div>
                      </div>

                      <Badge variant="success" size="sm">
                        HARDENED
                      </Badge>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {Object.entries(settings.auth_policy).map(([key, value]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-6 px-5 py-3.5"
                      >
                        <span className="text-xs text-slate-500">{formatKey(key)}</span>

                        <span
                          className={`text-right font-mono text-xs font-semibold ${valueTone(
                            value
                          )}`}
                        >
                          {formatValue(value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* ======================================================== */}
                {/* ASSESSMENT POLICY                                        */}
                {/* ======================================================== */}

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-2">
                  <div className="border-b border-slate-100 px-5 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50">
                          <LayersIcon size={16} className="text-blue-600" />
                        </div>

                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            Assessment delivery invariants
                          </h3>

                          <p className="mt-0.5 text-xs text-slate-500">
                            Server-authoritative assessment engine parameters and defaults.
                          </p>
                        </div>
                      </div>

                      <Badge variant="neutral" size="sm" className="w-fit font-mono">
                        SERVER-AUTHORITATIVE
                      </Badge>
                    </div>
                  </div>

                  <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    {Object.entries(settings.assessment_defaults).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between gap-6 px-5 py-4">
                        <span className="text-xs text-slate-500">{formatKey(key)}</span>

                        <span
                          className={`text-right font-mono text-xs font-semibold ${valueTone(
                            value
                          )}`}
                        >
                          {formatValue(value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </section>

            {/* ============================================================ */}
            {/* SYSTEM INFORMATION                                           */}
            {/* ============================================================ */}

            <section className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Runtime information</h3>

                  <p className="mt-0.5 text-xs text-slate-500">
                    Current environment identifiers exposed by the platform diagnostics endpoint.
                  </p>
                </div>

                <Badge variant="neutral" size="sm" className="font-mono">
                  DIAGNOSTICS
                </Badge>
              </div>

              <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
                <div className="p-5">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    Application
                  </span>

                  <p className="mt-2 truncate text-sm font-semibold text-slate-900">
                    {settings.app_name}
                  </p>
                </div>

                <div className="p-5">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    Version
                  </span>

                  <p className="mt-2 font-mono text-sm font-semibold text-slate-900">
                    {settings.version}
                  </p>
                </div>

                <div className="p-5">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    Database
                  </span>

                  <p className="mt-2 font-mono text-sm font-semibold text-slate-900">
                    {settings.database_dialect}
                  </p>
                </div>

                <div className="p-5">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    API Prefix
                  </span>

                  <p className="mt-2 break-all font-mono text-sm font-semibold text-slate-900">
                    {settings.api_prefix}
                  </p>
                </div>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
