"""Tier 5 — Adversarial edge-case & regression hardening E2E tests."""

from __future__ import annotations

import datetime
import re
import pytest
from playwright.sync_api import Page, expect

from fixtures.isen_api_data import ERROR_504_TIMEOUT
from helpers.ui import (
    collect_runtime_errors,
    login_demo,
    login_with_credentials,
    navigate_tab,
)

pytestmark = pytest.mark.tier5


def test_notes_simulator_accepts_decimal_inputs_like_12_05(
    page: Page, base_url: str
) -> None:
    login_demo(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    sim_toggle = page.get_by_role(
        "switch", name=re.compile(r"simulat", re.I)
    ).first
    expect(sim_toggle).to_be_visible()
    sim_toggle.click()

    sim_inputs = page.locator("input[inputmode='decimal'], input[type='number']")
    expect(sim_inputs.first).to_be_visible()

    first_input = sim_inputs.first
    first_input.click()
    first_input.press_sequentially("12.05")
    expect(first_input).to_have_value("12.05")

    if sim_inputs.count() >= 2:
        second_input = sim_inputs.nth(1)
        second_input.click()
        second_input.press_sequentially("15,50")
        expect(second_input).to_have_value("15,50")

    body_text = page.locator("body").inner_text()
    assert "NaN" not in body_text
    assert re.search(r"[+-]\d+[.,]\d+\s*pts", body_text)


def test_dashboard_and_notes_show_consistent_default_average_in_demo(
    page: Page, base_url: str
) -> None:
    login_demo(page, base_url)

    dash_text = page.locator("body").inner_text()
    dash_match = re.search(r"(\d{1,2}\.\d{2})\s*/\s*20", dash_text)
    assert dash_match is not None, "Expected semester average on Dashboard"
    dash_avg = dash_match.group(1)

    navigate_tab(page, "Notes", "/notes")
    notes_text = page.locator("body").inner_text()
    notes_match = re.search(r"(\d{1,2}\.\d{2})\s*/\s*20", notes_text)
    assert notes_match is not None, "Expected semester average on /notes"
    notes_avg = notes_match.group(1)

    assert dash_avg == notes_avg, (
        f"Dashboard average ({dash_avg}) should match /notes default average ({notes_avg})"
    )


def test_api_null_fields_in_notations_and_absences_do_not_crash(
    page: Page, base_url: str, mock_isen_api
) -> None:
    page_errors, _ = collect_runtime_errors(page)
    api = mock_isen_api(page)
    api.absences_payload = [
        {
            "date": "10/11/2025",
            "hours": "08:00 - 10:00",
            "duration": None,
            "course": None,
            "subject": "Architecture Logicielle",
            "reason": None,
            "teachers": None,
        }
    ]
    api.notations_payload = [
        {
            "date": None,
            "code": "26_ISEN_MED_ISEN4_S7_GENERATIVE_IA_EXAMEN",
            "name": "Generative IA",
            "note": "15.5",
            "absenceReason": None,
            "comments": None,
            "teachers": None,
        }
    ]

    login_with_credentials(page, base_url)
    navigate_tab(page, "Absences", "/absences")
    expect(page.get_by_text("Architecture Logicielle").first).to_be_visible()

    navigate_tab(page, "Notes", "/notes")
    all_tab = page.get_by_role("tab", name=re.compile(r"toutes les notes", re.I)).first
    all_tab.click()
    search_input = page.get_by_placeholder(re.compile(r"rechercher", re.I)).first
    expect(search_input).to_be_visible()
    search_input.fill("Generative")
    expect(page.get_by_text("Generative IA").first).to_be_visible()

    assert not page_errors, f"Unexpected page errors: {page_errors}"


def test_agenda_ttl_cache_resumes_after_manual_refresh(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Agenda", "/agenda")
    page.wait_for_timeout(300)

    count_after_initial = len(api.requests_for("/agenda"))
    assert count_after_initial >= 1

    refresh_btn = page.get_by_role(
        "button", name=re.compile(r"actualiser", re.I)
    ).first
    refresh_btn.click()
    page.wait_for_timeout(300)
    count_after_refresh = len(api.requests_for("/agenda"))
    assert count_after_refresh == count_after_initial + 1

    next_btn = page.get_by_role(
        "button", name=re.compile(r"semaine suivante", re.I)
    ).first
    prev_btn = page.get_by_role(
        "button", name=re.compile(r"semaine pr[eé]c[eé]dente", re.I)
    ).first

    next_btn.click()
    page.wait_for_timeout(300)
    count_after_next = len(api.requests_for("/agenda"))
    assert count_after_next == count_after_refresh + 1

    # Returning to the already-refreshed week should hit localStorage TTL cache
    prev_btn.click()
    page.wait_for_timeout(300)
    assert len(api.requests_for("/agenda")) == count_after_next


def test_agenda_desktop_renders_evening_and_overlapping_courses_visibly(
    page: Page, base_url: str, mock_isen_api
) -> None:
    page.set_viewport_size({"width": 1280, "height": 800})
    api = mock_isen_api(page)

    today = datetime.date.today()
    monday = today - datetime.timedelta(days=today.weekday())
    mon_iso = monday.strftime("%Y-%m-%d")

    api.agenda_payload = [
        {
            "id": "overlap-a",
            "title": "10:00 - 12:00 - Cours Overlap A - M. - A - B101 - CM - (02h00) -  - 1",
            "start": f"{mon_iso}T10:00:00",
            "end": f"{mon_iso}T12:00:00",
            "allDay": False,
            "editable": False,
            "className": "est-cm",
        },
        {
            "id": "overlap-b",
            "title": "10:00 - 12:00 - Cours Overlap B - Mme - B - B102 - TD - (02h00) -  - 2",
            "start": f"{mon_iso}T10:00:00",
            "end": f"{mon_iso}T12:00:00",
            "allDay": False,
            "editable": False,
            "className": "est-td",
        },
        {
            "id": "evening-c",
            "title": "19:00 - 20:30 - Conférence Soir - M. - C - Amphi - PROJET - (01h30) -  - 3",
            "start": f"{mon_iso}T19:00:00",
            "end": f"{mon_iso}T20:30:00",
            "allDay": False,
            "editable": False,
            "className": "est-projet",
        },
    ]

    login_with_credentials(page, base_url)
    navigate_tab(page, "Agenda", "/agenda")

    btn_a = page.get_by_role("button", name=re.compile(r"Cours Overlap A")).first
    btn_b = page.get_by_role("button", name=re.compile(r"Cours Overlap B")).first
    btn_c = page.get_by_role("button", name=re.compile(r"Conférence Soir")).first

    expect(btn_a).to_be_visible()
    expect(btn_b).to_be_visible()
    expect(btn_c).to_be_visible()

    box_a = btn_a.bounding_box()
    box_b = btn_b.bounding_box()
    box_c = btn_c.bounding_box()
    assert box_a and box_b and box_c
    # Overlapping courses must be laid out side-by-side (non-overlapping x ranges)
    assert box_a["x"] + box_a["width"] <= box_b["x"] + 2 or box_b["x"] + box_b["width"] <= box_a["x"] + 2
    assert box_c["height"] > 0


def test_global_refresh_partial_504_still_updates_successful_endpoint(
    page: Page, base_url: str, mock_isen_api
) -> None:
    api = mock_isen_api(page)
    login_with_credentials(page, base_url)
    navigate_tab(page, "Notes", "/notes")
    expect(page.get_by_text("Generative IA").first).to_be_visible()

    # Now fail /absences with 504 while updating /notations with a new grade 19.00
    api.set_error("/absences", ERROR_504_TIMEOUT)
    api.notations_payload = [
        *api.notations_payload,
        {
            "date": "02/12/2025",
            "code": "26_ISEN_MED_ISEN4_S7_SECURITE_CLOUD_EXAMEN",
            "name": "Sécurité cloud",
            "note": "19.00",
            "absenceReason": "",
            "comments": "Excellent",
            "teachers": ["Mme Cloud"],
        },
    ]

    refresh_btn = page.get_by_role(
        "button", name=re.compile(r"actualiser", re.I)
    ).first
    refresh_btn.click()

    expect(page.get_by_text("19.00").first).to_be_visible(timeout=10000)
    expect(
        page.get_by_text(re.compile(r"actualisées|partielle", re.I)).first
    ).to_be_visible()


def test_event_detail_modal_escape_focus_and_resets_expanded_students(
    page: Page, base_url: str
) -> None:
    login_demo(page, base_url)
    navigate_tab(page, "Agenda", "/agenda")

    course_btn = page.get_by_role(
        "button", name=re.compile(r"Microservices|Architecture|Linux|Projet", re.I)
    ).first
    expect(course_btn).to_be_visible()
    course_btn.click()

    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()

    # Focus must move inside the dialog
    focus_in_dialog = page.evaluate(
        "() => document.querySelector('[role=\"dialog\"]')?.contains(document.activeElement)"
    )
    assert focus_in_dialog is True

    # Expand students list
    students_btn = dialog.get_by_role(
        "button", name=re.compile(r"[ée]tudiants inscrits", re.I)
    )
    if students_btn.count() > 0:
        students_btn.first.click()
        expect(students_btn.first).to_have_attribute("aria-expanded", "true")

    # Close via Escape
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)

    # Reopen and verify students list is reset to collapsed
    course_btn.click()
    expect(dialog).to_be_visible()
    students_btn_reopened = dialog.get_by_role(
        "button", name=re.compile(r"[ée]tudiants inscrits", re.I)
    )
    if students_btn_reopened.count() > 0:
        expect(students_btn_reopened.first).to_have_attribute("aria-expanded", "false")


def test_logout_clears_selected_cursus_for_next_session(
    page: Page, base_url: str
) -> None:
    login_demo(page, base_url)
    navigate_tab(page, "Notes", "/notes")

    year_select = page.get_by_label(re.compile(r"ann[eé]e", re.I)).first
    expect(year_select).to_have_value("ISEN4")
    year_select.select_option("N1")
    expect(year_select).to_have_value("N1")

    navigate_tab(page, "Profil", "/profil")
    logout_btn = page.get_by_role(
        "button", name=re.compile(r"d[eé]connexion|se d[eé]connecter|logout", re.I)
    ).first
    logout_btn.click()
    page.wait_for_url(re.compile(r"/login"), timeout=10000)

    login_demo(page, base_url)
    navigate_tab(page, "Notes", "/notes")
    year_select_after = page.get_by_label(re.compile(r"ann[eé]e", re.I)).first
    expect(year_select_after).to_have_value("ISEN4")
