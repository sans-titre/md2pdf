# Trying Tampon on your own text

For someone who tries Tampon from the command line, on a real text and a real
template, and says what went wrong. Linux on amd64 (Debian 12 or Ubuntu 24.04).

## 1. Install

Download the `.deb` as the [README](../README.md#install) says, then:

```bash
sudo apt install ./tampon_*_amd64.deb
dpkg -s tampon | grep Version   # the version installed
```

The first `md2pdf` creates `~/Documents/Tampon/`, with the bundled templates,
examples, printers and colour profiles.

## 2. Make a PDF from an example

```bash
cd ~/Documents/Tampon/examples/field-notes
md2pdf field-notes.md          # writes field-notes.pdf beside it
```

## 3. Your template

A template is a folder. Copy the one you were given, whole, into
`~/Documents/Tampon/templates/`: its name is the folder's
(`~/Documents/Tampon/templates/booklet/` is the template `booklet`).

## 4. Your text

Put the `.md` in a folder of its own, its images beside it or below. Its
header names the template and gives what the template asks; its starter
(`~/Documents/Tampon/templates/<name>/<name>.md`) shows how:

```markdown
---
template: booklet
title: …
---
```

Then:

```bash
md2pdf memo.md                 # writes memo.pdf beside it
md2pdf --watch memo.md         # makes it again at each save, until Ctrl+C
```

Open `memo.pdf` in a reader that reloads a changed file (GNOME's Document
Viewer, Okular) beside your editor. What Tampon refuses is told in the
terminal, each with its line.

## 5. For a printer

```bash
md2pdf --printer sample memo.md
```

`sample` is `~/Documents/Tampon/printers/sample.txt`; a print shop's own file,
or the `.joboptions` it sends, goes in the same folder
([printers/README.md](../printers/README.md)).

## 6. Say what went wrong

For each snag: the command, what the terminal said, what you expected, and the
version (`dpkg -s tampon | grep Version`). The log is
`~/.local/state/tampon/tampon.log`.
