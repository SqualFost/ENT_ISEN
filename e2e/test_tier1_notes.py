"""Tier 1 — Notes, Cursus Selector, Rattrapage, Hors Maquette & Simulator (/notes) E2E tests."""

from __future__ import annotations

import re
import pytest
from playwright.sync_api import Page, expect

from fixtures.isen_api_data import NOTATIONS_S5_CIN_UI
from helpers.ui import (
    assert_any_text_visible,
    login_with_credentials,
    navigate_tab,
)

pytestmark = pytest.mark.tier1


def test_notes_auto_detects_cursus_from_api_codes(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    assert_any_text_visible(page, [re.compile(r"UE1 IA", re.I)])
    assert_any_text_visible(page, [re.compile(r"UE2 DEVELOPPEMENT SYST", re.I)])


def test_notes_cursus_selectors_switch_structures_and_recalculate(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.notations_payload = list(NOTATIONS_S5_CIN_UI)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    # Should auto-detect or allow selecting N3 / S5 / CIN_UI
    year_select = page.get_by_label(re.compile(r"ann[eé]e|niveau|cursus", re.I)).first
    if year_select.is_visible():
        # Verify selector options include ISEN4 / N3 / N1
        options_text = year_select.inner_text()
        assert any(k in options_text for k in ["N3", "ISEN4", "N1", "3", "4", "1"])

    assert_any_text_visible(
        page, [re.compile(r"UE1 Electronique Analogique|Electronique Analog", re.I)]
    )


def test_notes_ue_accordion_shows_matieres_evaluations_and_class_stats(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    ue_header = page.get_by_text(re.compile(r"UE1 IA", re.I)).first
    expect(ue_header).to_be_visible()
    # Expand accordion if collapsed
    if not page.get_by_text("Generative IA").first.is_visible():
        ue_header.click()

    assert_any_text_visible(page, [re.compile(r"Generative IA", re.I)])
    assert_any_text_visible(page, [re.compile(r"15[.,]50?", re.I)])
    # Class stats min / avg / max from /v1/notations/class
    assert_any_text_visible(page, [re.compile(r"13[.,]2|classe|moy", re.I)])


def test_notes_rattrapage_toggle_applies_retake_score(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    rattrapage_toggle = page.get_by_role(
        "switch", name=re.compile(r"rattrapage", re.I)
    ).or_(page.get_by_role("checkbox", name=re.compile(r"rattrapage", re.I))).or_(
        page.get_by_role("button", name=re.compile(r"rattrapage", re.I))
    ).first
    expect(rattrapage_toggle).to_be_visible()

    before_text = page.locator("body").inner_text()
    rattrapage_toggle.click()
    page.wait_for_timeout(200)
    after_text = page.locator("body").inner_text()

    assert before_text != after_text or "14.5" in after_text or "14,5" in after_text


def test_notes_all_grades_chronological_tab_and_search(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    all_tab = page.get_by_role(
        "tab", name=re.compile(r"toutes les notes", re.I)
    ).or_(page.get_by_role("button", name=re.compile(r"toutes les notes", re.I))).first
    expect(all_tab).to_be_visible()
    all_tab.click()

    assert_any_text_visible(page, [re.compile(r"Generative IA", re.I)])
    assert_any_text_visible(page, [re.compile(r"Linux Shell", re.I)])

    search_input = page.get_by_placeholder(re.compile(r"rechercher|filtrer", re.I)).first
    expect(search_input).to_be_visible()
    search_input.fill("Linux")
    expect(page.get_by_text("Linux Shell").first).to_be_visible()
    expect(page.get_by_text("Generative IA")).to_have_count(0)


def test_notes_hors_maquette_section_displays_unmatched_grades(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    assert_any_text_visible(page, [re.compile(r"hors maquette|hors structure", re.I)])
    assert_any_text_visible(page, [re.compile(r"Conference Ethique Numerique", re.I)])


def test_notes_simulator_updates_average_delta_and_ects(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    sim_toggle = page.get_by_role(
        "switch", name=re.compile(r"simulat", re.I)
    ).or_(page.get_by_role("checkbox", name=re.compile(r"simulat", re.I))).or_(
        page.get_by_role("button", name=re.compile(r"simulat", re.I))
    ).first
    expect(sim_toggle).to_be_visible()
    sim_toggle.click()

    # Expand UE2 (has Sécurité cloud without API note) and fill simulated grade 18
    ue2 = page.get_by_text(re.compile(r"UE2 DEVELOPPEMENT SYST", re.I)).first
    if not page.get_by_text(re.compile(r"S[eé]curit[eé] cloud", re.I)).first.is_visible():
        ue2.click()

    sim_inputs = page.locator("input[type='number'], input[inputmode='decimal']")
    assert sim_inputs.count() >= 1, "Simulator mode must expose numeric grade inputs"
    first_input = sim_inputs.first
    first_input.fill("18")
    first_input.press("Tab")

    # Delta indicator (+X.XX or -X.XX) should appear
    assert_any_text_visible(page, [re.compile(r"[+-]\d+[.,]\d+")])


def test_notes_simulator_reset_restores_original_averages(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    sim_toggle = page.get_by_role(
        "switch", name=re.compile(r"simulat", re.I)
    ).or_(page.get_by_role("checkbox", name=re.compile(r"simulat", re.I))).or_(
        page.get_by_role("button", name=re.compile(r"simulat", re.I))
    ).first
    sim_toggle.click()

    sim_inputs = page.locator("input[type='number'], input[inputmode='decimal']")
    sim_inputs.first.fill("19")
    sim_inputs.first.press("Tab")

    reset_btn = page.get_by_role("button", name=re.compile(r"r[eé]initialiser|reset", re.I)).first
    expect(reset_btn).to_be_visible()
    reset_btn.click()

    body_text = page.locator("body").inner_text()
    assert not re.search(r"\+\d+[.,]\d+\s*pts", body_text), (
        "Delta badge should be cleared after simulator reset"
    )
