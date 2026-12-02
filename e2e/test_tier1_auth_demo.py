"""Tier 1 — Authentication & 1-Click Demo Mode (/login) E2E tests."""

from __future__ import annotations

import json
import re
import pytest
from playwright.sync_api import Page, expect

from fixtures.isen_api_data import TOKEN_SUCCESS
from helpers.ui import (
    assert_any_text_visible,
    login_demo,
    login_with_credentials,
    navigate_tab,
)

pytestmark = pytest.mark.tier1


def test_login_page_renders_form_demo_and_privacy_notice(page: Page, base_url: str) -> None:
    page.goto(f"{base_url}/login", wait_until="domcontentloaded")

    user_input = page.get_by_label(
        re.compile(r"identifiant|utilisateur|login|prenom\.nom|username", re.I)
    ).or_(page.get_by_placeholder(re.compile(r"prenom\.nom|identifiant|login", re.I))).first
    pass_input = page.get_by_label(re.compile(r"mot de passe|password", re.I)).or_(
        page.get_by_placeholder(re.compile(r"mot de passe|password|•", re.I))
    ).first
    submit_btn = page.get_by_role(
        "button", name=re.compile(r"se connecter|connexion|login", re.I)
    ).first
    demo_btn = page.get_by_role("button", name=re.compile(r"d[eé]mo", re.I)).first

    expect(user_input).to_be_visible()
    expect(pass_input).to_be_visible()
    expect(submit_btn).to_be_visible()
    expect(demo_btn).to_be_visible()

    assert_any_text_visible(
        page,
        [
            re.compile(r"webaurion|isen", re.I),
            re.compile(r"stock|navigateur|local|aucune base|donn[eé]es", re.I),
        ],
    )


def test_password_visibility_toggle(page: Page, base_url: str) -> None:
    page.goto(f"{base_url}/login", wait_until="domcontentloaded")
    pass_input = page.get_by_label(re.compile(r"mot de passe|password", re.I)).or_(
        page.get_by_placeholder(re.compile(r"mot de passe|password|•", re.I))
    ).first
    expect(pass_input).to_have_attribute("type", "password")

    toggle_btn = page.get_by_role(
        "button", name=re.compile(r"afficher|masquer|mot de passe|voir|show|hide", re.I)
    ).first
    toggle_btn.click()
    expect(pass_input).to_have_attribute("type", "text")

    toggle_btn.click()
    expect(pass_input).to_have_attribute("type", "password")


def test_mocked_webaurion_login_stores_token_and_redirects(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    login_with_credentials(page, base_url, "lucas.moreau", "super-secret")

    expect(page).to_have_url(re.compile(rf"^{re.escape(base_url)}/?$"))
    token_reqs = api.requests_for("/token")
    assert len(token_reqs) == 1
    assert json.loads(token_reqs[0].body or "{}") == {
        "username": "lucas.moreau",
        "password": "super-secret",
    }

    stored_values = page.evaluate("() => Object.values(localStorage)")
    assert any(TOKEN_SUCCESS in val for val in stored_values), (
        "Expected WebAurion token to be persisted in localStorage"
    )


def test_one_click_demo_mode_redirects_and_shows_banner(page: Page, base_url: str) -> None:
    login_demo(page, base_url)
    expect(page).to_have_url(re.compile(rf"^{re.escape(base_url)}/?$"))
    assert_any_text_visible(
        page,
        [re.compile(r"mode d[eé]mo|d[eé]monstration", re.I)],
    )


@pytest.mark.parametrize("route", ["/", "/agenda", "/notes", "/absences", "/profil"])
def test_unauthenticated_protected_routes_redirect_to_login(
    page: Page, base_url: str, route: str
) -> None:
    page.goto(f"{base_url}{route}", wait_until="domcontentloaded")
    page.wait_for_url(re.compile(r"/login"), timeout=10000)
    expect(page).to_have_url(re.compile(r"/login"))


def test_logout_clears_session_and_redirects_to_login(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url, "lucas.moreau", "super-secret")
    navigate_tab(page, "Profil", "/profil")

    logout_btn = page.get_by_role(
        "button", name=re.compile(r"d[eé]connexion|se d[eé]connecter|logout", re.I)
    ).first
    expect(logout_btn).to_be_visible()
    logout_btn.click()

    page.wait_for_url(re.compile(r"/login"), timeout=10000)
    stored_values = page.evaluate("() => Object.values(localStorage)")
    assert not any(TOKEN_SUCCESS in val for val in stored_values), (
        "Token must be removed from localStorage after logout"
    )
