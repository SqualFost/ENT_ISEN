"""Tier 2 — API Errors, Empty 500, 400 text/plain, 504 Timeout & TTL Cache E2E tests."""

from __future__ import annotations

import re
import pytest
from playwright.sync_api import Page, expect

from fixtures.isen_api_data import (
    ERROR_400_SYNTAX,
    ERROR_401_INVALID_CREDS,
    ERROR_500_EMPTY,
    ERROR_504_TIMEOUT,
)
from helpers.ui import (
    assert_any_text_visible,
    collect_runtime_errors,
    login_with_credentials,
    navigate_tab,
)

pytestmark = pytest.mark.tier2


def test_api_login_401_displays_invalid_credentials_without_redirect(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.token_response = ERROR_401_INVALID_CREDS

    login_with_credentials(
        page, base_url, "wrong.user", "wrong-pass", wait_for_redirect=False
    )

    expect(page).to_have_url(re.compile(r"/login"))
    assert_any_text_visible(
        page, [re.compile(r"invalide|incorrect|erreur|identifiant", re.I)]
    )


def test_api_login_504_displays_webaurion_timeout_error(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.token_response = ERROR_504_TIMEOUT

    login_with_credentials(
        page, base_url, "lucas.moreau", "pass", wait_for_redirect=False
    )

    expect(page).to_have_url(re.compile(r"/login"))
    assert_any_text_visible(
        page, [re.compile(r"timeout|d[eé]lai|indisponible|webaurion|erreur", re.I)]
    )


def test_api_notations_500_empty_body_redirects_to_login_cleanly(
    page: Page, base_url: str, mock_isen_api
) -> None:
    page_errors, _ = collect_runtime_errors(page)
    api = mock_isen_api(page)
    login_with_credentials(page, base_url)

    # Clear cache & simulate expired token returning 500 with content-length: 0
    page.evaluate("() => { localStorage.clear(); }")
    api.set_error("/notations", ERROR_500_EMPTY)
    api.set_error("/agenda", ERROR_500_EMPTY)
    api.set_error("/absences", ERROR_500_EMPTY)
    api.set_error("/personal-informations", ERROR_500_EMPTY)

    page.goto(f"{base_url}/notes", wait_until="domcontentloaded")
    page.wait_for_url(re.compile(r"/login"), timeout=10000)
    expect(page).to_have_url(re.compile(r"/login"))
    assert not page_errors, f"Empty 500 body caused uncaught page errors: {page_errors}"


def test_api_notations_400_text_plain_handled_without_json_crash(
    page: Page, base_url: str, mock_isen_api
) -> None:
    page_errors, _ = collect_runtime_errors(page)
    api = mock_isen_api(page)
    login_with_credentials(page, base_url)

    api.set_error("/notations", ERROR_400_SYNTAX)
    navigate_tab(page, "Notes", "/notes")

    # Force refresh so cached notations don't hide the 400 response
    refresh_btn = page.get_by_role(
        "button", name=re.compile(r"actualiser|rafra[iî]chir|refresh", re.I)
    ).first
    if refresh_btn.is_visible():
        refresh_btn.click()
        page.wait_for_timeout(400)

    assert not page_errors, f"400 text/plain caused uncaught page errors: {page_errors}"


def test_api_localstorage_ttl_cache_hit_vs_global_refresh(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    initial_count = len(api.requests_for("/notations"))
    # Navigate away and back: warm cache should avoid extra /notations call
    navigate_tab(page, "Absences", "/absences")
    navigate_tab(page, "Notes", "/notes")
    after_nav_count = len(api.requests_for("/notations"))
    assert after_nav_count == initial_count, (
        f"Expected TTL cache hit without re-fetching /notations, got {after_nav_count} vs {initial_count}"
    )

    # Global refresh must bypass cache and trigger new network fetch
    refresh_btn = page.get_by_role(
        "button", name=re.compile(r"actualiser|rafra[iî]chir|refresh", re.I)
    ).first
    expect(refresh_btn).to_be_visible()
    refresh_btn.click()
    page.wait_for_timeout(500)
    assert len(api.requests_for("/notations")) > after_nav_count


def test_api_network_abort_renders_error_state_instead_of_blank_screen(
    page: Page, base_url: str, mock_isen_api
) -> None:
    page_errors, _ = collect_runtime_errors(page)
    api = mock_isen_api(page)
    api.set_abort("/notations")
    login_with_credentials(page, base_url)

    navigate_tab(page, "Notes", "/notes")
    page.wait_for_timeout(400)

    body_text = page.locator("body").inner_text().strip()
    assert len(body_text) > 20, "Network failure should show UI content/error, not a blank screen"
    assert not page_errors, f"Network abort caused uncaught page errors: {page_errors}"
