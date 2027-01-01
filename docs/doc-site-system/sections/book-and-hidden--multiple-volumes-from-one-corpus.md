From https://ui.tosijs.net/doc-site-system/#book-and-hidden--multiple-volumes-from-one-corpus

#### `book` and `hidden` — multiple volumes from one corpus

Two pieces of doc metadata decide **which book a page binds into, and whether it is
published at all**. Both are inherited down the `parent` chain, so you mark a section
rather than every leaf.

```text
→ bind into a volume called "field-guide"
→ bind into BOTH
→ on the site, in NO book
→ not published at all
```

| `book`        | result                                          |
| ------------- | ----------------------------------------------- |
| _(unset)_     | the default volume — `<name>.epub`              |
| `"some-name"` | its own volume — `<name>-some-name.epub`        |
| `["a", "b"]`  | bound into both volumes                         |
| `"default"`   | the main volume, named so a list can include it |
| `"none"`      | on the site, in no volume                       |

A list is what gets you shared front matter — a glossary, a licence page, a copyright
notice — bound into several volumes from one source file rather than copied per book.
`"none"` anywhere in a list wins: `["default", "none"]` is a contradiction, and the
reading that withholds is the safe one.

**The nearest declaration wins, outright.** A section can set `book: "field-guide"` and a
chapter inside it can still divert (`book: "other"`), join several volumes, or opt out
(`"none"`). A list _replaces_ an inherited value rather than adding to it, so a child is
never surprised by a volume it did not name.

**`hidden: true` means not published anywhere**: absent from `docs.json`, from the
generated pages, from every book, and from `llms.txt`. It is inherited, and a child
_cannot_ un-hide itself — accidentally publishing one chapter of a withheld section is
the failure worth preventing. `draft: true` in YAML frontmatter sets it.

> Before 1.9.0 `hidden` only removed a doc from the nav and the book, while its full text
> was still written into `docs.json` **and** it still got a pre-rendered page at its own
> URL. If you have been using `draft:` for working notes, they were public. They are not
> any more.

Volumes are discovered from the corpus — no extra configuration. Each is built in its own
child process, and `epub` settings (title, author, css, the `book` manifest) apply to all
of them. Note the two senses of the word: `config.book` is the **manifest** that curates
and orders docs _within_ a volume; a doc's `book` metadata selects **which** volume.
