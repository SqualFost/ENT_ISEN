"""Tier 3 — Cross-Feature Pairwise Combination Matrix E2E tests."""

from __future__ import annotations

import re
import pytest
from playwright.sync_api import Browser, expect

from fixtures.isen_api_data import (
    ERROR_500_EMPTY,
    NOTATIONS_S1_CIN,
    NOTATIONS_S5_CIN_UI,
    NOTATIONS_S7_DEV_LOGICIEL,
)
from helpers.ui import (
    assert_no_horizontal_overflow,
    collect_runtime_errors,
    is_dark_mode,
    login_demo,
    login_with_credentials,
    navigate_tab,
    toggle_theme,
)

pytestmark = pytest.mark.tier3


@pytest.mark.parametrize(
    "theme,viewport_name,auth_mode",
    [
        ("light", "mobile", "demo"),
        ("light", "desktop", "connected"),
        ("dark", "mobile", "connected"),
        ("dark", "desktop", "demo"),
    ],
)
def test_pairwise_theme_x_viewport_x_auth_across_all_routes(
    browser: Browser,
    base_url: str,
    mock_isen_api,
    theme: str,
    viewport_name: str,
    auth_mode: str,
) -> None:
    vp = {"width": 375, "height": 812} if viewport_name == "mobile" else {"width": 1280, "height": 800}
    ctx = browser.new_context(
        viewport=vp,
        has_touch=(viewport_name == "mobile"),
        is_mobile=(viewport_name == "mobile"),
    )
    try:
        page = ctx.new_page()
        page_errors, _ = collect_runtime_errors(page)
        mock_isen_api(page)

        if auth_mode == "demo":
            login_demo(page, base_url)
        else:
            login_with_credentials(page, base_url)

        if theme == "dark" and not is_dark_mode(page):
            toggle_theme(page)
        elif theme == "light" and is_dark_mode(page):
            toggle_theme(page)

        for route in ["/", "/agenda", "/notes", "/absences", "/profil"]:
            page.goto(f"{base_url}{route}", wait_until="domcontentloaded")
            page.wait_for_timeout(200)
            expect(page.locator("body")).to_be_visible()
            assert is_dark_mode(page) == (theme == "dark")
            assert_no_horizontal_overflow(page)

        assert not page_errors, f"Uncaught errors in ({theme}, {viewport_name}, {auth_mode}): {page_errors}"
    finally:
        ctx.close()


@pytest.mark.parametrize(
    "cursus_key,rattrapage_on,simulator_on",
    [
        ("S7_DEV_LOGICIEL", False, False),
        ("S7_DEV_LOGICIEL", True, True),
        ("S5_CIN_UI", True, False),
        ("S5_CIN_UI", False, True),
        ("S1_CIN", False, True),
    ],
)
def test_pairwise_simulator_x_rattrapage_x_cursus(
    desktop_page,
    base_url: str,
    mock_isen_api,
    cursus_key: str,
    rattrapage_on: bool,
    simulator_on: bool,
) -> None:
    api = mock_isen_api(desktop_page)
    payload_map = {
        "S7_DEV_LOGICIEL": NOTATIONS_S7_DEV_LOGICIEL,
        "S5_CIN_UI": NOTATIONS_S5_CIN_UI,
        "S1_CIN": NOTATIONS_S1_CIN,
    }
    api.notations_payload = list(payload_map[cursus_key])
    login_with_credentials(desktop_page, base_url)
    navigate_tab(desktop_page, "Notes", "/notes")

    if rattrapage_on:
        rat_btn = desktop_page.get_by_role(
            "switch", name=re.compile(r"rattrapage", re.I)
        ).or_(desktop_page.get_by_role("checkbox", name=re.compile(r"rattrapage", re.I))).or_(
            desktop_page.get_by_role("button", name=re.compile(r"rattrapage", re.I))
        ).first
        rat_btn.click()

    if simulator_on:
        sim_btn = desktop_page.get_by_role(
            "switch", name=re.compile(r"simulat", re.I)
        ).or_(desktop_page.get_by_role("checkbox", name=re.compile(r"simulat", re.I))).or_(
            desktop_page.get_by_role("button", name=re.compile(r"simulat", re.I))
        ).first
        sim_btn.click()
        sim_inputs = desktop_page.locator("input[type='number'], input[inputmode='decimal']")
        if sim_inputs.count() > 0:
            sim_inputs.first.fill("16")
            sim_inputs.first.press("Tab")

    body_text = desktop_page.locator("body").inner_text()
    assert "NaN" not in body_text
    assert "Infinity" not in body_text


@pytest.mark.parametrize(
    "cache_warm,trigger_refresh,api_status",
    [
        (False, False, 200),
        (True, False, 500),
        (True, True, 200),
        (True, True, 500),
    ],
)
def test_pairwise_cache_x_refresh_x_api_status(
    desktop_page,
    base_url: str,
    mock_isen_api,
    cache_warm: bool,
    trigger_refresh: bool,
    api_status: int,
) -> None:
    api = mock_isen_api(desktop_page)
    login_with_credentials(desktop_page, base_url)

    if cache_warm:
        navigate_tab(desktop_page, "Notes", "/notes")
        expect(desktop_page.get_by_text("Generative IA").first).to_be_visible()
    else:
        desktop_page.evaluate("() => { localStorage.removeItem('isen_cache_notations'); }")

    if api_status == 500:
        api.set_error("/notations", ERROR_500_EMPTY)
        api.set_error("/agenda", ERROR_500_EMPTY)
        api.set_error("/absences", ERROR_500_EMPTY)
        api.set_error("/personal-informations", ERROR_500_EMPTY)

    if trigger_refresh:
        refresh_btn = desktop_page.get_by_role(
            "button", name=re.compile(r"actualiser|rafra[iî]chir|refresh", re.I)
        ).first
        refresh_btn.click()
        desktop_page.wait_for_timeout(500)
        if api_status == 500:
            desktop_page.wait_for_url(re.compile(r"/login"), timeout=10000)
        else:
            expect(desktop_page).not_to_have_url(re.compile(r"/login"))
    else:
        # Warm cache with 500 on API still serves cached page without immediate logout
        navigate_tab(desktop_page, "Notes", "/notes")
        expect(desktop_page.get_by_text("Generative IA").first).to_be_visible()
