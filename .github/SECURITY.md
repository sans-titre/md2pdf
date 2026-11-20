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

Tampon is a local application: by default the server listens on `127.0.0.1`
only, and it rejects requests whose `Host` or `Origin` is not local and `POST`
requests that are not JSON, so other websites cannot drive it from your browser.

Markdown is not sanitised and its HTML is rendered by WeasyPrint, which runs
no JavaScript and fetches over HTTP and HTTPS only, so a text cannot put a
file of your disk into a PDF. Treat Markdown or templates from untrusted
sources with the same care as opening untrusted files.
