import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  getAdminDashboard,
  listAdminStudents,
  getAdminStudentDetail,
  updateAdminStudentStatus,
  listAdminAttempts,
  getAdminAttemptDetail,
  listAdminResults,
  getAdminResultDetail,
  listAdminAuditLogs,
  getAdminPlatformSettings,
} from "../src/features/admin-ops/admin-ops-service";

describe("Phase 8: Frontend Admin Operations Service", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("fetches admin dashboard operational overview from correct endpoint", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            metrics: {
              total_students: 42,
              active_students: 40,
              inactive_students: 2,
              total_tests: 12,
              draft_tests: 3,
              published_tests: 8,
              closed_tests: 1,
              total_attempts: 150,
              in_progress_attempts: 5,
              submitted_attempts: 140,
              expired_attempts: 5,
              total_results: 140,
              total_questions: 100,
              active_questions: 95,
            },
            recent_attempts: [],
            recent_tests: [],
            recent_audit_events: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const data = await getAdminDashboard();
    assert.equal(capturedUrl.endsWith("/api/v1/admin/dashboard"), true);
    assert.equal(data.metrics.total_students, 42);
    assert.equal(data.metrics.published_tests, 8);
    assert.equal(data.metrics.in_progress_attempts, 5);
  });

  it("formats listAdminStudents query parameters properly", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            items: [],
            total: 0,
            page: 2,
            page_size: 25,
            total_pages: 1,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await listAdminStudents({
      page: 2,
      page_size: 25,
      search: "alex",
      is_active: true,
      sort_by: "username",
      sort_dir: "asc",
    });

    const parsed = new URL(capturedUrl);
    assert.equal(parsed.pathname.endsWith("/admin/students"), true);
    assert.equal(parsed.searchParams.get("page"), "2");
    assert.equal(parsed.searchParams.get("page_size"), "25");
    assert.equal(parsed.searchParams.get("search"), "alex");
    assert.equal(parsed.searchParams.get("is_active"), "true");
    assert.equal(parsed.searchParams.get("sort_by"), "username");
    assert.equal(parsed.searchParams.get("sort_dir"), "asc");
  });

  it("calls updateAdminStudentStatus with PATCH method and payload", async () => {
    let capturedUrl = "";
    let capturedMethod = "";
    let capturedBody = "";

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedMethod = init?.method || "GET";
      capturedBody = String(init?.body || "");
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            student_id: "stud-123",
            user_id: "user-123",
            username: "alex_candidate",
            display_name: "Alex C",
            is_active: false,
            registered_at: "2026-10-01T00:00:00Z",
            total_attempts: 3,
            completed_attempts: 3,
            attempts: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const data = await updateAdminStudentStatus("stud-123", false);
    assert.equal(capturedUrl.endsWith("/api/v1/admin/students/stud-123/status"), true);
    assert.equal(capturedMethod, "PATCH");
    assert.deepEqual(JSON.parse(capturedBody), { is_active: false });
    assert.equal(data.is_active, false);
  });

  it("formats listAdminAttempts query parameters properly", async () => {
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
            page_size: 10,
            total_pages: 1,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await listAdminAttempts({
      status: "IN_PROGRESS",
      student_id: "stud-999",
      test_id: "test-777",
    });

    const parsed = new URL(capturedUrl);
    assert.equal(parsed.pathname.endsWith("/admin/attempts"), true);
    assert.equal(parsed.searchParams.get("status"), "IN_PROGRESS");
    assert.equal(parsed.searchParams.get("student_id"), "stud-999");
    assert.equal(parsed.searchParams.get("test_id"), "test-777");
  });

  it("fetches single attempt detail and preserves question previews", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            attempt_id: "att-123",
            student_id: "stud-123",
            student_name: "Alex",
            username: "alex_user",
            test_id: "t-1",
            test_title: "Math 101",
            subject: "Mathematics",
            attempt_number: 1,
            status: "IN_PROGRESS",
            started_at: "2026-10-03T10:00:00Z",
            expires_at: "2026-10-03T11:00:00Z",
            submitted_at: null,
            score: null,
            percentage: null,
            result_id: null,
            total_questions: 1,
            answered_count: 0,
            marked_for_review_count: 0,
            answers: [
              {
                question_id: "q-1",
                sequence_order: 1,
                question_text_preview: "What is 2 + 2?",
                selected_answer: null,
                is_marked_for_review: false,
                answered_at: null,
              },
            ],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const data = await getAdminAttemptDetail("att-123");
    assert.equal(capturedUrl.endsWith("/api/v1/admin/attempts/att-123"), true);
    assert.equal(data.total_questions, 1);
    assert.equal(data.answers[0].selected_answer, null);
  });

  it("fetches finalized results and verifies authoritative scores", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            result_id: "res-101",
            attempt_id: "att-101",
            student_id: "stud-101",
            student_name: "Student Alpha",
            username: "alpha",
            test_id: "t-101",
            test_title: "Physics",
            subject: "Physics",
            attempt_number: 1,
            total_score: "40.00",
            max_score: "50.00",
            percentage: "80.00",
            correct_count: 10,
            incorrect_count: 2,
            unanswered_count: 0,
            time_taken_seconds: 1800,
            submitted_at: "2026-10-03T12:00:00Z",
            created_at: "2026-10-03T12:00:00Z",
            score_breakdown: {},
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const res = await getAdminResultDetail("res-101");
    assert.equal(capturedUrl.endsWith("/api/v1/admin/results/res-101"), true);
    assert.equal(res.percentage, "80.00");
    assert.equal(res.total_score, "40.00");
  });

  it("fetches audit logs with event_type filter", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: "log-1",
                event_type: "TEST_PUBLISHED",
                actor_id: "admin_alpha",
                actor_role: "ROLE_ADMIN",
                target_type: "TEST",
                target_id: "test-1",
                ip_address: "127.0.0.1",
                metadata_json: { title: "Biology" },
                created_at: "2026-10-03T10:00:00Z",
              },
            ],
            total: 1,
            page: 1,
            page_size: 20,
            total_pages: 1,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const logs = await listAdminAuditLogs({ event_type: "TEST_PUBLISHED" });
    const parsed = new URL(capturedUrl);
    assert.equal(parsed.pathname.endsWith("/admin/audit-logs"), true);
    assert.equal(parsed.searchParams.get("event_type"), "TEST_PUBLISHED");
    assert.equal(logs.items.length, 1);
    assert.equal(logs.items[0].event_type, "TEST_PUBLISHED");
  });

  it("fetches platform settings and verifies environmental diagnostics", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            app_name: "TestRank V2",
            version: "2.0.0",
            environment: "development",
            database_dialect: "sqlite",
            api_prefix: "/api/v1",
            admin_identities: ["admin_alpha", "admin_beta", "admin_gamma"],
            auth_policy: { cookie_httponly: true },
            assessment_defaults: { default_negative_marking: true },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const settings = await getAdminPlatformSettings();
    assert.equal(capturedUrl.endsWith("/api/v1/admin/settings"), true);
    assert.equal(settings.version, "2.0.0");
    assert.equal(settings.admin_identities.length, 3);
  });
});
