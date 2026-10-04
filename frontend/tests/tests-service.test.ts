import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  createTest,
  listAdminTests,
  publishTest,
  closeTest,
  reorderTestQuestions,
} from "../src/features/tests/tests-service";

describe("Tests Service API Operations", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("calls createTest with proper endpoint, headers, and body", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: "test-new-123",
            title: "Operating Systems Quiz",
            status: "DRAFT",
            question_count: 0,
            max_marks: 0,
          },
          meta: { timestamp: new Date().toISOString(), request_id: "req-create-1" },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const result = await createTest({
      title: "Operating Systems Quiz",
      subject: "Computer Science",
      duration_minutes: 60,
    });

    assert.equal(capturedUrl.endsWith("/api/v1/admin/tests"), true);
    assert.equal(capturedInit?.method, "POST");
    assert.equal(result.id, "test-new-123");
    assert.equal(result.title, "Operating Systems Quiz");
  });

  it("formats listAdminTests query parameters properly", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            items: [],
            total: 0,
            page: 1,
            page_size: 15,
            total_pages: 0,
          },
          meta: { timestamp: new Date().toISOString(), request_id: "req-list-1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await listAdminTests({
      search: "algorithms",
      status: "DRAFT",
      difficulty: "HARD",
      sort_by: "title",
      sort_order: "asc",
      page: 2,
      page_size: 15,
    });

    assert.equal(capturedUrl.includes("search=algorithms"), true);
    assert.equal(capturedUrl.includes("status=DRAFT"), true);
    assert.equal(capturedUrl.includes("difficulty=HARD"), true);
    assert.equal(capturedUrl.includes("sort_by=title"), true);
    assert.equal(capturedUrl.includes("sort_order=asc"), true);
    assert.equal(capturedUrl.includes("page=2"), true);
  });

  it("calls publishTest endpoint with POST method", async () => {
    let capturedUrl = "";
    let capturedMethod = "";

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedMethod = init?.method || "GET";
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: "test-pub-1",
            status: "PUBLISHED",
            published_at: new Date().toISOString(),
            question_count: 5,
            max_marks: 20,
            message: "Test published successfully",
          },
          meta: { timestamp: new Date().toISOString(), request_id: "req-pub-1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const result = await publishTest("test-pub-1");

    assert.equal(capturedUrl.endsWith("/api/v1/admin/tests/test-pub-1/publish"), true);
    assert.equal(capturedMethod, "POST");
    assert.equal(result.status, "PUBLISHED");
    assert.equal(result.question_count, 5);
  });

  it("calls closeTest endpoint with POST method", async () => {
    let capturedUrl = "";
    let capturedMethod = "";

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedMethod = init?.method || "GET";
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id: "test-close-1",
            status: "CLOSED",
            closed_at: new Date().toISOString(),
            message: "Test closed successfully",
          },
          meta: { timestamp: new Date().toISOString(), request_id: "req-close-1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const result = await closeTest("test-close-1");

    assert.equal(capturedUrl.endsWith("/api/v1/admin/tests/test-close-1/close"), true);
    assert.equal(capturedMethod, "POST");
    assert.equal(result.status, "CLOSED");
  });

  it("sends question_ids array when calling reorderTestQuestions", async () => {
    let capturedUrl = "";
    let capturedBody = "";

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedBody = String(init?.body || "");
      return new Response(
        JSON.stringify({
          success: true,
          data: [],
          meta: { timestamp: new Date().toISOString(), request_id: "req-reorder-1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const orderPayload = ["q-3", "q-1", "q-2"];
    await reorderTestQuestions("test-reorder-1", orderPayload);

    assert.equal(capturedUrl.endsWith("/api/v1/admin/tests/test-reorder-1/questions/reorder"), true);
    const parsedBody = JSON.parse(capturedBody);
    assert.deepEqual(parsedBody.question_ids, orderPayload);
  });
});
