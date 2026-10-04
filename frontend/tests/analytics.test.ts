import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  getStudentOverview,
  getStudentHistory,
  getStudentSubjects,
  getStudentTestAnalytics,
  getAdminOverview,
  getAdminTestsAnalytics,
  getAdminTestDetail,
  getAdminQuestionsAnalytics,
  getAdminSubjectsAnalytics,
} from "../src/features/analytics/analytics-service";

describe("Phase 7: Frontend Analytics Service", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("fetches student overview analytics from correct endpoint", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            total_attempts: 5,
            completed_attempts: 4,
            average_score: "16.50",
            average_percentage: "82.50",
            highest_score: "20.00",
            lowest_score: "12.00",
            average_accuracy: "87.50",
            total_answered_questions: 20,
            total_correct_answers: 17,
            total_incorrect_answers: 3,
            total_unanswered_questions: 1,
            average_completion_time_seconds: 720,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const data = await getStudentOverview();
    assert.equal(capturedUrl.endsWith("/api/v1/analytics/student/overview"), true);
    assert.equal(data.total_attempts, 5);
    assert.equal(data.completed_attempts, 4);
    assert.equal(data.average_percentage, "82.50");
  });

  it("formats student history query parameters properly", async () => {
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
            page_size: 5,
            total_pages: 0,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await getStudentHistory({
      page: 2,
      page_size: 5,
      subject: "Physics",
      sort_by: "score",
      sort_dir: "asc",
    });

    assert.equal(capturedUrl.includes("/api/v1/analytics/student/history"), true);
    assert.equal(capturedUrl.includes("page=2"), true);
    assert.equal(capturedUrl.includes("page_size=5"), true);
    assert.equal(capturedUrl.includes("subject=Physics"), true);
    assert.equal(capturedUrl.includes("sort_by=score"), true);
    assert.equal(capturedUrl.includes("sort_dir=asc"), true);
  });

  it("fetches single student test analytics with test ID path param", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            test_id: "test-abc-123",
            test_title: "Calculus Final",
            subject: "Mathematics",
            total_attempts: 2,
            completed_attempts: 2,
            best_score: "40.00",
            best_percentage: "100.00",
            latest_score: "40.00",
            latest_percentage: "100.00",
            average_score: "35.00",
            average_percentage: "87.50",
            accuracy: "90.00",
            total_correct: 18,
            total_incorrect: 2,
            total_unanswered: 0,
            average_time_taken_seconds: 1200,
            attempts: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const data = await getStudentTestAnalytics("test-abc-123");
    assert.equal(capturedUrl.endsWith("/api/v1/analytics/student/tests/test-abc-123"), true);
    assert.equal(data.test_title, "Calculus Final");
  });

  it("fetches admin overview and properly decodes metrics", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            total_students: 120,
            total_tests: 15,
            published_tests: 10,
            total_attempts: 450,
            completed_attempts: 400,
            completion_rate: "88.89",
            average_score: "24.50",
            average_percentage: "70.00",
            average_accuracy: "75.50",
            average_time_taken_seconds: 850,
            recent_activity: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const data = await getAdminOverview();
    assert.equal(capturedUrl.endsWith("/api/v1/admin/analytics/overview"), true);
    assert.equal(data.total_students, 120);
    assert.equal(data.completion_rate, "88.89");
  });

  it("fetches admin test in-depth detail and score distribution", async () => {
    let capturedUrl = "";

    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            summary: {
              test_id: "test-777",
              title: "World History",
              subject: "History",
              status: "PUBLISHED",
              duration_minutes: 45,
              max_marks: "50.00",
              question_count: 25,
              total_attempts: 30,
              completed_attempts: 28,
              completion_rate: "93.33",
              average_score: "38.00",
              average_percentage: "76.00",
              highest_score: "48.00",
              lowest_score: "18.00",
              average_accuracy: "78.00",
              average_time_taken_seconds: 1400,
            },
            score_distribution: [
              {
                bin_label: "0–9%",
                min_percentage: "0.00",
                max_percentage: "10.00",
                count: 0,
                percentage_of_total: "0.00",
              },
              {
                bin_label: "90–100%",
                min_percentage: "90.00",
                max_percentage: "100.00",
                count: 5,
                percentage_of_total: "17.86",
              },
            ],
            question_performance: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const detail = await getAdminTestDetail("test-777");
    assert.equal(capturedUrl.endsWith("/api/v1/admin/analytics/tests/test-777"), true);
    assert.equal(detail.summary.title, "World History");
    assert.equal(detail.score_distribution.length, 2);
  });
});
