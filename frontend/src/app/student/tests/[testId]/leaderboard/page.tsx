"use client";

import React, { use } from "react";
import Link from "next/link";
import { LeaderboardView } from "@/features/leaderboard/LeaderboardView";
import { ArrowLeftIcon } from "@/components/ui/icons";

interface PageProps {
  params: Promise<{ testId: string }>;
}

export default function StudentTestLeaderboardPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const testId = resolvedParams.testId;

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div>
        <Link
          href={`/student/tests/${testId}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeftIcon size={14} />
          <span>Back to Assessment</span>
        </Link>
      </div>

      <LeaderboardView testId={testId} />
    </div>
  );
}
