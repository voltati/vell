"""The Blood reference given to local models must be true. Run: python3 -I tests/test_primer.py"""
import os
import re
import shutil
import subprocess
import tempfile
import unittest

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIMER = os.path.join(REPO, "tools", "blood-primer.md")


class Primer(unittest.TestCase):
    def setUp(self):
        with open(PRIMER, encoding="utf-8") as f:
            self.text = f.read()

    def test_names_the_character_functions(self):
        for name in ("std.text.is_alphabetic", "std.text.is_alphanumeric", "std.text.is_whitespace",
                     "std.text.lower_char", "std.text.push_char"):
            self.assertIn(name, self.text)

    def test_examples_compile_and_pass(self):
        blocks = re.findall(r"^```blood\n(.*?)^```", self.text, re.M | re.S)
        self.assertTrue(blocks, "no Blood example")
        folder = tempfile.mkdtemp(prefix="primer-")
        self.addCleanup(shutil.rmtree, folder)
        with open(os.path.join(folder, "package.blood"), "w") as f:
            f.write('Package {\n    name: "primer"\n    version: "0.1.0"\n}\n')
        with open(os.path.join(folder, "examples_tests.blood"), "w") as f:
            f.write("\n".join(blocks))
        run = subprocess.run(["blood", "test", "examples_tests.blood"], cwd=folder, capture_output=True, text=True, timeout=600)
        self.assertEqual(run.returncode, 0, run.stdout[-1500:] + run.stderr[-1500:])
        self.assertNotIn("passed=0 ", run.stdout + run.stderr)

    def test_stays_small_enough_for_a_32k_context(self):
        self.assertLess(len(self.text), 12000)


if __name__ == "__main__":
    unittest.main()
