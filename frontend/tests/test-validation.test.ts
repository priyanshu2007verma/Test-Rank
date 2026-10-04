import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  validateTestBasicInfo,
  validateTestConfiguration,
  validateTestScheduling,
} from "../src/features/tests/test-validation";

describe("Test Validation Helpers", () => {
  describe("validateTestBasicInfo", () => {
    it("accepts valid basic information", () => {
      const result = validateTestBasicInfo({
        title: "Data Structures & Algorithms Midterm",
        subject: "Computer Science",
        durationMinutes: 60,
        description: "A comprehensive test",
        instructions: "Read questions carefully",
      });
      assert.equal(result.isValid, true);
      assert.deepEqual(result.errors, {});
    });

    it("rejects empty title", () => {
      const result = validateTestBasicInfo({
        title: "   ",
        subject: "Computer Science",
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.title, "Assessment title is required.");
    });

    it("rejects short title (< 3 chars)", () => {
      const result = validateTestBasicInfo({
        title: "AB",
        subject: "Computer Science",
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.title, "Title must be at least 3 characters.");
    });

    it("rejects long title (> 255 chars)", () => {
      const result = validateTestBasicInfo({
        title: "A".repeat(256),
        subject: "Computer Science",
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.title, "Title cannot exceed 255 characters.");
    });

    it("rejects empty subject", () => {
      const result = validateTestBasicInfo({
        title: "Valid Title",
        subject: " ",
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.subject, "Subject is required.");
    });

    it("rejects invalid duration boundaries", () => {
      const result1 = validateTestBasicInfo({
        title: "Valid Title",
        subject: "Valid Subject",
        durationMinutes: 0,
      });
      assert.equal(result1.isValid, false);
      assert.equal(result1.errors.durationMinutes, "Duration must be at least 1 minute.");

      const result2 = validateTestBasicInfo({
        title: "Valid Title",
        subject: "Valid Subject",
        durationMinutes: 1441,
      });
      assert.equal(result2.isValid, false);
      assert.equal(result2.errors.durationMinutes, "Duration cannot exceed 1440 minutes (24 hours).");
    });
  });

  describe("validateTestConfiguration", () => {
    it("accepts valid configuration", () => {
      const result = validateTestConfiguration({
        durationMinutes: 90,
        attemptLimit: 1,
        negativeMarking: true,
        defaultNegativeMarks: 0.5,
      });
      assert.equal(result.isValid, true);
      assert.deepEqual(result.errors, {});
    });

    it("rejects non-positive attempt limit", () => {
      const result = validateTestConfiguration({
        durationMinutes: 60,
        attemptLimit: 0,
        negativeMarking: false,
        defaultNegativeMarks: 0,
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.attemptLimit, "Attempt limit must be at least 1.");
    });

    it("rejects attempt limit greater than 100", () => {
      const result = validateTestConfiguration({
        durationMinutes: 60,
        attemptLimit: 101,
        negativeMarking: false,
        defaultNegativeMarks: 0,
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.attemptLimit, "Attempt limit cannot exceed 100.");
    });

    it("rejects negative numbers for defaultNegativeMarks", () => {
      const result = validateTestConfiguration({
        durationMinutes: 60,
        attemptLimit: 1,
        negativeMarking: true,
        defaultNegativeMarks: -1,
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.defaultNegativeMarks, "Default negative marks cannot be negative.");
    });
  });

  describe("validateTestScheduling", () => {
    it("accepts unscheduled (always available) mode", () => {
      const result = validateTestScheduling({
        hasSchedule: false,
        startTime: "",
        endTime: "",
      });
      assert.equal(result.isValid, true);
    });

    it("accepts valid chronological schedule window", () => {
      const result = validateTestScheduling({
        hasSchedule: true,
        startTime: "2026-10-10T10:00",
        endTime: "2026-10-10T18:00",
      });
      assert.equal(result.isValid, true);
    });

    it("rejects missing start or end time when schedule is enabled", () => {
      const result = validateTestScheduling({
        hasSchedule: true,
        startTime: "2026-10-10T10:00",
        endTime: "",
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.endTime, "End time is required when scheduling is enabled.");
    });

    it("rejects schedule where end time is before or equal to start time", () => {
      const result = validateTestScheduling({
        hasSchedule: true,
        startTime: "2026-10-10T18:00",
        endTime: "2026-10-10T10:00",
      });
      assert.equal(result.isValid, false);
      assert.equal(result.errors.endTime, "End time must be strictly after Start time.");
    });
  });
});
