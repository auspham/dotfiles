"""Run with: python3 -m unittest discover -s hermes/plugins/claude-usage/tests"""

import importlib.util
import json
import tempfile
import threading
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

spec = importlib.util.spec_from_file_location("claude_usage", Path(__file__).parent.parent / "__init__.py")
plugin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plugin)

RESET = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)


def window(label: str, used: float) -> SimpleNamespace:
    return SimpleNamespace(label=label, used_percent=used, reset_at=RESET)


def snapshot(*windows: SimpleNamespace) -> SimpleNamespace:
    return SimpleNamespace(windows=windows)


class ClaudeUsageTest(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.file = Path(directory.name) / "claude" / "limits.json"
        usage = snapshot(window("Current session", 27.0), window("Current week", 15.0), window("Opus week", 3.0))
        self.fetch = mock.Mock(return_value=usage)
        for name, value in (("LIMITS_FILE", self.file), ("fetch_usage", self.fetch), ("last_fetch_at", float("-inf"))):
            patcher = mock.patch.object(plugin, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def turn(self, provider: str = "anthropic") -> None:
        plugin.after_api_request(provider=provider)
        for thread in threading.enumerate():
            if thread.name == "claude-usage":
                thread.join()

    def test_writes_the_status_line_format(self) -> None:
        with mock.patch.object(plugin.time, "time", return_value=1000.5):
            self.turn()
        resets_at = int(RESET.timestamp())
        self.assertEqual(json.loads(self.file.read_text()), {
            "rate_limits": {
                "five_hour": {"used_percentage": 27.0, "resets_at": resets_at},
                "seven_day": {"used_percentage": 15.0, "resets_at": resets_at},
            },
            "at": 1000.5,
        })
        self.assertEqual([path.name for path in self.file.parent.iterdir()], ["limits.json"])

    def test_throttles_a_second_call_within_120_seconds(self) -> None:
        with mock.patch.object(plugin.time, "monotonic", side_effect=[500.0, 619.0, 620.0]):
            self.turn()
            self.turn()
            self.assertEqual(self.fetch.call_count, 1)
            self.turn()
        self.assertEqual(self.fetch.call_count, 2)

    def test_skips_providers_other_than_anthropic(self) -> None:
        self.turn(provider="openrouter")
        self.fetch.assert_not_called()
        self.assertFalse(self.file.exists())

    def test_writes_nothing_when_the_fetch_fails(self) -> None:
        self.fetch.side_effect = RuntimeError("offline")
        self.turn()
        self.assertFalse(self.file.exists())

    def test_writes_nothing_when_no_limits_came_back(self) -> None:
        for empty in (None, snapshot(), snapshot(window("Opus week", 3.0))):
            self.fetch.return_value = empty
            plugin.refresh_limits()
        self.assertFalse(self.file.exists())


if __name__ == "__main__":
    unittest.main()
