From https://ui.tosijs.net/doc-site-system/#one-source-several-outputs-placement-insets-and-conditional-text

#### One source, several outputs: placement, insets and conditional text

A site and each of its books are different arrangements of the same sources. Three pieces of
markup keep them from becoming copies that drift apart. All three are resolved by the build,
so the pages, the ePubs, `llms.txt` and the markdown copies of pages all receive finished
text, and a mistake in any of them **fails the build** instead of leaving a page quietly
short.

**Placement: a page sits somewhere different in each volume.** A doc has one `parent` and one
`order`, and a book inherits them. `placement` overrides them per volume, keyed by `book` name
(`"default"` for the main volume):

```text
```

Each entry may set `parent`, `order`, `pin` and `title`; `"parent": ""` puts the page at the
top level of that volume. Naming a volume here also binds the page into it, in addition to
whatever `book` says, so the name is written once. A page's own `"book": "none"` still
withholds it. The site nav is unaffected. A placement `parent` that is not a document in that
volume is a build error.

**Insets: write a passage once, show it in several pages.**

```text
→ the whole document
→ one heading's section of it
→ a fragment file that is not a page
```

The part after `#` is the heading's id, the same one an in-page link uses (see "Doc format").

The reference is tried as a document first (filename, slug or title, the same matching
`parent` uses) and then as a **fragment file**, relative to the page that includes it. A
fragment is how a passage exists without being a page of its own: a markdown file whose name
starts with `_` is skipped by extraction and can still be inset.

A fragment is the only kind of file an inset reads. It must be markdown, its name must start
with `_`, and it must be in a directory the docs are extracted from: a directory under
`docPaths` that is not ignored. A single file listed in `docPaths`, such as `README.md`, does
not make its folder one. A symlink is judged by what it points at, name and place both. So an
inset cannot reach a `.env`, a source file, or a page you hid: a hidden or draft document is
not in the corpus to be found by name, and it is not a fragment to be found by path. Anyone
who can edit a page can read the `_` fragments in those directories by insetting them, which
is what they are for.

What arrives is the passage without its place in the other page's outline: a whole document
loses its title heading and metadata block, and a section loses its own heading and runs to
the next heading of the same or a higher level. Write the heading you want in the page that
includes it. Live examples and inline tests in the passage run in every page they are inset
into. Insets nest; a cycle, a document or file that does not exist, a heading that does not
exist, and a file that is not a fragment are all build errors.

**Conditional text: wording for the site or for books only.**

```text
The examples in this chapter run in the online edition.

```

`"only"` takes `"site"` or `"book"`. The site, `llms.txt` and the markdown copies get the
site wording; every ePub and the Print output get the book wording. Blocks do not nest, and
an unclosed or unmatched block is a build error.

`only` chooses wording, not access. Both wordings are in the published `docs.json`
(`bookText` beside `text`), so do not put anything in a book-only block that a site visitor
must not be able to find.

The inset and `only` directives go on their own line at the top level of the document, like
the metadata block they are spelled after. One inside a list item, a blockquote or the middle
of a paragraph is a build error. One shown inside a code fence is an illustration and is left
alone.

**Print is not a volume.** The in-app Print output is the whole visible site in site order,
with the book wording. `placement` and `book` arrange ePub volumes only.

**What does not work on an assembled page.** Saving an edited live example back to its source
is refused on a page whose source uses an inset or conditional text, because the examples on
the page are no longer the examples in that file, in that order. Edit the source file; an
inset example lives in the file it is inset from.
