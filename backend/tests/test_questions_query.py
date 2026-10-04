"""Integration tests for Question Bank search, filtering, sorting, and pagination."""

import pytest
from httpx import AsyncClient


@pytest.fixture
async def admin_token(client: AsyncClient) -> str:
    """Helper fixture yielding admin JWT token."""
    res = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "admin_alpha", "password": "AdminSecret123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


@pytest.fixture
async def seed_questions(client: AsyncClient, admin_token: str) -> list[dict]:
    """Helper populating a diverse dataset of questions for query testing."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    items = [
        {
            "question_text": "What is the time complexity of QuickSort in the average case?",
            "option_a": "O(N)",
            "option_b": "O(N log N)",
            "option_c": "O(N^2)",
            "option_d": "O(log N)",
            "correct_answer": "B",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Computer Science",
            "topic": "Algorithms",
            "subtopic": "Sorting",
            "difficulty": "MEDIUM",
            "tags": ["dsa", "sorting"],
            "source": "Textbook A",
            "status": "ACTIVE",
        },
        {
            "question_text": "Which data structure uses LIFO ordering?",
            "option_a": "Queue",
            "option_b": "Stack",
            "option_c": "Heap",
            "option_d": "Array",
            "correct_answer": "B",
            "marks": "2.00",
            "negative_marks": "0.50",
            "subject": "Computer Science",
            "topic": "Data Structures",
            "subtopic": "Linear",
            "difficulty": "EASY",
            "tags": ["dsa", "stack"],
            "source": "Textbook A",
            "status": "ACTIVE",
        },
        {
            "question_text": "What is the derivative of sin(x) with respect to x?",
            "option_a": "-cos(x)",
            "option_b": "cos(x)",
            "option_c": "tan(x)",
            "option_d": "-sin(x)",
            "correct_answer": "B",
            "marks": "3.00",
            "negative_marks": "1.00",
            "subject": "Mathematics",
            "topic": "Calculus",
            "subtopic": "Differentiation",
            "difficulty": "EASY",
            "tags": ["math", "calculus"],
            "source": "Math Prep",
            "status": "ACTIVE",
        },
        {
            "question_text": "Solve the integral of 1/x dx for x > 0.",
            "option_a": "x",
            "option_b": "ln(x) + C",
            "option_c": "e^x",
            "option_d": "-1/x^2",
            "correct_answer": "B",
            "marks": "5.00",
            "negative_marks": "1.50",
            "subject": "Mathematics",
            "topic": "Calculus",
            "subtopic": "Integration",
            "difficulty": "HARD",
            "tags": ["math", "integration"],
            "source": "Math Prep",
            "status": "ARCHIVED",
        },
    ]

    created = []
    for item in items:
        res = await client.post("/api/v1/questions", json=item, headers=headers)
        assert res.status_code == 201
        created.append(res.json()["data"])
    return created


@pytest.mark.asyncio
async def test_pagination_traversal(
    client: AsyncClient, admin_token: str, seed_questions: list[dict]
):
    """Verify pagination returns correct subset, totals, and metadata."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Page 1 with size 2
    res_p1 = await client.get("/api/v1/questions?page=1&page_size=2", headers=headers)
    assert res_p1.status_code == 200
    d1 = res_p1.json()["data"]
    assert len(d1["items"]) == 2
    assert d1["total"] == 4
    assert d1["page"] == 1
    assert d1["page_size"] == 2
    assert d1["total_pages"] == 2

    # Page 2 with size 2
    res_p2 = await client.get("/api/v1/questions?page=2&page_size=2", headers=headers)
    assert res_p2.status_code == 200
    d2 = res_p2.json()["data"]
    assert len(d2["items"]) == 2
    assert d2["page"] == 2

    # Page 1 and Page 2 items must not overlap
    ids_p1 = {item["id"] for item in d1["items"]}
    ids_p2 = {item["id"] for item in d2["items"]}
    assert ids_p1.isdisjoint(ids_p2)


