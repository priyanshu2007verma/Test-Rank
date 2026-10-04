"use client";

import { useState, useEffect, useRef, useCallback } from "react";

export interface ExamTimerOptions {
  expiresAt: string;
  serverTime: string;
  onExpire?: () => void;
}

export interface ExamTimerResult {
  remainingSeconds: number;
  formattedTime: string;
  isWarning: boolean;
  isCritical: boolean;
  isExpired: boolean;
  isReady: boolean;
}

/**
 * Safely parse an ISO datetime string into UTC epoch milliseconds.
 *
 * Rules:
 * - Returns null if string is empty, null, or invalid.
 * - Handles timestamps with 'Z' suffix (e.g. 2026-10-04T05:21:34.841433Z).
 * - Handles timestamps with explicit timezone offset (e.g. +00:00 or -05:00).
 * - Defensively treats legacy timezone-less strings (e.g. 2026-10-04T05:21:34.841433)
 *   as UTC by appending 'Z' rather than allowing browser to interpret as local time.
 */
export function parseUtcTimestamp(isoStr: string | null | undefined): number | null {
  if (!isoStr || typeof isoStr !== "string") {
    return null;
  }
  const trimmed = isoStr.trim();
  if (!trimmed) {
    return null;
  }

  // Check if timezone indicator is already present (Z or +/-offset)
  const hasTimezone = /([zZ]|[+-]\d{2}(:?\d{2})?)$/.test(trimmed);
  const normalized = hasTimezone ? trimmed : `${trimmed}Z`;

  const ms = new Date(normalized).getTime();
  if (isNaN(ms)) {
    return null;
  }
  return ms;
}

/**
 * Format total seconds into HH:MM:SS or MM:SS string representation.
 */
export function formatExamTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, "0");

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Calculate remaining seconds against server clock offset.
 * Returns null if timestamp inputs are invalid.
 */
export function calculateRemainingExamSeconds(
  expiresAtStr: string,
  serverClockOffsetMs: number
): number | null {
  const expiresMs = parseUtcTimestamp(expiresAtStr);
  if (expiresMs === null) {
    return null;
  }
  const currentServerMs = Date.now() + serverClockOffsetMs;
  const diffMs = expiresMs - currentServerMs;
  return Math.max(0, Math.floor(diffMs / 1000));
}

export function useExamTimer({
  expiresAt,
  serverTime,
  onExpire,
}: ExamTimerOptions): ExamTimerResult {
  // Server clock offset against local machine time: serverMs - localMs
  const offsetRef = useRef<number>(0);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  // Single-fire guard for onExpire
  const hasFiredExpireRef = useRef<boolean>(false);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const [isReady, setIsReady] = useState<boolean>(false);

  const calculateRemainingSeconds = useCallback((): number | null => {
    return calculateRemainingExamSeconds(expiresAt, offsetRef.current);
  }, [expiresAt]);

  useEffect(() => {
    // 1. Guard against empty / uninitialized timing props
    if (!expiresAt || !serverTime) {
      return;
    }

    const parsedExpiresMs = parseUtcTimestamp(expiresAt);
    const parsedServerMs = parseUtcTimestamp(serverTime);

    // If either timestamp is invalid, stay in safe/loading state
    if (parsedExpiresMs === null || parsedServerMs === null) {
      return;
    }

    // 2. Compute clock offset between server and local machine
    const localMs = Date.now();
    offsetRef.current = parsedServerMs - localMs;

    // 3. Compute initial remaining seconds using the calculated offset
    const currentServerMs = localMs + offsetRef.current;
    const initialDiffMs = parsedExpiresMs - currentServerMs;
    const initial = Math.max(0, Math.floor(initialDiffMs / 1000));

    setRemainingSeconds(initial);
    setIsReady(true);

    // If genuine remaining time is <= 0 from the start, mark expired and fire once
    if (initial <= 0) {
      setIsExpired(true);
      if (!hasFiredExpireRef.current) {
        hasFiredExpireRef.current = true;
        onExpireRef.current?.();
      }
      return;
    }

    // Reset expiry flag if we loaded valid time with remaining > 0
    setIsExpired(false);

    // 4. Start active countdown interval
    const interval = setInterval(() => {
      const remaining = calculateRemainingSeconds();
      if (remaining === null) {
        return;
      }

      setRemainingSeconds(remaining);
      if (remaining <= 0) {
        setIsExpired(true);
        clearInterval(interval);
        if (!hasFiredExpireRef.current) {
          hasFiredExpireRef.current = true;
          onExpireRef.current?.();
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [expiresAt, serverTime, calculateRemainingSeconds]);

  const isWarning = isReady && remainingSeconds <= 600 && remainingSeconds > 120; // 10 mins
  const isCritical = isReady && remainingSeconds <= 120 && remainingSeconds > 0; // 2 mins

  return {
    remainingSeconds,
    formattedTime: formatExamTime(remainingSeconds),
    isWarning,
    isCritical,
    isExpired,
    isReady,
  };
}
