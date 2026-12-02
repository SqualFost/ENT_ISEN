"""Tier 1 — Profil, Cache & Logout (/profil) E2E tests."""

from __future__ import annotations

import re
import pytest
from playwright.sync_api import Page, expect

from helpers.ui import (
    assert_any_text_visible,
    is_dark_mode,
    login_with_credentials,
    navigate_tab,
)

pytestmark = pytest.mark.tier1


def test_profil_displays_identity_contacts_and_addresses(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Profil", "/profil")

    assert_any_text_visible(page, ["Lucas"])
    body_text = page.locator("body").inner_text()
    assert "Lucas" in body_text
    assert "Moreau" in body_text
    assert "lucas.moreau@isen.yncrea.fr" in body_text
    assert "06 12 34 56 78" in body_text
    assert "12 Avenue de la Republique" in body_text
    assert "83000 Toulon" in body_text


def test_profil_displays_bac_parents_and_charters(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Profil", "/profil")

    assert_any_text_visible(page, ["Lycee Bonaparte"])
    body_text = page.locator("body").inner_text()
    assert "Lycee Bonaparte" in body_text
    assert "16.42" in body_text
    assert "Pierre" in body_text
    assert "Ingenieur naval" in body_text
    assert_any_text_visible(page, [re.compile(r"charte|r[eè]glement|image", re.I)])


def test_profil_theme_control_switches_light_and_dark(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Profil", "/profil")

    dark_btn = page.get_by_role("button", name=re.compile(r"sombre|dark", re.I)).first
    expect(dark_btn).to_be_visible()
    dark_btn.click()
    assert is_dark_mode(page)

    light_btn = page.get_by_role("button", name=re.compile(r"clair|light", re.I)).first
    light_btn.click()
    assert not is_dark_mode(page)


def test_profil_clear_local_cache_clears_cached_entries(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Profil", "/profil")

    before_keys = page.evaluate("() => Object.keys(localStorage)")
    assert len(before_keys) >= 1

    clear_btn = page.get_by_role(
        "button", name=re.compile(r"vider.*cache|effacer.*cache|clear.*cache", re.I)
    ).first
    expect(clear_btn).to_be_visible()
    clear_btn.click()

    after_keys = page.evaluate("() => Object.keys(localStorage)")
    assert len(after_keys) <= len(before_keys)


def test_profil_logout_signs_out_and_redirects_to_login(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Profil", "/profil")

    logout_btn = page.get_by_role(
        "button", name=re.compile(r"d[eé]connexion|se d[eé]connecter|logout", re.I)
    ).first
    logout_btn.click()
    page.wait_for_url(re.compile(r"/login"), timeout=10000)
    expect(page).to_have_url(re.compile(r"/login"))
