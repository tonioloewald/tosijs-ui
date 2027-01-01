From https://ui.tosijs.net/localize/#creating-localized-string-data

## Creating Localized String Data

The data is a TSV table (the format is below): write the reference column, then fill in the
rest. Any spreadsheet that exports TSV will hold it.

My [localized](https://docs.google.com/spreadsheets/d/1L0_4g_dDhVCwVVxLzYbMj_H86xSp9lsRCKj7IS9psso/edit?usp=sharing)
Google Sheet is laid out this way, and you're welcome to copy it as a template. Its cells fill
themselves with `googletranslate` formulas. If you code with a language model, **that model is a
far better translator** than the formulas, for the reasons below.

**Translate the whole table at once with a language model, and tell it what each string is.**
Don't translate cell by cell. A per-cell translation formula in a spreadsheet was the simple
option until recently, and it gets the sense wrong all the time, because it sees one word and
cannot know that "Paste" is a button or that "Strong" describes a password. This site's table
was made that way, and in December 2026 about a quarter of its cells were wrong:

- "Chinese" and "Korean" were the words for the people (中国人, 한국인), not the languages
  (中文, 한국어). "Finnish" had the same error before it.
- "Paste" was *dough* in Korean and Italian.
- "Table" was furniture in German, Spanish, Italian and Chinese.
- "Save" was saving money, "Quit" was resigning from a job, and "Justify" was justifying
  oneself.
- Buttons used infinitives where Finnish and Swedish interfaces use imperatives.

Given the whole table, a model can tell which sense each string needs, and it corrected these.
Give it:

- the table, with the reference column filled in and the `#annotations` kept;
- what each string is: a command on a button or menu item, a label or heading, or a word
  describing something (and what it describes);
- which platform's conventions to follow where they differ, e.g. Japanese uses カット and
  ペースト on macOS but 切り取り and 貼り付け on Windows;
- the shape to keep: the same rows and columns, tab-separated, `"` where a cell inherits.

Then have someone who speaks each language read the rows you use before you ship them.

The format of the input data is a table in TSV format, that looks like this:

en-US | fr | fi | sv | zh
------|----|----|----|----
English (US) | French | Finnish | Swedish | Chinese (Mandarin)
English (US) | Français | suomi | svenska | 中文（普通话）
🇺🇸 | 🇫🇷 | 🇫🇮 | 🇸🇪 | 🇨🇳
Icon | Icône | Kuvake | Ikon | 图标
Ok | D'accord | OK | OK | 好的
Cancel | Annuler | Peruuta | Avbryt | 取消

- Column 1 is your reference language.
- Row 1 is [language code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes).
- Row 2 is the name of the language in your reference language.
- Row 3 is the name of the language in itself (because it's silly to expect people
  to know the name of their language in a language they don't know)
- Row 4 is the flag emoji for that language (yes, that's problematic, but languages
  do not have flags, per se)
- Rows 5 and on are user interface strings you want to localize

Finally, create a `tsv` file and then turn that into a Typescript file by wrapping
the content thus:

```
export default `( content of tsv file )`
```

You use this data using `initLocalization()`.
