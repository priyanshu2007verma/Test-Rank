import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeError } from "../src/lib/error-utils";
import { ApiClientError } from "../src/lib/api-client";

describe("Error Utility Normalization", () => {
  it("normalizes standard Error objects", () => {
    const err = new Error("Network connection dropped");
    const result = normalizeError(err);
    assert.equal(result.message, "Network connection dropped");
    assert.equal(result.statusCode, 0);
    assert.deepEqual(result.errors, []);
  });

  it("normalizes ApiClientError with string details", () => {
    const err = new ApiClientError(
      "Validation failed",
      "VALIDATION_ERROR",
      422,
      "req-12345",
      ["Question count must be at least 1", "Total marks must be > 0"]
    );
    const result = normalizeError(err);
    assert.equal(result.message, "Validation failed");
    assert.equal(result.statusCode, 422);
    assert.equal(result.requestId, "req-12345");
    assert.equal(result.errors.length, 2);
    assert.equal(result.errors[0], "Question count must be at least 1");
    assert.equal(result.errors[1], "Total marks must be > 0");
  });

  it("normalizes ApiClientError with object details", () => {
    const err = new ApiClientError(
      "Validation failed",
      "VALIDATION_ERROR",
      422,
      "req-abc",
      [
        { field: "title", message: "Title too short" },
        { loc: ["body", "duration_minutes"], msg: "Duration must be positive" },
      ]
    );
    const result = normalizeError(err);
    assert.equal(result.errors.length, 2);
    assert.equal(result.errors[0], "title: Title too short");
    assert.equal(result.errors[1], "body.duration_minutes: Duration must be positive");
  });

  it("parses stringified Python dict or JSON in message safely", () => {
    const err = new ApiClientError(
      "{'message': 'Cannot publish test', 'errors': ['At least 1 question is required', 'Schedule is inverted']}",
      "HTTP_422",
      422,
      "req-xyz"
    );
    const result = normalizeError(err);
    assert.equal(result.message, "Cannot publish test");
    assert.equal(result.errors.length, 2);
    assert.equal(result.errors[0], "At least 1 question is required");
    assert.equal(result.errors[1], "Schedule is inverted");
  });

  it("maps 401 Unauthorized to safe user-friendly guidance", () => {
    const err = new ApiClientError("Unauthorized", "UNAUTHORIZED", 401);
    const result = normalizeError(err);
    assert.equal(result.message, "Your session has expired. Please sign in again.");
    assert.equal(result.statusCode, 401);
  });

  it("maps 403 Forbidden to permission guidance", () => {
    const err = new ApiClientError("Forbidden", "FORBIDDEN", 403);
    const result = normalizeError(err);
    assert.equal(result.message, "You do not have permission to perform this administrative action.");
    assert.equal(result.statusCode, 403);
  });

  it("maps 404 Not Found to missing resource message", () => {
    const err = new ApiClientError("Not found", "NOT_FOUND", 404);
    const result = normalizeError(err);
    assert.equal(result.message, "The requested resource was not found. It may have been archived or deleted.");
  });

  it("maps 500 Internal Server Error to safe message without leaking stack traces", () => {
    const err = new ApiClientError(
      "Traceback (most recent call last): File 'server.py' in execute...",
      "INTERNAL_SERVER_ERROR",
      500,
      "req-err-99"
    );
    const result = normalizeError(err);
    assert.equal(result.message, "A server error occurred. Please try again or contact support with the Request ID.");
    assert.equal(result.requestId, "req-err-99");
  });
});
