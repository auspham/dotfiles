"""Run with: python3 -m unittest discover -s hermes/plugins/herdr-team/tests"""

import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

spec = importlib.util.spec_from_file_location("herdr_team", Path(__file__).parent.parent / "__init__.py")
plugin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plugin)


class TeamContextTest(unittest.TestCase):
    def setUp(self) -> None:
        self.dir = tempfile.TemporaryDirectory()
        self.script = Path(self.dir.name) / "hook.sh"
        self.script.write_text('echo "terminal $HC_TERMINAL_ID session $1 secret ${SECRET_TOKEN:-none}"\n')
        patcher = mock.patch.object(plugin, "SCRIPT", self.script)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.addCleanup(self.dir.cleanup)

    def test_injects_what_the_script_prints_for_the_sessions_terminal(self) -> None:
        with mock.patch.dict(os.environ, {"HC_TERMINAL_ID": "t9"}):
            result = plugin.team_context(session_id="s1", platform="local")
        self.assertEqual(result, {"context": "terminal t9 session s1 secret none"})

    def test_keeps_the_gateways_secrets_from_the_script(self) -> None:
        with mock.patch.dict(os.environ, {"HC_TERMINAL_ID": "t9", "SECRET_TOKEN": "abc"}):
            result = plugin.team_context(session_id="s1")
        self.assertNotIn("abc", result["context"])

    def test_says_nothing_outside_a_herdr_terminal(self) -> None:
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("HC_TERMINAL_ID", None)
            self.assertIsNone(plugin.team_context(session_id="s1"))

    def test_says_nothing_when_the_script_prints_nothing(self) -> None:
        self.script.write_text("true\n")
        with mock.patch.dict(os.environ, {"HC_TERMINAL_ID": "t9"}):
            self.assertIsNone(plugin.team_context(session_id="s1"))

    def test_a_slow_script_does_not_hold_up_the_turn(self) -> None:
        self.script.write_text("sleep 5\n")
        with mock.patch.dict(os.environ, {"HC_TERMINAL_ID": "t9"}), mock.patch.object(plugin, "TIMEOUT_SECONDS", 0.2):
            self.assertIsNone(plugin.team_context(session_id="s1"))


if __name__ == "__main__":
    unittest.main()
