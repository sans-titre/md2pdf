# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

First release from this repository. Earlier pre-releases, up to 0.3.0-rc.1,
were published from the previous repository with a French interface.

### Added

- Self-contained Debian package (amd64) bundling the server and
  chrome-headless-shell, with a desktop menu entry.
- `report` and `letter` templates, editable from `~/Documents/Tampon/templates/`.
- Language-aware hyphenation based on the browser language.
- An About screen with the copyright and license, SPDX license headers in every
  source file (checked by `make lint`), and `THIRD-PARTY-NOTICES.md`. The
  package ships a Debian `copyright` file covering the bundled components.
- Unit tests and a TypeScript type check, run by `make lint`.
- Template preview at `/preview/<name>`, to design templates in the browser.
- Live reload in development: source, UI and templates are mounted into the
  container and the server restarts on change.

### Changed

- Interface, code, templates and documentation are now in English. Template
  files are named `template-<name>.css`, and the shared files are `tokens.css`
  and `base.css`.
- Environment variables are prefixed with `TAMPON_`.
- A PDF no longer carries the name "Tampon" in its header and footer: nothing
  in a document comes from the engine.

### Security

- The server now rejects requests whose `Host` or `Origin` is not local, and
  `POST` requests that are not JSON, so a website open in your browser cannot
  drive Tampon on `localhost`.

### Fixed

- Composing no longer loops forever when the output folder is not writable.

### Known limitations

- The interface is available in English only. Internationalisation is planned.
