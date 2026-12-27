"""The Blood resource scout, with GitHub and the model replaced. Run: python3 -I tests/test_scout.py"""
import importlib.machinery
import importlib.util
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "tools" / "scout" / "blood-scout"
loader = importlib.machinery.SourceFileLoader("scout", str(SCRIPT))
scout = importlib.util.module_from_spec(importlib.util.spec_from_loader("scout", loader))
loader.exec_module(scout)


def repo(name, pushed="2026-12-01", files=("src/main.blood",), license="MIT"):
    return {"name": name, "pushed": pushed, "files": list(files), "license": license,
            "readme": "hello", "description": "d", "stars": 1}


class ScoutTest(unittest.TestCase):
    def run_scout(self, found, judge, folder, limit=10):
        return scout.run(Path(folder), list(found), lambda name: found[name], judge, limit=limit, today="2026-12-27")

    def test_links_in_a_list_become_repository_names(self):
        text = ("[a](https://github.com/Foo/bar) https://github.com/foo/BAR.git, "
                "https://github.com/topics/blood https://github.com/x/y/blob/main/z.md")
        self.assertEqual(scout.repo_links(text), ["foo/bar", "x/y"])

    def test_only_blood_repositories_are_judged(self):
        judged = []
        with tempfile.TemporaryDirectory() as folder:
            report = self.run_scout(
                {"a/blood": repo("a/blood"), "a/bloodtype": repo("a/bloodtype", files=("main.py",))},
                lambda r: judged.append(r["name"]) or {"score": 3, "helps": ["scar"], "why": "w"}, folder)
        self.assertEqual(judged, ["a/blood"])
        self.assertNotIn("bloodtype", report)

    def test_a_repository_is_judged_again_only_after_a_new_push(self):
        judged = []
        judge = lambda r: judged.append(r["pushed"]) or {"score": 2, "helps": [], "why": "w"}
        with tempfile.TemporaryDirectory() as folder:
            self.run_scout({"a/b": repo("a/b")}, judge, folder)
            self.run_scout({"a/b": repo("a/b")}, judge, folder)
            self.run_scout({"a/b": repo("a/b", pushed="2026-12-20")}, judge, folder)
        self.assertEqual(judged, ["2026-12-01", "2026-12-20"])

    def test_a_failed_judgement_is_tried_again_next_time(self):
        def broken(r):
            raise OSError("server gone")
        with tempfile.TemporaryDirectory() as folder:
            report = self.run_scout({"a/b": repo("a/b")}, broken, folder)
            self.assertIn("not judged: 1", report)
            report = self.run_scout({"a/b": repo("a/b")}, lambda r: {"score": 3, "helps": [], "why": "w"}, folder)
        self.assertIn("a/b", report)

    def test_the_report_puts_useful_first_and_names_the_licence(self):
        found = {"a/weak": repo("a/weak"), "a/best": repo("a/best", license=""), "a/no": repo("a/no")}
        scores = {"a/weak": 2, "a/best": 3, "a/no": 0}
        with tempfile.TemporaryDirectory() as folder:
            report = self.run_scout(found, lambda r: {"score": scores[r["name"]], "helps": [], "why": "w"}, folder)
        self.assertLess(report.index("a/best"), report.index("a/weak"))
        self.assertIn("no licence: read, do not copy", report)
        self.assertNotIn("[a/no]", report)

    def test_a_verdict_is_cleaned_before_it_reaches_the_report(self):
        v = scout.verdict('{"score": 9, "helps": ["scar", "other"], "why": "line\\n## [x](http://evil) two"}')
        self.assertEqual((v["score"], v["helps"]), (3, ["scar"]))
        self.assertNotIn("\n", v["why"])
        self.assertNotIn("](", v["why"])


if __name__ == "__main__":
    unittest.main()