@pytest.mark.asyncio
async def test_page_size_max_limit_enforced(client: AsyncClient, admin_token: str):
    """Verify requesting page_size > 100 is rejected by validation."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    res = await client.get("/api/v1/questions?page_size=101", headers=headers)
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_search_by_keyword(client: AsyncClient, admin_token: str, seed_questions: list[dict]):
    """Verify search keyword matches across prompt, subject, or explanation."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Search for "LIFO"
    res = await client.get("/api/v1/questions?search=LIFO", headers=headers)
    assert res.status_code == 200
    items = res.json()["data"]["items"]
    assert len(items) == 1
    assert "Stack" in items[0]["option_b"]


@pytest.mark.asyncio
async def test_filtering_by_subject(
    client: AsyncClient, admin_token: str, seed_questions: list[dict]
):
    """Verify filtering by subject limits results to target subject."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    res = await client.get("/api/v1/questions?subject=Mathematics", headers=headers)
    assert res.status_code == 200
    items = res.json()["data"]["items"]
    assert len(items) == 2
    assert all(i["subject"] == "Mathematics" for i in items)


@pytest.mark.asyncio
async def test_filtering_by_difficulty(
    client: AsyncClient, admin_token: str, seed_questions: list[dict]
):
    """Verify filtering by difficulty matches exact difficulty level."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    res = await client.get("/api/v1/questions?difficulty=HARD", headers=headers)
    assert res.status_code == 200
    items = res.json()["data"]["items"]
    assert len(items) == 1
    assert items[0]["difficulty"] == "HARD"


@pytest.mark.asyncio
async def test_filtering_by_status(
    client: AsyncClient, admin_token: str, seed_questions: list[dict]
):
    """Verify filtering by status separates ACTIVE and ARCHIVED items."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Filter ACTIVE
    res_active = await client.get("/api/v1/questions?status=ACTIVE", headers=headers)
    assert res_active.status_code == 200
    assert len(res_active.json()["data"]["items"]) == 3

    # Filter ARCHIVED
    res_archived = await client.get("/api/v1/questions?status=ARCHIVED", headers=headers)
    assert res_archived.status_code == 200
    assert len(res_archived.json()["data"]["items"]) == 1


@pytest.mark.asyncio
async def test_filtering_by_tag(client: AsyncClient, admin_token: str, seed_questions: list[dict]):
    """Verify tag filter matches questions containing tag."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    res = await client.get("/api/v1/questions?tag=stack", headers=headers)
    assert res.status_code == 200
    items = res.json()["data"]["items"]
    assert len(items) == 1
    assert "stack" in items[0]["tags"]


@pytest.mark.asyncio
async def test_sorting_whitelist(client: AsyncClient, admin_token: str, seed_questions: list[dict]):
    """Verify sorting by whitelisted column (marks) asc and desc."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Ascending marks: 2.00, 3.00, 4.00, 5.00
    res_asc = await client.get("/api/v1/questions?sort_by=marks&sort_order=asc", headers=headers)
    assert res_asc.status_code == 200
    marks_asc = [float(i["marks"]) for i in res_asc.json()["data"]["items"]]
    assert marks_asc == sorted(marks_asc)

    # Descending marks: 5.00, 4.00, 3.00, 2.00
    res_desc = await client.get("/api/v1/questions?sort_by=marks&sort_order=desc", headers=headers)
    assert res_desc.status_code == 200
    marks_desc = [float(i["marks"]) for i in res_desc.json()["data"]["items"]]
    assert marks_desc == sorted(marks_desc, reverse=True)


@pytest.mark.asyncio
async def test_invalid_sort_field_rejected(client: AsyncClient, admin_token: str):
    """Verify passing non-whitelisted sort field is rejected safely (422)."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    res = await client.get("/api/v1/questions?sort_by=password_hash", headers=headers)
    assert res.status_code == 422
    assert "Invalid sort field" in res.json()["error"]["message"]


@pytest.mark.asyncio
async def test_sql_injection_attempt_is_safe(client: AsyncClient, admin_token: str):
    """Verify SQL injection strings in query params are handled safely without SQL execution."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    payload = "'; DROP TABLE questions; --"

    res = await client.get(f"/api/v1/questions?search={payload}", headers=headers)
    assert res.status_code == 200
    assert res.json()["data"]["total"] == 0
