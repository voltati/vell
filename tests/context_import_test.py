#!/usr/bin/env python3
"""Run: python3 tests/context_import_test.py"""
import json
import sys
import tempfile
import zipfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import context_import  # noqa: E402


def jsonl(path, *rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(json.dumps(r) + "\n" for r in rows))


class ContextImport(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(dir=Path.home() / ".cache")
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.root = str(self.home / "My Project")
        Path(self.root).mkdir()

        def claude(text, **extra):
            return {"type": "user", "cwd": self.root, "timestamp": "2026-01-01T10:00:00Z",
                    "message": {"content": text}, **extra}

        jsonl(context_import.claude_dir(self.home, self.root) / "a.jsonl",
              claude("add a dark theme to the sidebar"),
              claude("meta text that must stay out", isMeta=True),
              claude("<bloodline-context>old block</bloodline-context>\nfix the login button please"),
              claude("use api_key=abcdef123456 for the test server"))
        jsonl(self.home / ".codex/sessions/2026/r.jsonl",
              {"type": "session_meta", "payload": {"cwd": self.root, "source": "vscode"}},
              {"type": "response_item", "timestamp": "2026-01-02T10:00:00Z",
               "payload": {"role": "user", "content": [{"text": "write tests for the parser"}]}})
        app = self.home / ".gemini/antigravity-cli"
        jsonl(app / "history.jsonl", {"conversationId": "c1", "workspace": self.root})
        jsonl(app / "brain/c1/.system_generated/logs/transcript.jsonl",
              {"type": "USER_INPUT", "source": "USER_EXPLICIT", "created_at": "2026-01-03T10:00:00Z",
               "content": "<USER_REQUEST>\nmake the terminal dock right\n</USER_REQUEST>"})
        (Path(self.root) / "AGENTS.md").write_text("Run the tests after edits.")

    def test_merges_every_provider(self):
        out = context_import.build(self.home, self.root, "claude")
        order = [out.index(s) for s in ("dark theme", "tests for the parser", "terminal dock right")]
        self.assertEqual(order, sorted(order))
        self.assertIn("fix the login button", out)
        self.assertIn("Run the tests after edits.", out)

    def test_leaves_out_secrets_meta_and_its_own_block(self):
        out = context_import.build(self.home, self.root, "claude")
        for text in ("abcdef123456", "meta text", "old block"):
            self.assertNotIn(text, out)

    def test_skips_rules_the_cli_loads_itself(self):
        self.assertNotIn("Run the tests after edits.", context_import.build(self.home, self.root, "codex"))

    def test_archive_holds_every_provider_privately(self):
        context_import.export(self.home)
        target = context_import.archive_dir(self.home)
        index = (target / "INDEX.md").read_text()
        self.assertIn("Claude, Codex", index.replace("Antigravity, ", ""))
        pages = [p for p in target.glob("*.md") if p.name != "INDEX.md"]
        text = "".join(p.read_text() for p in pages)
        for part in ("dark theme", "tests for the parser", "terminal dock right"):
            self.assertIn(part, text)
        self.assertNotIn("abcdef123456", text)
        self.assertTrue(all(p.stat().st_mode & 0o077 == 0 for p in pages))
        self.assertIn(str(target / "INDEX.md"), context_import.build(self.home, self.root, "claude"))

    def test_takes_in_web_chat_exports_and_skills(self):
        drop = self.home / ".local/share/bloodline/exports"
        drop.mkdir(parents=True)
        with zipfile.ZipFile(drop / "chatgpt.zip", "w") as z:
            z.writestr("conversations.json", json.dumps([{"mapping": {"a": {"message": {
                "author": {"role": "user"}, "create_time": 1.0, "content": {"parts": ["plan my keyboard build"]}}}}}]))
        (drop / "conversations.json").write_text(json.dumps(
            [{"chat_messages": [{"sender": "human", "text": "explain the kill switch"}]}]))
        (drop / "MyActivity.json").write_text(json.dumps(
            [{"header": "Gemini Apps", "title": "Prompted draw a mascot", "safeHtmlItem": [{"html": "<p>sure</p>"}]}]))
        skill = self.home / ".codex/skills/motion/SKILL.md"
        skill.parent.mkdir(parents=True)
        skill.write_text("---\nname: motion\ndescription: >\n  Animate things\n  smoothly.\n---\nBody\n")
        context_import.export(self.home)
        target = context_import.archive_dir(self.home)
        chats = (target / "web-chats.md").read_text()
        for part in ("keyboard build", "kill switch", "draw a mascot", "sure"):
            self.assertIn(part, chats)
        self.assertIn("**motion**: Animate things smoothly.", (target / "SKILLS.md").read_text())
        self.assertIn("SKILLS.md", context_import.build(self.home, self.root, "claude"))

    def test_redacts_tokens_in_headers(self):
        for text in ('Authorization = "Bearer abcDEF123456ghiJKL"', "token wfp_abcdefghij12345"):
            self.assertIn("[redacted]", context_import.SECRET.sub("[redacted]", text))
            self.assertNotIn("abcDEF123456", context_import.SECRET.sub("[redacted]", text))

    def test_other_project_gets_nothing(self):
        self.assertEqual(context_import.build(self.home, str(self.home / "Other"), "claude"), "")


if __name__ == "__main__":
    unittest.main()
