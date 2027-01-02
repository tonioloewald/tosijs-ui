/*
What keeps a page's words in its column (#6407). `.doc-content` cuts off what is too wide for
it, so on a phone a table lost its last columns, and a long name in code its end.

`:where()` throughout, so that any rule of a site's own wins. Shared by the page before its
script runs (`doc-system-styles.ts`) and a doc browser with no doc-system stylesheet.
*/
export const fitStyleSpec = {
    // A word too long for a line breaks, rather than run out of the column. Not in a live
    // example: it is drawn as it would be in an app.
    ':where(.doc-content)': {
        overflowWrap: 'break-word',
    },
    ':where(.doc-content) :where(tosi-example)': {
        overflowWrap: 'normal',
    },
    // The renderer puts every table in one of these: too wide, it scrolls.
    ':where(.table-scroll)': {
        overflowX: 'auto',
    },
    // Room for a heading's link mark, which hangs 28px past the last word; the column's gutter
    // is the other 16px. From the start, so that nothing moves when the marks arrive, and not
    // for a heading in a live example, which has none.
    ':where(.doc-content :is(h2, h3, h4, h5, h6):not(tosi-example *)), :where(:is(h2, h3, h4, h5, h6):has(> a.heading-link))': {
        paddingInlineEnd: '12px',
    },
    '@media print': {
        ':where(.table-scroll)': {
            overflowX: 'visible',
        },
    },
};
