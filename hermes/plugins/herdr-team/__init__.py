"""Makes a Hermes agent in herdr a coordinator of its space, like the Claude hooks do for Claude.

Before each model call it runs ``herdr-team-hermes.sh`` and injects what that prints. The gateway runs
outside herdr, so the terminal comes from the session's client environment: the TUI forwards
``HC_TERMINAL_ID`` because ``terminal.client_env_passthrough`` lists it in config.yaml.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path
from typing import Any, Optional

SCRIPT = Path.home() / ".claude" / "hooks" / "herdr-team-hermes.sh"
TIMEOUT_SECONDS = 10
# hc and herdr-app live here, and the gateway's systemd PATH does not include it.
LOCAL_BIN = Path.home() / ".local" / "bin"
# Only what hc, herdr-app and jq need: the gateway's own environment holds provider secrets.
PASSED_ENV = ("HOME", "USER", "LANG", "PATH", "XDG_RUNTIME_DIR", "XDG_STATE_HOME", "XDG_CONFIG_HOME")


def terminal_of_session() -> Optional[str]:
    """The herdr terminal of the session whose turn is running, or None outside herdr."""
    try:
        from agent.session_client_env import bound_client_env

        client_env = bound_client_env() or {}
    except Exception:
        client_env = {}
    return client_env.get("HC_TERMINAL_ID") or os.environ.get("HC_TERMINAL_ID") or None


def script_env(terminal: str) -> dict[str, str]:
    env = {name: os.environ[name] for name in PASSED_ENV if name in os.environ}
    env["PATH"] = f"{LOCAL_BIN}{os.pathsep}{env.get('PATH', '/usr/bin:/bin')}"
    env["HC_TERMINAL_ID"] = terminal
    return env


def team_context(**kwargs: Any) -> Optional[dict[str, str]]:
    session_id = kwargs.get("session_id")
    terminal = terminal_of_session()
    if not isinstance(session_id, str) or not session_id or not terminal or not SCRIPT.is_file():
        return None
    try:
        done = subprocess.run(
            ["bash", str(SCRIPT), session_id], env=script_env(terminal), stdin=subprocess.DEVNULL,
            capture_output=True, text=True, timeout=TIMEOUT_SECONDS, check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    text = done.stdout.strip()
    return {"context": text} if text else None


def register(ctx: Any) -> None:
    ctx.register_hook("pre_llm_call", team_context)
