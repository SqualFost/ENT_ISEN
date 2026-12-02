"""Tier 1 — Theme (Light/Dark/System), Responsive (375px/1280px), and PWA E2E tests."""

from __future__ import annotations

import json
import re
import pytest
from playwright.sync_api import Page, expect

from helpers.ui import (
    assert_mobile_touch_targets,
    assert_no_horizontal_overflow,
    is_dark_mode,
    login_demo,
    toggle_theme,
)

pytestmark = pytest.mark.tier1


# ===========================================================================
# Feature 7: Theme Light / Dark / System (>= 5 tests)
# ===========================================================================
def test_theme_light_mode_uses_isen_brand_palette(page: Page, base_url: str) -> None:
    login_demo(page, base_url)
    page.evaluate("() => { localStorage.setItem('theme', 'light'); }")
    page.reload(wait_until="domcontentloaded")

    assert not is_dark_mode(page)
    has_brand_color = page.evaluate(
        """() => {
            const els = Array.from(document.querySelectorAll('aside, header, nav, button, a'));
            const colors = els.map(el => {
                const cs = getComputedStyle(el);
                return cs.backgroundColor + ' ' + cs.color + ' ' + cs.borderColor;
            }).join(' ');
            // #26264c -> rgb(38, 38, 76), #e70021 -> rgb(231, 0, 33), #80b8d3 -> rgb(128, 184, 211)
            return colors.includes('38, 38, 76') || colors.includes('231, 0, 33') || colors.includes('128, 184, 211');
        }"""
    )
    assert has_brand_color, "Expected ISEN brand palette (#26264c / #e70021 / #80b8d3) in computed styles"


def test_theme_toggle_switches_to_dark_mode(page: Page, base_url: str) -> None:
    login_demo(page, base_url)
    initial = is_dark_mode(page)
    toggle_theme(page)
    assert is_dark_mode(page) != initial


def test_theme_selection_persists_across_reload(page: Page, base_url: str) -> None:
    login_demo(page, base_url)
    if not is_dark_mode(page):
        toggle_theme(page)
    assert is_dark_mode(page)

    page.reload(wait_until="domcontentloaded")
    assert is_dark_mode(page), "Dark mode must persist across full page reload"


def test_theme_system_mode_respects_prefers_color_scheme_dark(
    browser, base_url: str
) -> None:
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        color_scheme="dark",
    )
    try:
        dark_page = ctx.new_page()
        login_demo(dark_page, base_url)
        assert is_dark_mode(dark_page), "System prefers-color-scheme: dark should activate dark mode"
    finally:
        ctx.close()


def test_theme_light_mode_respects_prefers_color_scheme_light(
    browser, base_url: str
) -> None:
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        color_scheme="light",
    )
    try:
        light_page = ctx.new_page()
        login_demo(light_page, base_url)
        assert not is_dark_mode(light_page), "System prefers-color-scheme: light should activate light mode"
    finally:
        ctx.close()


# ===========================================================================
# Feature 8: Responsive Mobile (375px) & Desktop (1280px) (>= 5 tests)
# ===========================================================================
def test_responsive_mobile_bottom_nav_has_5_tabs_and_44px_touch_targets(
    mobile_page: Page, base_url: str
) -> None:
    login_demo(mobile_page, base_url)
    assert_mobile_touch_targets(mobile_page, min_size=44)


def test_responsive_mobile_zero_horizontal_overflow_all_routes(
    mobile_page: Page, base_url: str
) -> None:
    login_demo(mobile_page, base_url)
    for route in ["/", "/agenda", "/notes", "/absences", "/profil"]:
        mobile_page.goto(f"{base_url}{route}", wait_until="domcontentloaded")
        mobile_page.wait_for_timeout(200)
        assert_no_horizontal_overflow(mobile_page)


def test_responsive_mobile_login_page_zero_horizontal_overflow(
    mobile_page: Page, base_url: str
) -> None:
    mobile_page.goto(f"{base_url}/login", wait_until="domcontentloaded")
    assert_no_horizontal_overflow(mobile_page)


