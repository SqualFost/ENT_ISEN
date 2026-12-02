"""Tier 1 — Absences & Filters (/absences) E2E tests."""

from __future__ import annotations

import re
import pytest
from playwright.sync_api import Page, expect

from helpers.ui import (
    assert_any_text_visible,
    login_with_credentials,
    navigate_tab,
)

pytestmark = pytest.mark.tier1


def test_absences_displays_kpis_total_duration_justified_and_unjustified(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Absences", "/absences")

    # 3 absences total: 2:00 + 1:30 + 2:00 = 5h30, 1 justified, 2 unjustified
    assert_any_text_visible(page, [re.compile(r"\b3\b")])
    assert_any_text_visible(page, [re.compile(r"5h\s*30|5:30", re.I)])
    assert_any_text_visible(page, [re.compile(r"justifi[eé]e", re.I)])
    assert_any_text_visible(page, [re.compile(r"injustifi[eé]e", re.I)])


def test_absences_filter_unjustified_shows_only_unjustified(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Absences", "/absences")

    btn = (
        page.get_by_role("tab", name=re.compile(r"^injustifi", re.I))
        .or_(page.get_by_role("button", name=re.compile(r"^injustifi", re.I)))
        .first
    )
    expect(btn).to_be_visible()
    btn.click()

    expect(page.get_by_text("Architecture Logicielle").first).to_be_visible()
    expect(page.get_by_text("Linux Shell").first).to_be_visible()
    expect(page.get_by_text("Intelligence Artificielle")).to_have_count(0)


def test_absences_filter_justified_and_all_restores_list(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Absences", "/absences")

    just_btn = (
        page.get_by_role("tab", name=re.compile(r"^justifi", re.I))
        .or_(page.get_by_role("button", name=re.compile(r"^justifi", re.I)))
        .first
    )
    just_btn.click()

    expect(page.get_by_text("Intelligence Artificielle").first).to_be_visible()
    expect(page.get_by_text("Architecture Logicielle")).to_have_count(0)

    all_btn = (
        page.get_by_role("tab", name=re.compile(r"^(toutes?|all)\b", re.I))
        .or_(page.get_by_role("button", name=re.compile(r"^(toutes?|all)\b", re.I)))
        .first
    )
    all_btn.click()
    expect(page.get_by_text("Architecture Logicielle").first).to_be_visible()
    expect(page.get_by_text("Intelligence Artificielle").first).to_be_visible()


def test_absences_search_filters_by_subject_or_teacher(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Absences", "/absences")

    search = page.get_by_placeholder(re.compile(r"rechercher|filtrer|cours|enseignant", re.I)).first
    expect(search).to_be_visible()
    search.fill("Dupont")

    expect(page.get_by_text("Linux Shell").first).to_be_visible()
    expect(page.get_by_text("Architecture Logicielle")).to_have_count(0)


def test_absences_cards_display_date_time_duration_teacher_and_reason(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Absences", "/absences")

    assert_any_text_visible(page, ["12/11/2025"])
    body_text = page.locator("body").inner_text()
    assert "12/11/2025" in body_text
    assert "08:00 - 10:00" in body_text
    assert "Jean Martin" in body_text
    assert "Certificat medical" in body_text
