"""Tier 1 — Dashboard (/) E2E tests."""

from __future__ import annotations

import re
import pytest
from playwright.sync_api import Page, expect

from helpers.ui import assert_any_text_visible, login_with_credentials

pytestmark = pytest.mark.tier1


def test_dashboard_displays_personalized_greeting_and_date(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)

    assert_any_text_visible(page, [re.compile(r"bonjour.*lucas|lucas", re.I)])
    # Current year or French weekday/month should be visible in header/date
    assert_any_text_visible(
        page,
        [
            re.compile(
                r"(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|"
                r"janvier|f[eé]vrier|mars|avril|mai|juin|juillet|ao[uû]t|"
                r"septembre|octobre|novembre|d[eé]cembre)",
                re.I,
            )
        ],
    )


def test_dashboard_displays_next_or_current_course_card(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)

    assert_any_text_visible(
        page,
        [re.compile(r"prochain cours|cours en cours|aujourd'hui", re.I)],
    )
    assert_any_text_visible(
        page,
        [
            re.compile(
                r"Architecture Logicielle|Intelligence Artificielle|Developpement Web|Partiel|Projet",
                re.I,
            )
        ],
    )


def test_dashboard_displays_kpis_and_recent_grades(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)

    assert_any_text_visible(page, [re.compile(r"moyenne", re.I)])
    assert_any_text_visible(page, [re.compile(r"ects", re.I)])
    assert_any_text_visible(page, [re.compile(r"absence", re.I)])
    assert_any_text_visible(
        page,
        [
            re.compile(
                r"Conference Ethique|Architecture Systeme|Linux Shell|Generative IA|16[.,]0|15[.,]5|14[.,]0|12[.,]5",
                re.I,
            )
        ],
    )


def test_dashboard_displays_todays_schedule_section(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)

    assert_any_text_visible(
        page,
        [re.compile(r"emploi du temps|aujourd'hui|programme|cours du jour", re.I)],
    )


def test_dashboard_navigation_links_reach_agenda_and_notes(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)

    agenda_link = page.get_by_role("link", name=re.compile(r"agenda|voir tout|emploi", re.I)).first
    agenda_link.click()
    page.wait_for_url(re.compile(r"/agenda"), timeout=10000)
    expect(page).to_have_url(re.compile(r"/agenda"))

    home_link = page.get_by_role("link", name=re.compile(r"accueil", re.I)).first
    home_link.click()
    page.wait_for_url(re.compile(rf"^{re.escape(base_url)}/?$"), timeout=10000)

    notes_link = page.get_by_role("link", name=re.compile(r"notes|voir.*notes", re.I)).first
    notes_link.click()
    page.wait_for_url(re.compile(r"/notes"), timeout=10000)
    expect(page).to_have_url(re.compile(r"/notes"))
