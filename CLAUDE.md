# md2pdf

Turns Markdown into PDFs, for a screen and for a printer. Published as
`sans-titre/md2pdf`, private for now and meant to be public: write
everything here as public.

## What decides

1. `../../00-foundations/system-architecture.md` (how the client, the
   designer and the engine split the work), `md.md` (the Markdown of the
   ecosystem), `md2pdf.md` and `pdf.md` (what a PDF owes the client and the
   printer): the user's. Never edit them unasked.
2. `ROADMAP.md`: what is left and what is still open.
3. `README.md`, `.github/CONTRIBUTING.md` (checks, tests, commits, layout),
   `docs/architecture.md` (the ideas, the bricks, what lives on the machine),
   `docs/user.md` and `docs/designer.md` (the guides), `templates/README.md`
   and `printers/`: how md2pdf works today.

Where they disagree, the higher one wins and the lower one is fixed.

## With md2web

- md2pdf and md2web are run the same way: the same `make` targets, CI,
  checks and way of testing. A tool one gains, the other follows.
- What md2web shares (its `reader/`) is held here as a git subtree and
  never edited here: a change is made in md2web, then pulled with
  `make subtree pull`. `docs/reader.md` says how md2pdf reads a text.

## The project's rules

- Nothing in a PDF comes from the engine: every word, mark and colour is the
  client's or the template's.
- A language's typography (its quotes and apostrophes, its non-breaking
  spaces, before `; : ! ?`, inside « », between a number and its unit) is
  the engine's: no syntax for the client, nothing for the template to write.
- A PDF's profile follows where it goes: for the screen PDF/UA, for a
  printer PDF/X-4, for an invoice PDF/A-3.
- A comment only for a behaviour the code cannot show; otherwise clear names.
- Commits: a one-line Conventional Commits title, and a body when the why
  is not obvious; no co-author.
- Unit tests check input and output only. Integration tests read the PDF
  each example gives as a person would (`poppler-utils`, veraPDF), so they
  hold whatever engine prints it.
- `make integration` runs `md2pdf` on files in the app container, which it
  keeps idle for the time of the tests: no server, no port.
