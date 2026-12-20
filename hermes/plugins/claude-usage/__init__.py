"""Writes the Claude plan limits to ``limits.json`` after Hermes turns, as ``claude/statusline.sh`` does.

No plugin hook sees the ``anthropic-ratelimit-unified-*`` response headers, so this asks Hermes' own
``/usage`` fetcher instead of patching hermes-agent, which every Hermes update would undo.
"""

from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any, Optional

LIMITS_FILE = Path.home() / ".cache" / "claude" / "limits.json"
# The usage endpoint answers 429 when polled often.
MIN_SECONDS_BETWEEN_FETCHES = 120
# The labels Hermes gives the windows, mapped to the keys the status line writes.
WINDOW_KEYS = {"Current session": "five_hour", "Current week": "seven_day"}

last_fetch_at = float("-inf")
throttle_lock = threading.Lock()


def fetch_usage() -> Any:
    from agent.account_usage import fetch_account_usage

    return fetch_account_usage("anthropic")


def rate_limits_of(snapshot: Any) -> dict[str, dict[str, float]]:
    """The 5-hour and 7-day windows of a Hermes usage snapshot, in the status line's shape."""
    limits: dict[str, dict[str, float]] = {}
    for window in getattr(snapshot, "windows", ()):
        key = WINDOW_KEYS.get(window.label)
        if key is None or window.used_percent is None or window.reset_at is None:
            continue
        limits[key] = {"used_percentage": window.used_percent, "resets_at": int(window.reset_at.timestamp())}
    return limits


def write_limits(limits: dict[str, dict[str, float]]) -> None:
    LIMITS_FILE.parent.mkdir(parents=True, exist_ok=True)
    # Not limits.json.tmp: the status line writes that one at the same time.
    tmp = LIMITS_FILE.with_name(f"limits.json.hermes-{os.getpid()}.tmp")
    tmp.write_text(json.dumps({"rate_limits": limits, "at": time.time()}) + "\n")
    os.replace(tmp, LIMITS_FILE)


def refresh_limits() -> None:
    try:
        limits = rate_limits_of(fetch_usage())
        if limits:
            write_limits(limits)
    except Exception:
        pass  # A usage gauge must never disturb a Hermes session.


def claim_fetch() -> bool:
    global last_fetch_at
    with throttle_lock:
        now = time.monotonic()
        if now - last_fetch_at < MIN_SECONDS_BETWEEN_FETCHES:
            return False
        last_fetch_at = now
        return True


def after_api_request(**kwargs: Any) -> None:
    provider: Optional[str] = kwargs.get("provider")
    if provider != "anthropic" or not claim_fetch():
        return
    # A thread so the turn never waits on the network.
    threading.Thread(target=refresh_limits, name="claude-usage", daemon=True).start()


def register(ctx: Any) -> None:
    ctx.register_hook("post_api_request", after_api_request)
