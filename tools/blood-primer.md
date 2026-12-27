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
| Write | Not |
|---|---|
| `pub` exported items/fields; `priv` hidden | bare new items |
| `@derive(Copy)` / `linear struct` | `copy struct` |
| `let i: u64 = 0`; `i += 1` | `let mut` |
| `loop (i: u64 = 0) { ... continue(i + 1) }` | `recur(..)` |
| `provide { std.mem.Arena } { .. }` | `region { .. }` |
| `s.len()`, `v.len()`, `m.len()` | `s.len` |
| `get_view` / `get_cloned` (`get` fails, `[i]` traps) | `v.get(i)?` |
| `dbg(expr)` (stderr; banned in external deps) | ad-hoc prints |
| `std.sys.Stdio.write_out(s)?` (in `Host`) | `std.os.print` (needs FFI) |
| `pub fn main() -> u8`: the exit status | `std.os.exit(1)` (needs FFI) |
| `std.os.args()[0]`: the first argument, not the program's name | `std.os.args()[1]` |
| `.Some(x)`, `.None`, `.Ok(x)`, `.Err(e)` | `Option.Some { value: x }` |
| `f() catch { E { .. } => v }`, `f() ?? v` | `catch { _ => () }` |
| `f(mut x)`, `f(move x)` (dot `mut` is automatic) | `f(x)` for `mut`/`move` |
| `fn f(x: T) -> U needs { S } fails { E }` | `needs`/`fails` before `-> U` |
| `if x is .Some(v)`, `let .Some(v) = x else { return }` | 2-arm `match` -> `bool` |
| `std.u64.MAX`, `fail .BadInput` | `u64::MAX`, `fail MyError.BadInput` |
| `'\n'`, `x + 1`, `[]`, `Map.new()` (omit inferred types) | `10u8`, `Vec.new<T>()` |
| `x.to_u64()`, `"hi $name (${u.age + 1})"`, `s.push(t)` | `as`, `"$u.age"`, `+` on `str` |
| `for i in 0..n`, `1..=n`; `match` guards `x if ...` | typed binder / range patterns |
| `xs.filter { x => x.ok }`, `A -> B`, `ensures { r => r > 0 }` | `\|x\|`, `\|A\| -> B` |

Blood std (exact sigs; params borrow unless mut/move; `blood map --sig std/FILE.blood`)
CLI: pub fn main() fails { std.sys.IoError, std.Malformed } { provide { std.sys.Host } { let a = std.os.args(); let s = if a.len() > 0 { std.sys.Fs.read_text(a[0])? } else { std.sys.Stdio.read_all_bytes(std.u64.MAX)?.to_str()? }; std.sys.Stdio.write_out(s)? } }
str/std.text ("$x" "${e}"; .clone()->str; s[a..b]->view str traps utf8_boundary; see .chars()/.floor_char_boundary):
  .len()->u64 .byte(u64)->u8 .is_empty()->bool .starts_with(str)->bool .ends_with(str)->bool .contains(str)->bool
  .find(str)/.find_from(str,u64)->u64 fails { NotFound } mut .push(str)
  .trim()->str .split(str)->Vec<str> .lines()->Vec<str> .replace(str,str)->str
  std.text: join(Vec<str>,str)->str show<T:Show>(T)->str push_u64(mut s:str,u64) push_i64(mut s:str,i64)
  from_utf8(Vec<u8>)/from_utf8_slice([u8])->str fails { Malformed }
  .chars()->std.text.Chars (for c:u32) .is_char_boundary(u64)->bool .floor_char_boundary(u64)->u64 std.text.decode_char(str,u64)->std.text.Decoded
std.bytes.Bytes (auto-borrows [u8]; std.bytes.of_str(str)->Vec<u8>):
  Bytes.new()->Bytes Bytes.with_capacity(u64)->Bytes .len()->u64 .is_empty()->bool .view_of()->[u8]
  mut: .push_byte(u8) .push_str(str) .push_bytes([u8]) .push_u64(u64) .push_i64(i64) (decimal text)
  mut: .push_u{16,24,32,64}_{le,be} (raw bytes) .clear() .slice_mut(u64,u64)->[u8]
  .to_str()->str fails { Malformed } | Bytes.into_vec(move b:Bytes)->Vec<u8>
