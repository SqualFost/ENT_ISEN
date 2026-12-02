"""Pytest configuration and Playwright fixtures for ENT ISEN E2E tests."""

from __future__ import annotations

import json
import os
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Generator

import pytest
from playwright.sync_api import Browser, BrowserContext, Page, Route, sync_playwright

from fixtures.isen_api_data import (
    ABSENCES_SAMPLE,
    CLASS_NOTATIONS_SAMPLE,
    ERROR_400_MISSING_TOKEN,
    EVENT_DETAILS_MAP,
    NOTATIONS_S7_DEV_LOGICIEL,
    PERSONAL_INFORMATIONS_SAMPLE,
    TOKEN_SUCCESS,
    build_current_week_agenda,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
CHROME_EXECUTABLE = os.environ.get("E2E_CHROME_PATH", "/usr/bin/google-chrome")
API_BASE = "https://api-ent.isenengineering.fr/v1"

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Token,Content-Type,Authorization",
    "Access-Control-Max-Age": "43200",
}


def pytest_addoption(parser: pytest.Parser) -> None:
    parser.addoption(
        "--base-url",
        action="store",
        default=os.environ.get("E2E_BASE_URL", "http://127.0.0.1:3000"),
        help="Base URL of the running ENT ISEN Next.js application",
    )


