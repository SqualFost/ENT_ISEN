"""Tier 1 — Agenda & EventDetailModal (/agenda) E2E tests."""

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


def test_agenda_mobile_renders_day_selector_and_filters_day(
    mobile_page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(mobile_page)
    login_with_credentials(mobile_page, base_url)
    navigate_tab(mobile_page, "Agenda", "/agenda")

    # Day selector buttons (Lun/Mar/Mer/Jeu/Ven or L/M/M/J/V)
    day_pattern = re.compile(r"^(lun|mar|mer|jeu|ven|sam|l|m|j|v|s)\b", re.I)
    day_buttons = mobile_page.get_by_role("tab", name=day_pattern).or_(
        mobile_page.get_by_role("button", name=day_pattern)
    )
    assert day_buttons.count() >= 5, "Mobile agenda should show weekday selector buttons"
    day_buttons.first.click()
    assert_any_text_visible(
        mobile_page,
        [re.compile(r"Architecture Logicielle|aucun cours", re.I)],
    )


def test_agenda_desktop_renders_weekly_grid_with_courses(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(desktop_page)
    login_with_credentials(desktop_page, base_url)
    navigate_tab(desktop_page, "Agenda", "/agenda")

    assert_any_text_visible(desktop_page, [re.compile(r"Architecture Logicielle", re.I)])
    assert_any_text_visible(desktop_page, [re.compile(r"Intelligence Artificielle", re.I)])
    assert_any_text_visible(desktop_page, [re.compile(r"08:00|8h|09:00|9h", re.I)])


def test_agenda_week_navigation_updates_api_query_params(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(desktop_page)
    login_with_credentials(desktop_page, base_url)
    navigate_tab(desktop_page, "Agenda", "/agenda")

    initial_agenda_reqs = len(api.requests_for("/agenda"))
    next_btn = desktop_page.get_by_role(
        "button", name=re.compile(r"suivant|next|semaine suivante|>", re.I)
    ).first
    expect(next_btn).to_be_visible()
    next_btn.click()

    desktop_page.wait_for_timeout(400)
    agenda_reqs = [r for r in api.requests_for("/agenda") if r.path == "/agenda"]
    assert len(agenda_reqs) >= initial_agenda_reqs
    last_req = agenda_reqs[-1]
    assert "start" in last_req.query and "end" in last_req.query, (
        f"Expected start & end UNIX ms query params on /v1/agenda, got {last_req.query}"
    )


def test_agenda_course_cards_show_type_badges(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(desktop_page)
    login_with_credentials(desktop_page, base_url)
    navigate_tab(desktop_page, "Agenda", "/agenda")

    for badge in ["CM", "TD", "TP", "EXAM"]:
        assert_any_text_visible(desktop_page, [re.compile(rf"\b{badge}\b")])


def test_agenda_clicking_course_opens_event_detail_modal(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(desktop_page)
    login_with_credentials(desktop_page, base_url)
    navigate_tab(desktop_page, "Agenda", "/agenda")

    course_btn = desktop_page.get_by_text(re.compile(r"Architecture Logicielle", re.I)).first
    course_btn.click()

    dialog = desktop_page.get_by_role("dialog").first
    expect(dialog).to_be_visible(timeout=5000)

    detail_reqs = api.requests_for("/agenda/event/")
    assert len(detail_reqs) >= 1, "Expected GET /v1/agenda/event/{id} request"

    dialog_text = dialog.inner_text()
    assert "B204" in dialog_text
    assert "Martin" in dialog_text
    assert "ISEN4-DEV-G1" in dialog_text


def test_agenda_event_detail_modal_closes_cleanly(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(desktop_page)
    login_with_credentials(desktop_page, base_url)
    navigate_tab(desktop_page, "Agenda", "/agenda")

    desktop_page.get_by_text(re.compile(r"Architecture Logicielle", re.I)).first.click()
    dialog = desktop_page.get_by_role("dialog").first
    expect(dialog).to_be_visible(timeout=5000)

    close_btn = dialog.get_by_role("button", name=re.compile(r"fermer|close|×|x", re.I)).first
    close_btn.click()
    expect(dialog).to_be_hidden(timeout=5000)
