"""Tier 4 — Realistic End-to-End Student Workflow Scenarios."""

from __future__ import annotations

import json
import re
import pytest
from playwright.sync_api import Page, expect

from fixtures.isen_api_data import ERROR_500_EMPTY, NOTATIONS_S5_CIN_UI
from helpers.ui import (
    assert_any_text_visible,
    assert_mobile_touch_targets,
    assert_no_horizontal_overflow,
    is_dark_mode,
    login_demo,
    login_with_credentials,
    navigate_tab,
    toggle_theme,
)

pytestmark = pytest.mark.tier4


def test_scenario_1_mobile_demo_discovery_and_dark_mode_persistence(
    mobile_page: Page, base_url: str
) -> None:
    """Student opens /login on mobile, tries 1-click Demo, inspects Agenda modal, switches to Dark mode."""
    login_demo(mobile_page, base_url)
    assert_any_text_visible(mobile_page, [re.compile(r"d[eé]mo", re.I)])
    assert_mobile_touch_targets(mobile_page, min_size=44)
    assert_no_horizontal_overflow(mobile_page)

    navigate_tab(mobile_page, "Agenda", "/agenda")
    assert_no_horizontal_overflow(mobile_page)

    # Open first visible course card to inspect EventDetailModal
    first_course = mobile_page.locator("main button, main [role='button']").first
    if first_course.is_visible():
        first_course.click()
        dialog = mobile_page.get_by_role("dialog")
        if dialog.count() > 0:
            expect(dialog.first).to_be_visible(timeout=5000)
            close_btn = dialog.first.get_by_role(
                "button", name=re.compile(r"fermer|close|×|x", re.I)
            ).first
            close_btn.click()

    if not is_dark_mode(mobile_page):
        toggle_theme(mobile_page)
    assert is_dark_mode(mobile_page)

    mobile_page.reload(wait_until="domcontentloaded")
    assert is_dark_mode(mobile_page)