@pytest.fixture(scope="session")
def base_url(request: pytest.FixtureRequest) -> str:
    url = str(request.config.getoption("--base-url")).rstrip("/")
    start_server = os.environ.get("E2E_START_SERVER", "0") == "1"
    proc: subprocess.Popen[str] | None = None

    if start_server:
        cmd = ["npm", "run", "start"] if (REPO_ROOT / ".next").exists() else ["npm", "run", "dev"]
        parsed = urllib.parse.urlparse(url)
        port = str(parsed.port or 3000)
        env = os.environ.copy()
        env["PORT"] = port
        proc = subprocess.Popen(
            cmd,
            cwd=str(REPO_ROOT),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        deadline = time.time() + 45.0
        ready = False
        while time.time() < deadline:
            if proc.poll() is not None:
                out = proc.stdout.read() if proc.stdout else ""
                raise RuntimeError(f"Next.js server exited prematurely:\n{out}")
            try:
                with urllib.request.urlopen(f"{url}/login", timeout=2.0) as resp:
                    if resp.status < 500:
                        ready = True
                        break
            except (urllib.error.URLError, TimeoutError):
                time.sleep(0.5)
        if not ready:
            proc.terminate()
            raise RuntimeError(f"Timed out waiting for Next.js server at {url}/login")

    yield url

    if proc is not None:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()


@pytest.fixture(scope="session")
def playwright_instance():
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def browser(playwright_instance) -> Generator[Browser, None, None]:
    launched = playwright_instance.chromium.launch(
        executable_path=CHROME_EXECUTABLE,
        headless=True,
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    yield launched
    launched.close()


@pytest.fixture
def desktop_context(browser: Browser) -> Generator[BrowserContext, None, None]:
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    yield ctx
    ctx.close()


@pytest.fixture
def mobile_context(browser: Browser) -> Generator[BrowserContext, None, None]:
    ctx = browser.new_context(
        viewport={"width": 375, "height": 812},
        has_touch=True,
        is_mobile=True,
    )
    yield ctx
    ctx.close()


@pytest.fixture
def desktop_page(desktop_context: BrowserContext) -> Page:
    return desktop_context.new_page()


@pytest.fixture
def mobile_page(mobile_context: BrowserContext) -> Page:
    return mobile_context.new_page()


@pytest.fixture
def page(desktop_page: Page) -> Page:
    return desktop_page


@dataclass
class CapturedRequest:
    method: str
    url: str
    path: str
    query: dict[str, list[str]]
    headers: dict[str, str]
    body: str | None


@dataclass
class IsenApiMockController:
    """Configurable route controller for https://api-ent.isenengineering.fr/v1/**."""

    token_response: dict[str, Any] = field(
        default_factory=lambda: {
            "status": 200,
            "content_type": "text/plain; charset=utf-8",
            "body": TOKEN_SUCCESS,
        }
    )
    agenda_payload: Any = field(default_factory=build_current_week_agenda)
    event_details_map: dict[str, Any] = field(default_factory=lambda: dict(EVENT_DETAILS_MAP))
    notations_payload: Any = field(default_factory=lambda: list(NOTATIONS_S7_DEV_LOGICIEL))
    class_notations_payload: Any = field(default_factory=lambda: list(CLASS_NOTATIONS_SAMPLE))
    absences_payload: Any = field(default_factory=lambda: list(ABSENCES_SAMPLE))
    personal_info_payload: Any = field(default_factory=lambda: dict(PERSONAL_INFORMATIONS_SAMPLE))
    error_overrides: dict[str, dict[str, Any]] = field(default_factory=dict)
    abort_paths: set[str] = field(default_factory=set)
    require_token_header: bool = True
    requests: list[CapturedRequest] = field(default_factory=list)

    def set_error(self, path_prefix: str, error_spec: dict[str, Any]) -> None:
        self.error_overrides[path_prefix] = error_spec

    def clear_error(self, path_prefix: str) -> None:
        self.error_overrides.pop(path_prefix, None)

    def set_abort(self, path_prefix: str, enabled: bool = True) -> None:
        if enabled:
            self.abort_paths.add(path_prefix)
        else:
            self.abort_paths.discard(path_prefix)

    def requests_for(self, path_prefix: str) -> list[CapturedRequest]:
        return [r for r in self.requests if r.path.startswith(path_prefix)]

    def handle_route(self, route: Route) -> None:
        req = route.request
        parsed = urllib.parse.urlparse(req.url)
        path = parsed.path
        if path.startswith("/v1"):
            subpath = path[len("/v1") :]
        else:
            subpath = path

        if req.method == "OPTIONS":
            route.fulfill(status=204, headers=CORS_HEADERS, body="")
            return

        captured = CapturedRequest(
            method=req.method,
            url=req.url,
            path=subpath,
            query=urllib.parse.parse_qs(parsed.query),
            headers={k.lower(): v for k, v in req.headers.items()},
            body=req.post_data,
        )
        self.requests.append(captured)

        for abort_prefix in self.abort_paths:
            if subpath.startswith(abort_prefix):
                route.abort("failed")
                return

        for err_prefix, spec in self.error_overrides.items():
            if subpath.startswith(err_prefix):
                route.fulfill(
                    status=spec["status"],
                    headers={**CORS_HEADERS, "Content-Type": spec["content_type"]},
                    body=spec["body"],
                )
                return

        if subpath == "/token" and req.method == "POST":
            route.fulfill(
                status=self.token_response["status"],
                headers={**CORS_HEADERS, "Content-Type": self.token_response["content_type"]},
                body=self.token_response["body"],
            )
            return

        if self.require_token_header and not captured.headers.get("token"):
            route.fulfill(
                status=ERROR_400_MISSING_TOKEN["status"],
                headers={
                    **CORS_HEADERS,
                    "Content-Type": ERROR_400_MISSING_TOKEN["content_type"],
                },
                body=ERROR_400_MISSING_TOKEN["body"],
            )
            return

        if subpath == "/agenda":
            payload = (
                self.agenda_payload(captured.query)
                if callable(self.agenda_payload)
                else self.agenda_payload
            )
            self._fulfill_json(route, payload)
        elif subpath.startswith("/agenda/event/"):
            event_id = subpath.split("/agenda/event/", 1)[1]
            detail = self.event_details_map.get(event_id) or next(
                iter(self.event_details_map.values())
            )
            self._fulfill_json(route, detail)
        elif subpath == "/notations/class":
            self._fulfill_json(route, self.class_notations_payload)
        elif subpath == "/notations":
            self._fulfill_json(route, self.notations_payload)
        elif subpath == "/absences":
            self._fulfill_json(route, self.absences_payload)
        elif subpath == "/personal-informations":
            self._fulfill_json(route, self.personal_info_payload)
        else:
            route.fulfill(
                status=404,
                headers={**CORS_HEADERS, "Content-Type": "application/json; charset=utf-8"},
                body=json.dumps({"error": f"Unknown mocked endpoint: {subpath}"}),
            )

    @staticmethod
    def _fulfill_json(route: Route, payload: Any) -> None:
        route.fulfill(
            status=200,
            headers={**CORS_HEADERS, "Content-Type": "application/json; charset=utf-8"},
            body=json.dumps(payload),
        )


def attach_isen_api_mock(target_page: Page) -> IsenApiMockController:
    controller = IsenApiMockController()
    target_page.route(f"{API_BASE}/**", controller.handle_route)
    return controller


@pytest.fixture
def mock_isen_api() -> Callable[[Page], IsenApiMockController]:
    """Factory fixture returning a route-installer for any Page (desktop_page or mobile_page)."""
    return attach_isen_api_mock
