#!/bin/sh
# Writes tools/blood-primer.md, the Blood reference local models get. Run after a toolchain update,
# then: python3 -I tests/test_primer.py
cd "$(dirname "$0")" || exit 1
{ cat <<'HEAD'
# Writing Blood

This repository contains Blood code. Blood is not Rust: do not guess syntax or library names.
Use only what this reference, `blood guide <topic>` (run_command) or the existing code shows.
To find a std function: `blood map --sig std/text.blood` (or another std file), inside the package folder.

## Workflow
1. Find the place with search_code, then read only the lines around it. Do not read whole files or reread them.
2. Write the code early: the compiler shows what is wrong faster than more reading does.
3. After each edit run `blood test` in the folder that holds `package.blood`. Read the diagnostic and fix it first.
4. There is no `let mut`: every `let` can be changed, `let n: u64 = 0` then `n += 1`.
5. A failed `assert a == b` prints `"left" != "right"`: left is `a`, what the code returned. Work out the right
   answer by hand from the task text. Never copy the program's output into a test's expectation to make it pass.
   Give each case in a test its own fresh value: a second call on an object the first already changed can pass
   without doing anything.
6. Test the awkward inputs too: empty text, one item, non-ASCII letters, and non-ASCII punctuation such as `—` `…` `«`.
7. Before you finish, go through the task sentence by sentence and check the code does each one.
8. Then reread your comments: they may claim only what the code does.

## Mistakes made here most often
These are Rust habits. None of them is Blood:
| Error or habit | Write instead |
|---|---|
| `old_syntax: let mut` (by far the most frequent) | `let n: u64 = 0` then `n += 1`, also in tests and loops |
| `syntax_error` on `if let` | `if value is .Some(x) { .. }` or `let .Some(x) = value else { return }` |
| `dot_call`: `.to_string()`, `.to_lower()` on str | `.clone()`; `std.text.lower(s)` |
| `dot_call`: `.unwrap()` | `?? fallback`, or `let .Some(x) = value else { .. }` |
| `view_escapes`, or `convention_mismatch` asking for `move` | you stored borrowed text: push or return `x.clone()` |
| `type_mismatch`: `str` does not support `[]` | `s.byte(i)` for a byte, `s[a..b]` for text |
| `for_break_value_without_else` | `for x in xs { if ok(x) { break true } } else { false }` |

```blood
/// The first word of each line that has one.
fn first_words(text: str) -> Vec<str> {
    let out: Vec<str> = []
    for line in text.lines() {
        let words = line.trim()
        if words.is_empty() { continue }
        let end: u64 = 0
        while end < words.len() && words.byte(end) != ' ' { end += 1 }
        out.push(words[0..end].clone())
    }
    move out
}

test "first words" {
    let found = first_words("ein Wort\n\nzwei")
    assert found == ["ein", "zwei"]
    let long = for word in found {
        if word.len() > 3 { break true }
    } else { false }
    assert long
    let first: Option<str> = found.get_cloned(0)
    if first is .Some(word) { assert std.text.lower(word) == "ein" }
}
```

## Characters and text
Never classify or lower-case text byte by byte: a byte of `ä` or `—` is not a character. Use
`for c in s.chars()` (c is a `u32` code point) with:
  std.text.is_alphabetic(c)  std.text.is_alphanumeric(c)  std.text.is_whitespace(c)  -> bool (any script)
  std.text.lower_char(c) -> u32    std.text.eq_fold(a, b) -> bool
  std.text.push_char(mut s, c)     std.text.from_scalar(c) -> str
Slicing a str inside a multi-byte character traps.
`s.byte(i)` with `i >= s.len()` also traps and crashes the program. Test `i < s.len()` before every `byte` call,
and test input that ends where your scan is still running (a line that is only `2026` for a number scanner).

## Example
```blood
/// The lower-cased first letter of every word.
pub fn initials(phrase: str) -> str {
    let out = ""
    let inside = false
    for c in phrase.chars() {
        let letter = std.text.is_alphabetic(c)
        if letter && !inside { std.text.push_char(mut out, std.text.lower_char(c)) }
        inside = letter
    }
    move out
}

struct Score {
    name: str,
    points: u64,
}

/// Highest points first, equal points by name.
fn ranked(mut scores: Vec<Score>) -> Vec<str> {
    scores.sort_by { a, b =>
        if a.points == b.points { a.name.cmp(b.name) } else { b.points.cmp(a.points) }
    }
    [ "${s.points} ${s.name}" for s in scores.view_of() ]
}

/// Counting with a map: read with `lookup`, write with `insert`.
fn tally(names: Vec<str>) -> Map<str, u64> {
    let counts: Map<str, u64> = Map.new()
    for name in names {
        let so_far = counts.lookup(name.clone()) ?? 0
        counts.insert(name.clone(), so_far + 1)
    }
    move counts
}

/// In a test, `catch` must cover every failure of the call: end it with `_ => ?`.
test "a failure can be checked" {
    let got = try {
        std.num.parse_u64("x")?
    } catch {
        std.Malformed { .. } => 7u64
        _ => ?
    }
    assert got == 7u64
}

test "examples" {
    assert initials("Ärger, über — alles") == "äüa"
    let scores: Vec<Score> = [Score { name: "b", points: 1 }, Score { name: "a", points: 1 }, Score { name: "c", points: 5 }]
    assert ranked(mut scores) == ["5 c", "1 a", "1 b"]
    let counts = tally(["x", "y", "x"])
    assert (counts.lookup("x") ?? 0u64) == 2
    counts.for_each { name, n => assert n >= 1u64 && !name.is_empty() }
}
```

## Write this, not that
HEAD
sed -n '/^| Write | Not |/,/^$/p' "$HOME/.blood/toolchains/v$(blood -V | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1)/share/skill/SKILL.md"
blood guide std
} > blood-primer.md
