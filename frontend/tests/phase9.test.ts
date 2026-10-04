import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  listTestPools,
  createTestPool,
  deleteTestPool,
  validateTestPools,
} from "../src/features/pools/pools-service";
import { getTestLeaderboard } from "../src/features/leaderboard/leaderboard-service";
import {
  listNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../src/features/notifications/notifications-service";
import { listSecuritySignals } from "../src/features/security/security-service";

describe("Phase 9: Frontend Services Integration", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  // ============================================================================
  // 1. Question Pools
  // ============================================================================
  describe("Question Pools Service", () => {
    it("fetches question pools for test", async () => {
      let capturedUrl = "";
      global.fetch = (async (url: string | URL | Request) => {
        capturedUrl = String(url);
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                id: "pool-1",
                test_id: "test-123",
                name: "Mechanics Pool",
                subject: "Physics",
                select_count: 5,
                sequence_order: 1,
                eligible_questions_count: 12,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const pools = await listTestPools("test-123");
      assert.equal(capturedUrl.endsWith("/api/v1/admin/tests/test-123/pools"), true);
      assert.equal(pools.length, 1);
      assert.equal(pools[0].name, "Mechanics Pool");
      assert.equal(pools[0].eligible_questions_count, 12);
    });

    it("creates a new pool with payload", async () => {
      let capturedBody = "";
      global.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
        capturedBody = String(init?.body);
        return new Response(
          JSON.stringify({
            success: true,
            data: { id: "pool-2", name: "Optics Pool", select_count: 3 },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const res = await createTestPool("test-123", {
        name: "Optics Pool",
        subject: "Physics",
        select_count: 3,
      });

      assert.equal(res.name, "Optics Pool");
      assert.equal(JSON.parse(capturedBody).name, "Optics Pool");
    });

    it("validates pools for an assessment", async () => {
      let capturedMethod = "";
      global.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
        capturedMethod = String(init?.method);
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              test_id: "test-123",
              is_valid: true,
              total_pools: 2,
              total_select_count: 8,
              pool_reports: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const val = await validateTestPools("test-123");
      assert.equal(capturedMethod, "POST");
      assert.equal(val.is_valid, true);
      assert.equal(val.total_select_count, 8);
    });
  });

  // ============================================================================
  // 2. Leaderboards
  // ============================================================================
  describe("Leaderboards Service", () => {
    it("fetches paginated test leaderboard", async () => {
      let capturedUrl = "";
      global.fetch = (async (url: string | URL | Request) => {
        capturedUrl = String(url);
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              test_id: "test-456",
              test_title: "CS Exam",
              ranking_visibility: "IMMEDIATE",
              total_participants: 25,
              current_student_rank: 1,
              items: [
                {
                  rank: 1,
                  display_name: "Alice",
                  score: "100.00",
                  percentage: "100.00",
                  is_current_student: true,
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const lb = await getTestLeaderboard("test-456", 1, 20);
      assert.equal(capturedUrl.includes("/api/v1/tests/test-456/leaderboard"), true);
      assert.equal(capturedUrl.includes("page=1"), true);
      assert.equal(lb.total_participants, 25);
      assert.equal(lb.current_student_rank, 1);
      assert.equal(lb.items[0].is_current_student, true);
    });
  });

  // ============================================================================
  // 3. Notifications
  // ============================================================================
  describe("Notifications Service", () => {
    it("fetches unread count and notification list", async () => {
      global.fetch = (async (url: string | URL | Request) => {
        const u = String(url);
        if (u.includes("unread-count")) {
          return new Response(
            JSON.stringify({ success: true, data: { unread_count: 3 } }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [
                { id: "notif-1", title: "Result Ready", is_read: false },
              ],
              total: 1,
              unread_count: 1,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const count = await getUnreadCount();
      assert.equal(count, 3);

      const list = await listNotifications(1, 10);
      assert.equal(list.items.length, 1);
      assert.equal(list.items[0].title, "Result Ready");
    });

    it("marks notification as read", async () => {
      let capturedMethod = "";
      global.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
        capturedMethod = String(init?.method);
        return new Response(
          JSON.stringify({
            success: true,
            data: { id: "notif-1", is_read: true },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const res = await markNotificationAsRead("notif-1");
      assert.equal(capturedMethod, "PATCH");
      assert.equal(res.is_read, true);
    });

    it("marks all notifications as read", async () => {
      global.fetch = (async () => {
        return new Response(
          JSON.stringify({
            success: true,
            data: { marked_read: 5 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const count = await markAllNotificationsAsRead();
      assert.equal(count, 5);
    });
  });

  // ============================================================================
  // 4. Security Signals
  // ============================================================================
  describe("Security Signals Service", () => {
    it("fetches security signals with query filters", async () => {
      let capturedUrl = "";
      global.fetch = (async (url: string | URL | Request) => {
        capturedUrl = String(url);
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [
                {
                  id: "sig-1",
                  event_type: "SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT",
                  actor_id: "student-123",
                },
              ],
              total: 1,
              summary: {
                total_signals: 1,
                signals_by_type: { SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT: 1 },
                unique_actors_flagged: 1,
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as any;

      const res = await listSecuritySignals({
        page: 1,
        signal_type: "SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT",
      });

      assert.equal(capturedUrl.includes("signal_type=SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT"), true);
      assert.equal(res.items.length, 1);
      assert.equal(res.summary.total_signals, 1);
    });
  });
});
