"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import {
  TrophyIcon,
  ClockIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  UserIcon,
} from "@/components/ui/icons";
import { getTestLeaderboard } from "./leaderboard-service";
import type { LeaderboardResponse } from "./leaderboard-types";

function formatSeconds(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

interface LeaderboardViewProps {
  testId: string;
}

export function LeaderboardView({ testId }: LeaderboardViewProps) {
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(
    async (targetPage: number) => {
      try {
        setLoading(true);
        setError(null);
        const res = await getTestLeaderboard(testId, targetPage, 20);
        setData(res);
        setPage(targetPage);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Leaderboard is currently unavailable for this assessment."
        );
      } finally {
        setLoading(false);
      }
    },
    [testId]
  );

  useEffect(() => {
    loadLeaderboard(1);
  }, [loadLeaderboard]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {error && (
        <Alert variant="warning" className="text-sm">
          {error}
        </Alert>
      )}

      {loading && !data && (
        <Card className="p-8 text-center text-sm text-slate-500">
          Loading official leaderboard rankings...
        </Card>
      )}

      {data && (
        <>
          {/* Top Banner & Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-lg border border-slate-200 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600 border border-amber-200">
                <TrophyIcon size={24} />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">{data.test_title}</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Official Standard Assessment Leaderboard
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="neutral" size="md">
                {data.total_participants} Candidates Ranked
              </Badge>
              <Badge
                variant={data.ranking_visibility === "IMMEDIATE" ? "success" : "info"}
                size="md"
              >
                {data.ranking_visibility}
              </Badge>
            </div>
          </div>

          {/* Current Student Highlight Banner (if ranked) */}
          {data.current_student_rank && data.current_student_entry && (
            <div className="bg-slate-950 text-white p-5 rounded-xl border border-slate-900 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="h-10 w-10 rounded-lg bg-slate-800 border border-slate-700 text-amber-400 flex items-center justify-center font-bold text-base font-mono">
                  #{data.current_student_rank}
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-mono tracking-wider uppercase block">
                    Your Official Ranking
                  </span>
                  <h2 className="text-base font-bold text-white">
                    {data.current_student_entry.display_name}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-6 text-xs sm:text-sm">
                <div>
                  <div className="text-[10px] text-slate-400 font-mono uppercase">Percentage</div>
                  <div className="font-bold text-emerald-400 font-mono text-base">
                    {data.current_student_entry.percentage}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-mono uppercase">Score</div>
                  <div className="font-bold text-white font-mono text-base">
                    {data.current_student_entry.score} / {data.current_student_entry.max_score}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-mono uppercase">Time Taken</div>
                  <div className="font-bold text-slate-300 font-mono">
                    {formatSeconds(data.current_student_entry.time_taken_seconds)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Leaderboard Table */}
          <Card className="border border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-slate-100 bg-slate-50/50">
              <CardTitle className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Ranked Standings
              </CardTitle>
            </CardHeader>

            <CardContent className="p-0">
              {data.items.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  No verified submissions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4 w-16">Rank</th>
                        <th className="py-3 px-4">Candidate</th>
                        <th className="py-3 px-4 text-right">Percentage</th>
                        <th className="py-3 px-4 text-right">Score</th>
                        <th className="py-3 px-4 text-right">Time Taken</th>
                        <th className="py-3 px-4 text-right">Submitted At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.items.map((entry) => {
                        const isCurrent = entry.is_current_student;
                        return (
                          <tr
                            key={entry.student_id}
                            className={`transition-colors ${
                              isCurrent
                                ? "bg-slate-100/90 font-semibold text-slate-950"
                                : "hover:bg-slate-50 text-slate-800"
                            }`}
                          >
                            <td className="py-3 px-4 font-mono font-bold">
                              {entry.rank === 1 ? (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-xs">
                                  🥇 1
                                </span>
                              ) : entry.rank === 2 ? (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 text-slate-700 text-xs">
                                  🥈 2
                                </span>
                              ) : entry.rank === 3 ? (
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700/20 text-amber-900 text-xs">
                                  🥉 3
                                </span>
                              ) : (
                                `#${entry.rank}`
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <div className="h-6 w-6 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                                  <UserIcon size={12} />
                                </div>
                                <span className="text-slate-900">{entry.display_name}</span>
                                {isCurrent && (
                                  <Badge variant="info" size="sm">
                                    YOU
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                              {entry.percentage}%
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-slate-600">
                              {entry.score} / {entry.max_score}
                            </td>
                            <td className="py-3 px-4 text-right text-slate-500 font-mono">
                              <span className="inline-flex items-center gap-1">
                                <ClockIcon size={12} />
                                {formatSeconds(entry.time_taken_seconds)}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right text-slate-400 font-mono text-[11px]">
                              {new Date(entry.submitted_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination Controls */}
              {data.total_pages > 1 && (
                <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Page {data.page} of {data.total_pages}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => loadLeaderboard(data.page - 1)}
                      disabled={data.page <= 1 || loading}
                    >
                      <ChevronLeftIcon size={14} />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => loadLeaderboard(data.page + 1)}
                      disabled={data.page >= data.total_pages || loading}
                    >
                      <ChevronRightIcon size={14} />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
