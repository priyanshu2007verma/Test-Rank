import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseUtcTimestamp,
  formatExamTime,
  calculateRemainingExamSeconds,
} from "../src/features/test-taking/use-exam-timer";

describe("Phase 10: Exam Timer Timestamp Parsing & Defensive UTC Handling", () => {
  it("parses explicit UTC timestamp ending with Z correctly", () => {
    const isoWithZ = "2026-10-04T05:21:34.841433Z";
    const parsed = parseUtcTimestamp(isoWithZ);
    assert.notEqual(parsed, null);
    assert.equal(typeof parsed, "number");

    // Verify it matches expected UTC Date parsing
    const expected = Date.UTC(2026, 9, 4, 5, 21, 34, 841);
    assert.equal(parsed, expected);
  });

  it("parses explicit +00:00 timestamp correctly", () => {
    const isoWithOffset = "2026-10-04T05:21:34.841433+00:00";
    const isoWithZ = "2026-10-04T05:21:34.841433Z";

    const parsedOffset = parseUtcTimestamp(isoWithOffset);
    const parsedZ = parseUtcTimestamp(isoWithZ);

    assert.notEqual(parsedOffset, null);
    assert.equal(parsedOffset, parsedZ);
  });

  it("defensively interprets timezone-less legacy timestamp as UTC", () => {
    const legacyNaive = "2026-10-04T05:21:34.841433";
    const canonicalZ = "2026-10-04T05:21:34.841433Z";

    const parsedLegacy = parseUtcTimestamp(legacyNaive);
    const parsedCanonical = parseUtcTimestamp(canonicalZ);

    assert.notEqual(parsedLegacy, null);
    // Legacy timestamp must NOT be parsed as local time; it must match the UTC timestamp
    assert.equal(parsedLegacy, parsedCanonical);
  });

  it("returns null for empty expiresAt", () => {
    assert.equal(parseUtcTimestamp(""), null);
    assert.equal(parseUtcTimestamp("   "), null);
    assert.equal(parseUtcTimestamp(null), null);
    assert.equal(parseUtcTimestamp(undefined), null);
  });

  it("returns null for invalid timestamps", () => {
    assert.equal(parseUtcTimestamp("invalid-iso-string"), null);
    assert.equal(parseUtcTimestamp("2026-99-99T99:99:99"), null);
  });
});

describe("Phase 10: Exam Timer Remaining Duration & Expiry Logic", () => {
  it("calculates approximately 600 seconds for a valid 10-minute UTC expiry", () => {
    const now = Date.now();
    const serverTimeStr = new Date(now).toISOString();
    const expiresAtStr = new Date(now + 600 * 1000).toISOString();

    const serverMs = parseUtcTimestamp(serverTimeStr)!;
    const localMs = now;
    const clockOffsetMs = serverMs - localMs;

    const remaining = calculateRemainingExamSeconds(expiresAtStr, clockOffsetMs);

    assert.notEqual(remaining, null);
    // Should be exactly 600 or within 1 second of 600
    assert.ok(remaining! >= 599 && remaining! <= 600);
  });

  it("does not calculate remaining time or treat as expired when expiresAt is empty", () => {
    const clockOffsetMs = 0;
    const remaining = calculateRemainingExamSeconds("", clockOffsetMs);
    assert.equal(remaining, null);
  });

  it("does not calculate remaining time or treat as expired when timestamp is invalid", () => {
    const clockOffsetMs = 0;
    const remaining = calculateRemainingExamSeconds("garbage-timestamp", clockOffsetMs);
    assert.equal(remaining, null);
  });

  it("formats exam seconds correctly into HH:MM:SS or MM:SS", () => {
    assert.equal(formatExamTime(600), "10:00");
    assert.equal(formatExamTime(3600), "01:00:00");
    assert.equal(formatExamTime(75), "01:15");
    assert.equal(formatExamTime(0), "00:00");
  });
});

describe("Phase 10: Single-Fire Expiry & State Guard Semantics", () => {
  it("ensures onExpire callback fires only once and avoids repetition on re-render", () => {
    let expireCallCount = 0;
    const onExpire = () => {
      expireCallCount += 1;
    };

    // Simulate timer lifecycle logic
    let hasFiredExpire = false;

    function triggerExpiryCheck(remainingSeconds: number | null) {
      if (remainingSeconds === null) {
        // Uninitialized or invalid: DO NOT fire
        return;
      }
      if (remainingSeconds <= 0) {
        if (!hasFiredExpire) {
          hasFiredExpire = true;
          onExpire();
        }
      }
    }

    // Step 1: Initial mount with empty/null timing
    triggerExpiryCheck(null);
    assert.equal(expireCallCount, 0, "Must not fire on empty initial mount");

    // Step 2: Valid countdown active
    triggerExpiryCheck(599);
    assert.equal(expireCallCount, 0, "Must not fire during active countdown");

    // Step 3: Countdown genuinely reaches zero
    triggerExpiryCheck(0);
    assert.equal(expireCallCount, 1, "Must fire once when countdown reaches 0");

    // Step 4: Component re-renders or next interval ticks at 0
    triggerExpiryCheck(0);
    triggerExpiryCheck(-1);
    assert.equal(expireCallCount, 1, "Must not fire repeatedly on subsequent checks");
  });
});
