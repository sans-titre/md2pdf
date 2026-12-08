# Security policy

## Supported versions

Only the latest release receives security fixes.

## Reporting a vulnerability

Please do not open a public issue. Email contact@baptistelaporte.fr with a
description of the problem and the steps to reproduce it.

You can expect an acknowledgement within a week. Once the issue is confirmed,
a fix is released and credited to the reporter, unless you prefer to remain
anonymous.

## Scope

md2pdf is a local command. For the time of a print it serves what WeasyPrint
fetches (the page, the template's files, the images the text names) on
`127.0.0.1`, on a port the system picks, and answers nothing else.

Markdown is not sanitised and its HTML is rendered by WeasyPrint, which runs
no JavaScript and fetches over HTTP and HTTPS only, so a text cannot put a
file of your disk into a PDF. Treat Markdown or templates from untrusted
sources with the same care as opening untrusted files.