def test_scenario_2_connected_student_grade_simulation_and_reset(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    """ISEN4 student logs in, inspects auto-detected S7_DEV_LOGICIEL grades, simulates missing grade, resets."""
    mock_isen_api(desktop_page)
    login_with_credentials(desktop_page, base_url)
    assert_any_text_visible(desktop_page, [re.compile(r"Lucas", re.I)])

    navigate_tab(desktop_page, "Notes", "/notes")
    assert_any_text_visible(desktop_page, [re.compile(r"UE1 IA", re.I)])
    assert_any_text_visible(desktop_page, [re.compile(r"Generative IA", re.I)])

    sim_btn = desktop_page.get_by_role(
        "switch", name=re.compile(r"simulat", re.I)
    ).or_(desktop_page.get_by_role("checkbox", name=re.compile(r"simulat", re.I))).or_(
        desktop_page.get_by_role("button", name=re.compile(r"simulat", re.I))
    ).first
    sim_btn.click()

    sim_input = desktop_page.locator("input[type='number'], input[inputmode='decimal']").first
    sim_input.fill("18")
    sim_input.press("Tab")
    assert_any_text_visible(desktop_page, [re.compile(r"[+-]\d+[.,]\d+")])

    reset_btn = desktop_page.get_by_role(
        "button", name=re.compile(r"r[eé]initialiser|reset", re.I)
    ).first
    reset_btn.click()
    expect(desktop_page.get_by_text("Generative IA").first).to_be_visible()


def test_scenario_3_s5_student_eliminatory_and_rattrapage_cap_workflow(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    """S5_CIN_UI student inspects < 6 eliminatory grade, enables Rattrapage to verify 10/20 cap, searches grades."""
    api = mock_isen_api(desktop_page)
    api.notations_payload = list(NOTATIONS_S5_CIN_UI)
    login_with_credentials(desktop_page, base_url)
    navigate_tab(desktop_page, "Notes", "/notes")

    assert_any_text_visible(desktop_page, [re.compile(r"5[.,]99|[eé]liminatoire", re.I)])

    rat_btn = desktop_page.get_by_role(
        "switch", name=re.compile(r"rattrapage", re.I)
    ).or_(desktop_page.get_by_role("checkbox", name=re.compile(r"rattrapage", re.I))).or_(
        desktop_page.get_by_role("button", name=re.compile(r"rattrapage", re.I))
    ).first
    rat_btn.click()
    assert_any_text_visible(desktop_page, [re.compile(r"10[.,]00|10/20")])

    all_tab = desktop_page.get_by_role(
        "tab", name=re.compile(r"toutes les notes", re.I)
    ).or_(desktop_page.get_by_role("button", name=re.compile(r"toutes les notes", re.I))).first
    all_tab.click()
    search = desktop_page.get_by_placeholder(re.compile(r"rechercher|filtrer", re.I)).first
    search.fill("Logique")
    assert_any_text_visible(desktop_page, [re.compile(r"Logique", re.I)])


def test_scenario_4_mobile_absences_filter_profile_cache_clear_and_logout(
    mobile_page: Page, base_url: str, mock_isen_api
) -> None:
    """Mobile student filters unjustified absences, checks Bac/Parents on Profil, clears cache, logs out."""
    mock_isen_api(mobile_page)
    login_with_credentials(mobile_page, base_url)

    navigate_tab(mobile_page, "Absences", "/absences")
    (
        mobile_page.get_by_role("tab", name=re.compile(r"^injustifi", re.I))
        .or_(mobile_page.get_by_role("button", name=re.compile(r"^injustifi", re.I)))
        .first
        .click()
    )
    expect(mobile_page.get_by_text("Architecture Logicielle").first).to_be_visible()
    expect(mobile_page.get_by_text("Intelligence Artificielle")).to_have_count(0)

    navigate_tab(mobile_page, "Profil", "/profil")
    assert_any_text_visible(mobile_page, [re.compile(r"Lycee Bonaparte", re.I)])

    clear_btn = mobile_page.get_by_role(
        "button", name=re.compile(r"vider.*cache|effacer.*cache|clear.*cache", re.I)
    ).first
    clear_btn.click()

    logout_btn = mobile_page.get_by_role(
        "button", name=re.compile(r"d[eé]connexion|se d[eé]connecter|logout", re.I)
    ).first
    logout_btn.click()
    mobile_page.wait_for_url(re.compile(r"/login"), timeout=10000)


def test_scenario_5_pwa_check_week_nav_session_expiry_and_relogin(
    desktop_page: Page, base_url: str, mock_isen_api
) -> None:
    """Student checks PWA manifest, navigates Agenda weeks, hits expired session 500, and logs back in."""
    manifest_resp = desktop_page.request.get(f"{base_url}/manifest.webmanifest")
    assert manifest_resp.status == 200
    assert json.loads(manifest_resp.text()).get("display") == "standalone"

    api = mock_isen_api(desktop_page)
    login_with_credentials(desktop_page, base_url)

    navigate_tab(desktop_page, "Agenda", "/agenda")
    desktop_page.get_by_role(
        "button", name=re.compile(r"suivant|next|semaine suivante|>", re.I)
    ).first.click()

    # Simulate WebAurion session expiry (empty 500) on Refresh
    api.set_error("/agenda", ERROR_500_EMPTY)
    api.set_error("/notations", ERROR_500_EMPTY)
    api.set_error("/absences", ERROR_500_EMPTY)
    api.set_error("/personal-informations", ERROR_500_EMPTY)

    refresh_btn = desktop_page.get_by_role(
        "button", name=re.compile(r"actualiser|rafra[iî]chir|refresh", re.I)
    ).first
    refresh_btn.click()
    desktop_page.wait_for_url(re.compile(r"/login"), timeout=10000)

    # Clear API error and log back in cleanly
    api.error_overrides.clear()
    login_with_credentials(desktop_page, base_url)
    expect(desktop_page).to_have_url(re.compile(rf"^{re.escape(base_url)}/?$"))
