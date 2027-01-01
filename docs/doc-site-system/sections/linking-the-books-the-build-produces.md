From https://ui.tosijs.net/doc-site-system/#linking-the-books-the-build-produces

#### Linking the books the build produces

The build writes an ePub per volume — but a file nobody links to is a file nobody can
download. Three ways to surface them, cheapest first.

**A marker in any page.** Drop this where you want the list:

```text
- [tosijs-ui](/tosijs-ui.epub) *(ePub)*
```

It is replaced at build time with one markdown link per volume, using each volume's title
and its real output URL. Substituted into the corpus before pages render, so the static
HTML and the hydrated SPA show the same thing.

**A manifest.** Every build writes `/epub-volumes.json` to the output dir:

```json
[
  { "book": "", "title": "my-project", "filename": "my-project.epub", "url": "/my-project.epub",
    "coverFilename": "my-project-cover.png", "coverUrl": "/my-project-cover.png" },
  { "book": "field-guide", "title": "my-project — field-guide",
    "filename": "my-project-field-guide.epub", "url": "/my-project-field-guide.epub",
    "coverFilename": "my-project-field-guide-cover.png",
    "coverUrl": "/my-project-field-guide-cover.png" }
]
```

`coverUrl` is the volume's cover as a plain image, written beside the ePub (a PNG when
generated; an explicit `cover` keeps its own type). The two cover fields are present only
when the build wrote that file: they are read back from the output dir after the ePubs are
built, so a volume with no cover (no `@resvg/resvg-js` and no explicit `cover`, or a failed
ePub build) simply lacks them. `epubVolumeIdentity` does not return them, and a build that
sets `epub.output` writes the cover beside that file where the manifest does not look.

**The helper**, if you are generating links in your own code:

```typescript
import { listEpubVolumes, epubVolumeIdentity } from 'tosijs-ui/site'
```

If you run your own build in place of `buildSite`, `attachCovers(volumes, filesInOutputDir,
basePath)` adds the cover fields for the covers `buildEpub` wrote, and
`printCoverManifestUrl(config)` is the value to pass `generateSite` as `bookVolumes` so Print
can find them (the manifest is `VOLUME_MANIFEST`, `epub-volumes.json`). Pass `ebooks` too:
`listEpubVolumes(docs, config)` mapped to `{ title, url }`, or `[]` for a site with no ePub.
It is what the settings menu's "Download ePub" entry is built from; left unset, the entry
links to a name derived from `projectName`, which is a 404 on a site that builds no book.

> **Do not hard-code the filename.** It is _derived_ — `<project>-<volume>.epub` — so a
> hand-written link rots the moment a volume is renamed, and rots silently, since nothing
> checks that a link points at a file the build made. That is exactly how a project ships a
> valid ePub that nobody can download. The marker, the manifest and the helper all derive
> the name from the same function the ePub build uses, so they cannot disagree.

Note the title is for humans and the filename is an identifier: `epub.volumeTitles` renames
the former without moving the latter, so published links survive a retitle.