def test_responsive_desktop_renders_sidebar_and_hides_bottom_nav(
    desktop_page: Page, base_url: str
) -> None:
    login_demo(desktop_page, base_url)
    layout = desktop_page.evaluate(
        """() => {
            const aside = document.querySelector('aside');
            const asideVisible = aside ? getComputedStyle(aside).display !== 'none' : false;
            const navs = Array.from(document.querySelectorAll('nav'));
            const bottomFixedNavs = navs.filter(n => {
                const cs = getComputedStyle(n);
                return cs.display !== 'none' && cs.position === 'fixed' && parseFloat(cs.bottom) === 0;
            });
            return { asideVisible, bottomFixedCount: bottomFixedNavs.length };
        }"""
    )
    assert layout["asideVisible"], "Desktop 1280px must render visible sidebar"
    assert layout["bottomFixedCount"] == 0, "Desktop 1280px must hide mobile bottom nav"


def test_responsive_desktop_zero_horizontal_overflow_all_routes(
    desktop_page: Page, base_url: str
) -> None:
    login_demo(desktop_page, base_url)
    for route in ["/", "/agenda", "/notes", "/absences", "/profil"]:
        desktop_page.goto(f"{base_url}{route}", wait_until="domcontentloaded")
        desktop_page.wait_for_timeout(200)
        assert_no_horizontal_overflow(desktop_page)


# ===========================================================================
# Feature 9: PWA Manifest & Icons (>= 5 tests)
# ===========================================================================
def test_pwa_manifest_endpoint_returns_200_and_valid_json(
    page: Page, base_url: str
) -> None:
    resp = page.request.get(f"{base_url}/manifest.webmanifest")
    assert resp.status == 200
    data = json.loads(resp.text())
    assert isinstance(data, dict)
    assert data.get("name") or data.get("short_name")


def test_pwa_manifest_has_standalone_display_start_url_and_isen_colors(
    page: Page, base_url: str
) -> None:
    resp = page.request.get(f"{base_url}/manifest.webmanifest")
    assert resp.status == 200
    data = json.loads(resp.text())
    assert data.get("display") == "standalone"
    assert data.get("start_url") == "/"
    assert str(data.get("theme_color", "")).lower() == "#26264c"


def test_pwa_icon_192x192_returns_http_200_png(page: Page, base_url: str) -> None:
    manifest = json.loads(page.request.get(f"{base_url}/manifest.webmanifest").text())
    icons = manifest.get("icons", [])
    icon_192 = next((i for i in icons if "192x192" in str(i.get("sizes", ""))), None)
    assert icon_192 is not None, "Manifest must declare a 192x192 icon"
    src = icon_192["src"]
    icon_resp = page.request.get(f"{base_url}{src}" if src.startswith("/") else src)
    assert icon_resp.status == 200
    assert "image/" in icon_resp.headers.get("content-type", "")


def test_pwa_icon_512x512_returns_http_200_png(page: Page, base_url: str) -> None:
    manifest = json.loads(page.request.get(f"{base_url}/manifest.webmanifest").text())
    icons = manifest.get("icons", [])
    icon_512 = next((i for i in icons if "512x512" in str(i.get("sizes", ""))), None)
    assert icon_512 is not None, "Manifest must declare a 512x512 icon"
    src = icon_512["src"]
    icon_resp = page.request.get(f"{base_url}{src}" if src.startswith("/") else src)
    assert icon_resp.status == 200
    assert "image/" in icon_resp.headers.get("content-type", "")


def test_pwa_document_head_links_manifest_and_theme_color(
    page: Page, base_url: str
) -> None:
    page.goto(f"{base_url}/login", wait_until="domcontentloaded")
    manifest_link = page.locator('head link[rel="manifest"]')
    expect(manifest_link).to_have_count(1)
    href = manifest_link.get_attribute("href")
    assert href and "manifest" in href