std.Vec<T> (prelude, no std.collections; auto-borrows [T]; v[i] traps):
  [] Vec.new<T>()/Vec.with_capacity<T>(u64)/Vec.filled<T>(u64,move T)->Vec<T> .len()->u64 .is_empty()->bool .contains(T)->bool
  mut: .push(move x:T) .pop()->T fails { NotFound } .clear() .sort() .sort_by((T,T)->Ordering fails E) fails E
  .get(u64)->T fails { NotFound } .get_view(u64)->Option<view T> .get_cloned(u64)->Option<T>
  .slice(u64,u64)->Vec<T> .view_of()->[T] .items.slice_mut(u64,u64)->[T]
std.Map<K,V> & std.Set<T> (prelude; K/T: Eq+Hash; Map keeps insertion order until .remove; mut .shift_remove(K)->Option<V> keeps it):
  Map.new<K,V>()->Map<K,V> mut .insert(move k:K,move v:V) mut .remove(K)->Option<V> .len()->u64 .contains(K)->bool
  .get(K)->V fails { NotFound } .lookup(K)->Option<V> .get_view(K)->Option<view V> .keys_view()->[K] .for_each((K,V)->() fails E) fails E
  std.OrderedMap<K,V> (not prelude; keeps order on .remove): std.OrderedMap.new<K,V>() mut .insert(move k:K,move v:V) mut .remove(K)->Option<V> .get/.get_cloned/.get_view .for_each
  Set.new<T>()->Set<T> mut .insert(move x:T)->bool mut .remove(T)->bool .contains(T)->bool .len()->u64 .items_view()->[T]
std.num: parse_u64(str)->u64/parse_i64(str)->i64 fails { Malformed, std.Overflow } | parse_f64(str)->f64 fails { Malformed }
  min/max(move a:T,move b:T)->T clamp(move x:T,move lo:T,move hi:T)->T | .to_u64/i64/f64/u8()
Option<T> & Result<T,E> (try { f()? } catch { E{..}=>.. }; try f()->Result<T,E>):
  .Some(v)/.None o??fb let .Some(v)=o else{..} .is_some()->bool .is_none()->bool
  move o: .unwrap_or(move fb:T)->T .map((move T)->U fails E)->Option<U> fails E
  Result: ? propagates .is_ok()->bool .is_err()->bool | move r: .ok()->Option<T> .err()->Option<E>
std.sys.Fs (needs { std.sys.Fs }; in Host; all fail { std.sys.IoError }):
  read_text(str)->str fails { std.sys.IoError, Malformed } read(str)->Vec<u8> write(str,Vec<u8>) std.sys.write_text(str,str)
  list(str)->Vec<std.sys.DirEntry> exists(str)->bool make_dir_all(str) open(str,std.sys.OpenHow)->std.os.Fd close(move fd:std.os.Fd)
std.sys.Stdio/Env/Process (in Host) | std.os (Libc NOT in Host):
  Stdio: eprintln(str) | fails { std.sys.IoError }: read_in(mut std.bytes.Bytes)->u64 (0=EOF) write_out([u8])
  Env: var(str)->Option<str> arg(u64)->Option<str>
  Process: run(std.sys.command(str))->std.sys.Output fails { std.sys.IoError, std.sys.Nonzero } | std.sys.spawn_io doesn't wait
  std.os: args()->Vec<str> needs { std.sys.Env } | print/eprint(str) needs { std.os.Libc } fails { std.os.Errno } | env(str)->str needs { std.sys.Env } fails { NotFound }
std.json (@derive(std.Json); field @std.Json(omit_empty)): encode<T:std.Json>(T)->str decode<T:std.Json>(str)->T fails { std.json.Bad }
  Cursor.new([u8])->Cursor | fails { std.json.Bad }: .field(str)->Cursor .as_u64()->u64
  format_pretty(str)/format_pretty_with(str,PrettyOptions)->str fails { std.json.Bad } encode_pretty_into<T:std.Json>(T,PrettyOptions,mut std.bytes.Bytes)
  push_str_with(mut std.bytes.Bytes,str,PutStrOptions) PrettyOptions{indent:u64=2,max_output:u64=0} PutStrOptions{escape_del:bool=false,escape_non_ascii:bool=false}
std.path: join(str,str)->str parent(str)->str fails { NotFound } normalize(str)->str relative(base:str,p:str)->str OsPath.from_str(str)->OsPath | cli.RawOperand
tests: std.r#test.TempDir.with_prefix(str)->TempDir needs { std.sys.Env, std.sys.Fs } fails { std.sys.IoError } .close(move t) needs { std.sys.Fs } fails { std.sys.IoError } | provide { std.sys.MemFs } | UI: pkg/ui/app ui.app.run
