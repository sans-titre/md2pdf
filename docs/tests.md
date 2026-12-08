**Draft** — the rules of the jump "tests a laptop runs" (ROADMAP); once
delivered, what stays goes to `.github/CONTRIBUTING.md`.

# Tests a laptop runs

The developer works on a laptop with little memory. The loop of work is one
module's tests (`make unit TESTS=…`), in seconds; `make integration` before
a merge; the package on every push in CI.

## What costs

Measured on `make integration`: the checks for a printer took the longest.
veraPDF starts a Java machine in a container of its own each time, before it
reads anything, and the script called it for each PDF, under two profiles:
PDF/UA (`--flavour ua1`) and md2pdf's PDF/X-4 (`test/pdfx/`).

## The angle of a test

A test starts from a person and what they do: a step of a guide, an answer
of a spec, a refusal they can meet. Its name says that case in their words.

- **What the person sees is what is checked**: the PDF, what it says, the
  line told, the status; not the path the code took to get there.
- **Real where it is cheap**: real files, real templates. A fake stands in
  only for what a test cannot have: the network, WeasyPrint in a unit test.
- **One test per case.** Variations of one rule are one case; the parser's
  own tests hold the list.
- **A corner case earns a test only if it would do harm**: write outside its
  folder, lose a person's file, print what a printer would refuse, let
  private data out. One test per harm, not per branch.
- **One claim, one level**: a unit test and an integration check never prove
  the same thing.
- **No test written for the coverage.** `make unit` reports it, with no
  floor. Google's reading serves as a guide
  ([Code Coverage Best Practices](https://testing.googleblog.com/2020/08/code-coverage-best-practices.html)):
  60 % acceptable, 75 % commendable, 90 % exemplary, more seldom worth the
  effort. A file far under is looked at, not filled.

## The rules

- **veraPDF once per profile.** A check that wants a PDF validated adds it
  to a list, with the sentence that names the check; the script keeps going.
  At its end, one veraPDF run per profile reads every PDF of its list, and a
  PDF that fails is told with its check's sentence. A PDF is kept until
  then: its copy waits in a folder the script removes only after, as a check
  goes on in its own folder and may remove a PDF or compose over it.
- **A PDF composed once.** Two checks that need the same text in the same
  template compose it once.
- What a check proves does not change: every check of today still runs,
  with the same verdict on the same PDF.

## Measured

Before and after, in the same state of the machine and one run at a time,
veraPDF was a large part of `make integration`, and most of it was its start,
not its reading: the PDFs read together, one run per profile, cost little
beside the starts they replace, and a check for a printer now takes what md2pdf
takes to compose its PDF. What is left is composing, and reading the PDFs with
poppler, the booklet's page by page.

One pair of checks composed the same text in the same template, the starter
letter for the screen, and shares its PDF. The others compose a text for the
screen and for a printer, which are two PDFs, or run the command again to test
what it says, which is no PDF to share. The figures, before and after, are in
the commit messages.
