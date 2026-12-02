"""Tier 2 — Grade Calculation & Simulator Boundary E2E tests."""

from __future__ import annotations

import re
import pytest
from playwright.sync_api import Page, expect

from fixtures.isen_api_data import (
    NOTATIONS_S1_CIN,
    NOTATIONS_S5_CIN_UI,
    NOTATIONS_S7_YEAR_PREFIX_25,
)
from helpers.ui import (
    assert_any_text_visible,
    collect_runtime_errors,
    login_with_credentials,
    navigate_tab,
)

pytestmark = pytest.mark.tier2


def _select_cursus(page: Page, year_pattern: str, semester_pattern: str) -> None:
    year_sel = page.get_by_label(re.compile(r"ann[eé]e|niveau", re.I)).first
    if year_sel.is_visible():
        for opt in year_sel.locator("option").all():
            val = opt.get_attribute("value") or ""
            txt = opt.inner_text()
            if re.search(year_pattern, val + " " + txt, re.I):
                year_sel.select_option(val)
                break
    sem_sel = page.get_by_label(re.compile(r"semestre", re.I)).first
    if sem_sel.is_visible():
        for opt in sem_sel.locator("option").all():
            val = opt.get_attribute("value") or ""
            txt = opt.inner_text()
            if re.search(semester_pattern, val + " " + txt, re.I):
                sem_sel.select_option(val)
                break


def test_grades_empty_s2_cin_renders_clean_empty_state_no_nan(
    page: Page, base_url: str, mock_isen_api
) -> None:
    page_errors, _ = collect_runtime_errors(page)
    api = mock_isen_api(page)
    api.notations_payload = list(NOTATIONS_S1_CIN)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    _select_cursus(page, r"N1|1", r"S2|2")
    page.wait_for_timeout(300)

    body_text = page.locator("body").inner_text()
    assert "NaN" not in body_text
    assert_any_text_visible(page, [re.compile(r"aucune ue|aucune donn[eé]e|vide|0\s*/\s*0|0\s*ects", re.I)])
    assert not page_errors


def test_grades_s1_cin_excludes_zero_ects_anticipated_ue_from_average(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.notations_payload = list(NOTATIONS_S1_CIN)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    _select_cursus(page, r"N1|1", r"S1|1")
    page.wait_for_timeout(300)

    # S1 Maths weighted avg = (12*45 + 14*17.5 + 10*17.5 + 16*10 + 14*5 + 12*5) / 100 = 12.50
    # Anticipated S2 UE has grade 2.00 and ects: 0 -> must NOT pull S1 average down
    body_text = page.locator("body").inner_text()
    assert "12.5" in body_text or "12,5" in body_text, (
        "Expected S1 average 12.50 excluding 0-ECTS anticipated S2 UE"
    )
    assert "30" in body_text, "Expected total S1 ECTS = 30 (excluding 0-ECTS UE)"


def test_grades_eliminatory_matiere_below_6_blocks_ue_validation(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.notations_payload = list(NOTATIONS_S5_CIN_UI)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    _select_cursus(page, r"N3|3", r"S5|5")
    page.wait_for_timeout(300)

    # UE2 (3 ECTS): Logique = 5.99 (coeff 2), Archi = 19.0 (coeff 1) -> avg = 10.33 >= 10
    # Must NOT validate because 5.99 < 6.00 (eliminatory) -> 0 ECTS validated
    assert_any_text_visible(page, [re.compile(r"[eé]liminatoire|5[.,]99", re.I)])
    assert_any_text_visible(page, [re.compile(r"\b0\s*/\s*30\b|\b0\s*ects", re.I)])


def test_grades_rattrapage_caps_ue_average_at_10(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.notations_payload = list(NOTATIONS_S5_CIN_UI)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    _select_cursus(page, r"N3|3", r"S5|5")
    rattrapage_toggle = page.get_by_role(
        "switch", name=re.compile(r"rattrapage", re.I)
    ).or_(page.get_by_role("checkbox", name=re.compile(r"rattrapage", re.I))).or_(
        page.get_by_role("button", name=re.compile(r"rattrapage", re.I))
    ).first
    rattrapage_toggle.click()
    page.wait_for_timeout(300)

    # UE1 Elec Analog retake is 15.0 (raw UE avg > 10), must be capped at 10.00 / 20
    body_text = page.locator("body").inner_text()
    assert "10.00" in body_text or "10,00" in body_text or "10/20" in body_text, (
        "Rattrapage UE average must be capped at 10.00"
    )


def test_grades_year_prefix_tolerant_matching_25_vs_26(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    api.notations_payload = list(NOTATIONS_S7_YEAR_PREFIX_25)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    _select_cursus(page, r"ISEN4|4", r"S7|7")
    page.wait_for_timeout(300)

    # 25_ISEN_MED_ISEN4_S7_GENERATIVE_IA_EXAMEN (16.5) should match 26_... structure
    body_text = page.locator("body").inner_text()
    assert "16.5" in body_text or "16,5" in body_text


def test_simulator_clamps_or_rejects_out_of_range_inputs_without_nan(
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

    sim_input = page.locator("input[type='number'], input[inputmode='decimal']").first
    for bad_val in ["-1", "25", "abc"]:
        if bad_val == "abc":
            sim_input.click()
            sim_input.press_sequentially(bad_val)
        else:
            sim_input.fill(bad_val)
        sim_input.press("Tab")
        body_text = page.locator("body").inner_text()
        assert "NaN" not in body_text
        assert "Infinity" not in body_text


def test_simulator_does_not_mutate_published_grades_when_toggled_off(
    page: Page, base_url: str, mock_isen_api
) -> None:
    mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")
    expect(
        page.get_by_text(re.compile(r"Generative IA|15[.,]5", re.I)).first
    ).to_be_visible(timeout=10000)

    baseline_text = page.locator("body").inner_text()
    sim_toggle = page.get_by_role(
        "switch", name=re.compile(r"simulat", re.I)
    ).or_(page.get_by_role("checkbox", name=re.compile(r"simulat", re.I))).or_(
        page.get_by_role("button", name=re.compile(r"simulat", re.I))
    ).first
    sim_toggle.click()

    sim_input = page.locator("input[type='number'], input[inputmode='decimal']").first
    sim_input.fill("20")
    sim_input.press("Tab")

    # Toggle simulator off -> original published grades & averages must remain intact
    sim_toggle.click()
    page.wait_for_timeout(200)
    restored_text = page.locator("body").inner_text()
    assert "15.5" in restored_text or "15,5" in restored_text
    assert baseline_text.count("15.5") == restored_text.count("15.5")
