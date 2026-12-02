"""Tier 2 — UI, Empty State, Long Text Overflow & Modal Error Boundary E2E tests."""

from __future__ import annotations

import re
import pytest
from playwright.sync_api import Page, expect

from fixtures.isen_api_data import ERROR_504_TIMEOUT, build_long_title_agenda
from helpers.ui import (
    assert_any_text_visible,
    assert_no_horizontal_overflow,
    collect_runtime_errors,
    login_with_credentials,
    navigate_tab,
)

pytestmark = pytest.mark.tier2


def test_ui_empty_agenda_renders_clean_empty_state(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.agenda_payload = []
    login_with_credentials(page, base_url)
    navigate_tab(page, "Agenda", "/agenda")

    assert_any_text_visible(page, [re.compile(r"aucun cours|pas de cours|vide", re.I)])


def test_ui_empty_absences_renders_zero_kpis_and_empty_state(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.absences_payload = []
    login_with_credentials(page, base_url)
    navigate_tab(page, "Absences", "/absences")

    assert_any_text_visible(page, [re.compile(r"\b0\b")])
    assert_any_text_visible(page, [re.compile(r"aucune absence|z[eé]ro absence|0h", re.I)])


def test_ui_zero_match_search_on_notes_and_absences(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)

    navigate_tab(page, "Absences", "/absences")
    abs_search = page.get_by_placeholder(re.compile(r"rechercher|filtrer|cours", re.I)).first
    abs_search.fill("ZzzInexistantCourse999")
    assert_any_text_visible(page, [re.compile(r"aucun|0 r[eé]sultat|introuvable", re.I)])

    navigate_tab(page, "Notes", "/notes")
    all_tab = page.get_by_role(
        "tab", name=re.compile(r"toutes les notes", re.I)
    ).or_(page.get_by_role("button", name=re.compile(r"toutes les notes", re.I))).first
    all_tab.click()
    notes_search = page.get_by_placeholder(re.compile(r"rechercher|filtrer", re.I)).first
    notes_search.fill("ZzzInexistantNote999")
    assert_any_text_visible(page, [re.compile(r"aucun|0 r[eé]sultat|introuvable", re.I)])


def test_ui_long_course_titles_on_375px_mobile_no_horizontal_overflow(
    mobile_page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(mobile_page)
    api.agenda_payload = build_long_title_agenda()
    login_with_credentials(mobile_page, base_url)
    assert_no_horizontal_overflow(mobile_page)

    navigate_tab(mobile_page, "Agenda", "/agenda")
    mobile_page.wait_for_timeout(300)
    assert_no_horizontal_overflow(mobile_page)


def test_ui_event_detail_modal_handles_504_error_without_crashing(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    page_errors, _ = collect_runtime_errors(desktop_page)
    api = mock_isen_api(desktop_page)
    api.set_error("/agenda/event/", ERROR_504_TIMEOUT)
    login_with_credentials(desktop_page, base_url)
    navigate_tab(desktop_page, "Agenda", "/agenda")

    desktop_page.get_by_text(re.compile(r"Architecture Logicielle", re.I)).first.click()
    dialog = desktop_page.get_by_role("dialog").first
    expect(dialog).to_be_visible(timeout=5000)

    assert_any_text_visible(
        desktop_page, [re.compile(r"erreur|impossible|indisponible|timeout", re.I)]
    )
    assert not page_errors


def test_ui_invalid_theme_in_localstorage_falls_back_gracefully(
    page: Page, base_url: str, mock_isen_api
) -> None:
    page_errors, _ = collect_runtime_errors(page)
    mock_isen_api(page)
    login_with_credentials(page, base_url)

    page.evaluate("() => { localStorage.setItem('theme', 'corrupted-value'); }")
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("body")).to_be_visible()
    assert not page_errors
