"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import {
  ShieldIcon,
  AlertTriangleIcon,
  UsersIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  RefreshCwIcon,
} from "@/components/ui/icons";
import { listSecuritySignals } from "./security-service";
import type { PaginatedSecuritySignalsResponse } from "./security-types";

export function SecuritySignalsView() {
  const [data, setData] = useState<PaginatedSecuritySignalsResponse | null>(null);
  const [page, setPage] = useState(1);
  const [signalType, setSignalType] = useState<string>("ALL");
  const [actorId, setActorId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSignals = useCallback(
    async (targetPage: number) => {
      try {
        setLoading(true);
        setError(null);
        const res = await listSecuritySignals({
          page: targetPage,
          page_size: 20,
          signal_type: signalType !== "ALL" ? signalType : undefined,
          actor_id: actorId.trim() || undefined,
        });
        setData(res);
        setPage(targetPage);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load platform security signals.");
      } finally {
        setLoading(false);
      }
    },
    [signalType, actorId]
  );

  useEffect(() => {
    loadSignals(1);
  }, [loadSignals]);

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-lg border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200">
            <ShieldIcon size={24} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Security & Integrity Signals</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time audit telemetry for assessment anomalies and integrity violations.
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => loadSignals(page)}
          disabled={loading}
          className="flex items-center gap-1.5 shrink-0"
        >
          <RefreshCwIcon size={14} className={loading ? "animate-spin" : ""} />
          <span>Refresh Telemetry</span>
        </Button>
      </div>

      {error && (
        <Alert variant="error" className="text-sm">
          {error}
        </Alert>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono font-medium text-slate-400 uppercase">
                Total Signals Logged
              </p>
              <h2 className="text-2xl font-bold text-slate-900 mt-1">
                {summary?.total_signals ?? 0}
              </h2>
            </div>
            <div className="p-2 rounded bg-slate-100 text-slate-600">
              <AlertTriangleIcon size={20} />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono font-medium text-slate-400 uppercase">
                Actors Flagged
              </p>
              <h2 className="text-2xl font-bold text-slate-900 mt-1">
                {summary?.unique_actors_flagged ?? 0}
              </h2>
            </div>
            <div className="p-2 rounded bg-indigo-50 text-indigo-600">
              <UsersIcon size={20} />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono font-medium text-slate-400 uppercase">
                Distinct Signal Types
              </p>
              <h2 className="text-2xl font-bold text-slate-900 mt-1">
                {summary ? Object.keys(summary.signals_by_type).length : 0}
              </h2>
            </div>
            <div className="p-2 rounded bg-rose-50 text-rose-600">
              <ShieldIcon size={20} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Controls */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-4 flex flex-col sm:flex-row items-center gap-3">
          <div className="w-full sm:w-72">
            <Select
              label="Signal Type"
              value={signalType}
              onChange={(e) => setSignalType(e.target.value)}
              options={[
                { value: "ALL", label: "All Anomaly Signals" },
                {
                  value: "SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT",
                  label: "Question Not In Attempt",
                },
                {
                  value: "SECURITY_SIGNAL_EXPIRED_MUTATION_ATTEMPT",
                  label: "Post-Expiry Mutation",
                },
                {
                  value: "SECURITY_SIGNAL_RATE_LIMIT_EXCEEDED",
                  label: "Rate Limit Throttled",
                },
              ]}
            />
          </div>

          <div className="w-full sm:w-64">
            <Input
              label="Actor ID Filter"
              placeholder="Search Actor ID..."
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Signals Table */}
      <Card className="border border-slate-200 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 border-b border-slate-100 bg-slate-50/50">
          <CardTitle className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
            Flagged Telemetry Incidents
          </CardTitle>
        </CardHeader>

        <CardContent className="p-0">
          {loading && !data ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading signals...</div>
          ) : !data || data.items.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No security anomalies detected. Platform assessment integrity nominal.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Signal Event</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">IP Address</th>
                    <th className="py-3 px-4">Metadata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {data.items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {new Date(item.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            item.event_type.includes("NOT_IN_ATTEMPT")
                              ? "danger"
                              : item.event_type.includes("EXPIRED")
                                ? "warning"
                                : "neutral"
                          }
                          size="sm"
                        >
                          {item.event_type.replace("SECURITY_SIGNAL_", "")}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div>{item.actor_id.substring(0, 12)}...</div>
                        <div className="text-[10px] text-slate-400">{item.actor_role}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div>{item.target_type}</div>
                        <div className="text-[10px] text-slate-400">
                          {item.target_id?.substring(0, 12)}...
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {item.ip_address || "internal"}
                      </td>
                      <td className="py-3 px-4 text-slate-400 text-[10px]">
                        {JSON.stringify(item.metadata)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data && data.total_pages > 1 && (
            <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>
                Page {data.page} of {data.total_pages} ({data.total} incidents)
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadSignals(data.page - 1)}
                  disabled={data.page <= 1 || loading}
                >
                  <ChevronLeftIcon size={14} />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadSignals(data.page + 1)}
                  disabled={data.page >= data.total_pages || loading}
                >
                  <ChevronRightIcon size={14} />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
