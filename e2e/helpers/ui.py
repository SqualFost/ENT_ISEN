"""Opaque-box UI interaction and assertion helpers using accessible roles, labels, and text."""

from __future__ import annotations

import re
import time
from typing import Iterable
from playwright.sync_api import Page, expect


def login_demo(page: Page, base_url: str) -> None:
    """Navigate to /login, click the 1-click Demo button, and wait for /."""
    page.goto(f"{base_url}/login", wait_until="domcontentloaded")
    demo_btn = page.get_by_role("button", name=re.compile(r"d[eé]mo", re.I)).first
    expect(demo_btn).to_be_visible(timeout=10000)
    demo_btn.click()
    page.wait_for_url(re.compile(rf"^{re.escape(base_url)}/?$"), timeout=10000)


def login_with_credentials(
    page: Page,
    base_url: str,
    username: str = "lucas.moreau",
    password: str = "isen-secret-pass",
    wait_for_redirect: bool = True,
) -> None:
    """Fill WebAurion login form via accessible labels/placeholders and submit."""
    page.goto(f"{base_url}/login", wait_until="domcontentloaded")

    user_input = page.get_by_label(
        re.compile(r"identifiant|utilisateur|login|prenom\.nom|username", re.I)
    ).or_(page.get_by_placeholder(re.compile(r"prenom\.nom|identifiant|login|utilisateur", re.I))).first
    pass_input = page.get_by_label(re.compile(r"mot de passe|password", re.I)).or_(
        page.get_by_placeholder(re.compile(r"mot de passe|password|•", re.I))
    ).first

    expect(user_input).to_be_visible(timeout=10000)
    user_input.fill(username)
    pass_input.fill(password)

    submit_btn = page.get_by_role(
        "button", name=re.compile(r"se connecter|connexion|login|valider", re.I)
    ).first
    submit_btn.click()

    if wait_for_redirect:
        page.wait_for_url(re.compile(rf"^{re.escape(base_url)}/?$"), timeout=10000)


def navigate_tab(page: Page, label: str, expected_path: str | None = None) -> None:
    """Click a visible navigation link/tab by accessible name."""
    nav_link = page.get_by_role("link", name=re.compile(rf"^{re.escape(label)}$", re.I)).or_(
        page.get_by_role("link", name=re.compile(re.escape(label), re.I))
    )
    visible_link = None
    count = nav_link.count()
    for i in range(count):
        candidate = nav_link.nth(i)
        if candidate.is_visible():
            visible_link = candidate
            break
    if visible_link is None:
        visible_link = nav_link.first
    visible_link.click()
    if expected_path is not None:
        if expected_path == "/":
            page.wait_for_url(re.compile(r"^https?://[^/]+/?$"), timeout=10000)
        else:
            page.wait_for_url(re.compile(rf"{re.escape(expected_path)}"), timeout=10000)


def is_dark_mode(page: Page) -> bool:
    """Check whether dark mode is active via html.dark class or dark computed background."""
    return bool(
        page.evaluate(
            """() => {
                const html = document.documentElement;
                if (html.classList.contains('dark')) return true;
                const bg = getComputedStyle(document.body).backgroundColor;
                const m = bg.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
                if (!m) return false;
                const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
                const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
                return luminance < 0.35;
            }"""
        )
    )


def toggle_theme(page: Page) -> None:
    """Click the visible theme toggle button."""
    btn = page.get_by_role(
        "button", name=re.compile(r"th[eè]me|sombre|clair|dark|light|mode", re.I)
    )
    for i in range(btn.count()):
        candidate = btn.nth(i)
        if candidate.is_visible():
            candidate.click()
            return
    btn.first.click()


def assert_no_horizontal_overflow(page: Page) -> None:
    """Assert documentElement does not overflow horizontally."""
    metrics = page.evaluate(
        """() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth
        })"""
    )
    assert metrics["scrollWidth"] <= metrics["clientWidth"], (
        f"Horizontal overflow detected: scrollWidth={metrics['scrollWidth']} > "
        f"clientWidth={metrics['clientWidth']}"
    )


def assert_mobile_touch_targets(page: Page, min_size: int = 44) -> None:
    """Verify visible mobile bottom navigation items meet >= 44px touch target requirement."""
    boxes = page.evaluate(
        """() => {
            const navs = Array.from(document.querySelectorAll('nav'));
            const visibleNavLinks = [];
            for (const nav of navs) {
                const style = getComputedStyle(nav);
                if (style.display === 'none' || style.visibility === 'hidden') continue;
                const links = nav.querySelectorAll('a, button');
                for (const el of links) {
                    const r = el.getBoundingClientRect();
                    if (r.width > 0 && r.height > 0) {
                        visibleNavLinks.push({
                            text: (el.textContent || '').trim(),
                            width: r.width,
                            height: r.height,
                            top: r.top,
                            bottom: r.bottom
                        });
                    }
                }
            }
            return visibleNavLinks;
        }"""
    )
    assert len(boxes) >= 5, f"Expected >= 5 visible mobile nav items, found {len(boxes)}: {boxes}"
    for item in boxes:
        assert item["height"] >= min_size, (
            f"Mobile nav item '{item['text']}' height {item['height']}px < {min_size}px"
        )
        assert item["width"] >= min_size, (
            f"Mobile nav item '{item['text']}' width {item['width']}px < {min_size}px"
        )


def clear_storage(page: Page) -> None:
    """Clear localStorage and sessionStorage."""
    page.evaluate(
        """() => {
            localStorage.clear();
            sessionStorage.clear();
        }"""
    )


def collect_runtime_errors(page: Page) -> tuple[list[str], list[str]]:
    """Attach listeners to capture uncaught pageerror and console.error messages."""
    page_errors: list[str] = []
    console_errors: list[str] = []
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.on(
        "console",
        lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
    )
    return page_errors, console_errors


def assert_any_text_visible(page: Page, patterns: Iterable[str | re.Pattern[str]], timeout: int = 5000) -> None:
    """Assert at least one of the given text patterns is visible on the page."""
    pattern_list = list(patterns)
    combined = page.locator("body")
    expect(combined).to_be_visible(timeout=timeout)
    deadline = time.monotonic() + timeout / 1000.0
    while True:
        body_text = combined.inner_text()
        for pat in pattern_list:
            if isinstance(pat, str):
                if pat.lower() in body_text.lower():
                    return
            elif pat.search(body_text):
                return
        if time.monotonic() >= deadline:
            break
        page.wait_for_timeout(100)
    raise AssertionError(f"None of patterns {pattern_list!r} found in page text")
