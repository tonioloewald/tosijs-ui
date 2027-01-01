From https://ui.tosijs.net/doc-site-system/#let-another-service-vouch-for-a-visitor

#### Let another service vouch for a visitor

If your people are already signed in to a service of your own, it can let them in, in place of a
link and a code. It is off unless you set it, on the machine that runs the dev server, beside your
other preview settings (`~/local-secrets/tosijs-preview.env`, or the environment):

```bash
PREVIEW_VISITOR_CHECK=<a command>
PREVIEW_VISITOR_SIGN_IN=https://who.example.com/?open={url}   # optional
```

1. The service sends its visitor to `https://<workspace>/__enter?token=<key>&to=<path>`, where the
   key is 32 random bytes in base64url.
2. The dev server runs your command with `--`, the key, and the workspace's origin as its last three
   arguments. To let the visitor in, it prints who they are and exits 0. Anything else is a no, and
   so is ten seconds without an answer. Name the program itself, not `npm run`, which drops the
   `--`: a key can begin with a dash, and would then be read as an option.
3. The visitor goes on to `<path>`, with the key gone from the address.

**It opens the pages and the [test checklist](#test-checklists), and nothing else.** Saving a file
runs code on your machine, so that still takes an edit link. Access lasts a day, across restarts,
and then the visitor comes through the service again. A browser that can edit already still can.
With `PREVIEW_VISITOR_SIGN_IN` set, the page that asks for a link has a **Sign in** button too.

**Your command is the lock.** It should accept a key once, for a minute or so, only for the origin
it was made for, and only from people you mean to let in. Any of them can change an answer another
has given to the checklist, and it doesn't say who did.

Strangers can bring keys too. After three bad ones in a minute, an address is refused without running
your command. Somebody with a few addresses could still keep it busy, and then a link is the way in.
