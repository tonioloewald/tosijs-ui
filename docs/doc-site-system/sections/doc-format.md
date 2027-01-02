From https://ui.tosijs.net/doc-site-system/#doc-format

## Doc format

- **`.md` files** are included whole.
- **`/*#` … `*/` block comments** in `.ts`/`.js`/`.css` are extracted as
  markdown. The first heading is the page title.
- **Metadata** via a JSON block — `` (html) or
  `/*{ "pin": "bottom" }*/` (ts/js/css) — controls nav ordering, plus per-page
  SEO overrides (`description`, `keywords`, `image`, `noindex`, `headTitle`), the
  section `parent`, the page's shape (`layout`, `header`, `home`), a section read in order
  (`continue`), and the view its live examples open in (`exampleView`), all in the same block.
  YAML frontmatter can set `title`, `order`, `author`, `date`, `draft`, `layout`, `header`,
  `home`, `continue` and `exampleView`.
- **Nav order** is: pin bucket (`top` → none → `bottom`), then `order`, then
  title, then filename. Use **`order`** (a number, **lower first**; default 500)
  to rank items _within_ the same `pin` — e.g. two `"pin": "top"` docs with
  `"order": 1` and `"order": 2`. Siblings inside a section sort the same way.
- **Every heading has an `id`**, so `[see the errata](#the-1987-errata)` links to a
  heading on the same page and `/page/#the-1987-errata` links to it from anywhere. The id is
  the heading's text as GitHub slugs it: lowercased, everything that is not a letter, a
  number, a space, `-` or `_` dropped, and each space turned into `-`. So "What's new?" is
  `whats-new` and "Foo & Bar" is `foo--bar`. Letters of any script are kept. A heading
  repeated on one page gets `-1`, `-2`, and so on, in order. An entity such as `&copy;` adds
  nothing to the id. The build warns about an in-page link that matches no id on its page (it
  fails under `strict`).
- **Every live example has an `id` too**, made from the heading it is under: the example under
  "Closing tabs" is `/tabs/#closing-tabs-example`, and a second one there is
  `#closing-tabs-example-2`. A link to it scrolls to the example and flashes it. To choose the
  name yourself, put it on the fence (` ```js#my-example `); that one stays when you reword the
  heading. An example never takes a heading's id. `#example-3`, the page's third example, was
  every example's name until 1.22.5 and still works, but it means another example as soon as one
  is added above.
- **Readers get these links from the page.** A heading shows a link mark when it is pointed at or
  reached with the keyboard (always, where nothing can hover), and an example has one on its
  toolbar and in its menu. Pressing it goes there and copies the address. An embedded browser
  (`routing: 'memory'`) has none, since it has no addresses.
- **Search finds places, not only pages.** For the words a page's title doesn't have, a result
  can be one of its sections (by its heading, or by its text) or a live example (by its code),
  and opens there. So "carousel arrows" offers the carousel page, its section on attributes, and
  the example that has arrows.
- **Links between your files work as they do on GitHub.** `[Recipes](docs/recipes.md)` in the
  README and `[home](../README.md#install)` in that page go to the pages made from those files,
  on the site and in the ePub. One to a file that isn't a page (`[licence](LICENSE)`,
  `docs/PLAN.md`, `src/`) goes to that file on GitHub, if `projectLinks.github` is your
  repository's address and git tracks the file. A link to a markdown file that is neither is named by
  the build, and fails it under `strict`: publish the file, or link to it in full.
- **The build follows every link of the finished site**, images and `#anchors` included, and names
  the pages with one that reaches nothing. It doesn't know what only your host serves (an app
  at `/app/`): write such a link in full, `https://…`. A dev server's rebuilds skip it.
- **A table wider than the page scrolls in a box of its own**, by touch, mouse or keyboard, and a
  word too long for its line breaks. That is for markdown's tables: one written as HTML is as
  you wrote it, and the page cuts off what doesn't fit, so put it in
  `<div class="table-scroll">…</div>`.
- **Wikilinks**: `[[target]]` links to another page, `[[target|label]]` with your own text.
  The target is a page's slug (its file name, `[[registry]]` → `/registry/`) or, when no page
  has that slug, its title (`[[The feature registry]]` → `/registry/`). A slug always wins, and
  a title two pages share reaches neither. A wikilink names a **doc page**: link a static file
  or a hand-written page under your static folder with an ordinary `[label](/path/)`. The build
  warns about a wikilink that reaches no doc page, naming the file and the target (it fails
  under `strict`).
