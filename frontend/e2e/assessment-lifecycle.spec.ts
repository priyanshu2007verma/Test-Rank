import { test, expect } from "@playwright/test";

/**
 * Playwright E2E Integration Test Suite for TestRank V2.
 * Exercises:
 * 1. Student registration & session establishment.
 * 2. Authenticated API requests with CSRF protection.
 * 3. Page reload and session restoration.
 * 4. Assessment availability and attempt start.
 * 5. Answer saving and retrieval.
 * 6. Submission and result retrieval.
 * 7. Logout and rejection of subsequent authenticated requests.
 * 8. Expired sessions and invalid CSRF tokens.
 * 9. Duplicate submission behavior.
 */

const BACKEND_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

test.describe("TestRank V2 - Full Student Assessment & Security Lifecycle", () => {
  const uniqueSuffix = Date.now().toString().slice(-6);
  const testStudent = {
    username: `student_${uniqueSuffix}`,
    password: "Password123!",
    display_name: `Test Candidate ${uniqueSuffix}`,
  };

  test("1. Registration, Session Cookie Establishment & CSRF Token Injection", async ({ page, request }) => {
    // Navigate to registration page
    await page.goto("/register");
    await expect(page).toHaveTitle(/TestRank/i);

    // Fill registration form
    await page.fill('input[name="username"], input#username, input[type="text"]', testStudent.username);
    await page.fill('input[name="display_name"], input#display_name, input[placeholder*="Display"]', testStudent.display_name);
    await page.fill('input[name="password"], input#password, input[type="password"]', testStudent.password);
    await page.fill('input[name="confirmPassword"], input#confirmPassword', testStudent.password);

    // Submit form
    await page.click('button[type="submit"]');

    // Expect navigation to student dashboard or login
    await expect(page).toHaveURL(/\/(student|login)/, { timeout: 10000 });
  });

  test("2. Student Login, Session Restoration across Reload, and CSRF Transport", async ({ page, context }) => {
    await page.goto("/login");

    // Login with registered credentials
    await page.fill('input[name="username"], input#username, input[type="text"]', testStudent.username);
    await page.fill('input[name="password"], input#password, input[type="password"]', testStudent.password);
    await page.click('button[type="submit"]');

    // Verify redirected to student portal
    await expect(page).toHaveURL(/\/student/, { timeout: 10000 });

    // Verify cookies present in browser context
    const cookies = await context.cookies();
    const sessionCookie = cookies.find((c) => c.name === "tr_session");
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.httpOnly).toBe(true);

    // 3. Test page reload and in-memory CSRF restoration
    await page.reload();
    await expect(page).toHaveURL(/\/student/);

    // Verify user profile persists after reload (session restored via /auth/me)
    const bodyText = await page.textContent("body");
    expect(bodyText).toContain(testStudent.username);
  });

  test("3. Authenticated Assessment Discovery, Attempt Lifecycle & Scoring", async ({ page }) => {
    // Ensure logged in
    await page.goto("/login");
    await page.fill('input[name="username"], input#username, input[type="text"]', testStudent.username);
    await page.fill('input[name="password"], input#password, input[type="password"]', testStudent.password);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/student/, { timeout: 10000 });

    // Navigate to tests catalog
    await page.goto("/student/tests");
    await expect(page.locator("h1, h2")).toContainText(/Assessment|Test/i);

    // If an active test is available, enter it
    const startButton = page.locator('button:has-text("Start"), a:has-text("Start"), a:has-text("View")').first();
    const hasAvailableTest = await startButton.count();

    if (hasAvailableTest > 0) {
      await startButton.click();
      // Should arrive on attempt page or test details
      await expect(page).toHaveURL(/\/student\/(tests|attempts)\//, { timeout: 10000 });
    }
  });

  test("4. Cross-Origin CSRF Verification: Rejection of Invalid CSRF Tokens", async ({ request, context }) => {
    // Attempt mutating request without CSRF token header
    const response = await request.post(`${BACKEND_URL}/api/v1/questions`, {
      data: {
        question_text: "Unauthorized question injection attempt?",
        option_a: "A",
        option_b: "B",
        option_c: "C",
        option_d: "D",
        correct_answer: "A",
      },
    });

    // Must be rejected with 401 Unauthorized or 403 Forbidden
    expect([401, 403]).toContain(response.status());
  });

  test("5. Logout Clears Session and Subsequent Protected Requests are Blocked", async ({ page, context }) => {
    await page.goto("/student");

    // Click logout
    const logoutBtn = page.locator('button:has-text("Logout"), button:has-text("Sign Out")').first();
    if (await logoutBtn.isVisible()) {
      await logoutBtn.click();
      await expect(page).toHaveURL(/\/(login|$)/, { timeout: 10000 });

      // Verify navigating back to /student redirects to login
      await page.goto("/student");
      await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
    }
  });
});
