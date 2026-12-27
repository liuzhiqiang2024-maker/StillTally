# Contributing to StillTally

A report is most useful when it includes your browser and OS, the selection method, a small invented folder layout, and expected versus observed matches. Please never attach private media, exports, local paths, content fingerprints, pairing IDs or screenshots of a personal library. Use the sample album or made-up files.

## Local checks

Node 24 is sufficient to build and run the unit tests. No runtime packages or build dependencies are required.

```sh
node tools/build.cjs
node tools/build.cjs --check
node --test tests/*.test.cjs
```

Edit files in `src/` and include the regenerated `index.html`. Keep the app standalone, read-only and offline. Please include a focused test for behavior changes and keep both languages usable. The workflow runs the unit tests and checks for a stale build. It attaches only the single-file app.

The optional UI test uses Playwright with Chromium. In a development checkout with Playwright installed, run `node tests/browser.cjs`. Set `STILLTALLY_BROWSER` to the path of a local Chromium-based browser if necessary. Add `--screenshots` to refresh the sample-only images in docs. The test uses an offline context and watches for HTTP requests. It exercises the demo, result filtering, previews, pagination, same-name confirmation, mobile widths and language switching.

## Source layout

The optional `node tools/record.cjs` task captures the demo GIF in a fresh offline browser. It requires Playwright and sharp 0.35 or later. It uses the generated practice album only.

- `core.js` assigns one status per source entry, groups live pairs, and escapes CSV cells.
- `fingerprint.js` reads bounded blocks with Web Crypto and performs limited structural checks.
- `live.js` uses bounded metadata reads for Apple identifiers.
- `scan.js` handles file lists, directory handles, cancellation and read failures.
- `app.js`, `art.js`, `style.css` and `page.html` form the UI and offline report.

## CSV contract

UTF-8 with BOM, quoted fields and CRLF rows. Source status codes are `exact`, `moved`, `missing`, `conflict` and `unknown`. For conflicts the backup path is a candidate with the same name. Count matches only for exact and moved. Multiple source entries can share one backup path.

Backup-only records use `extra` or `unverified`. A conflict candidate may appear again in a backup-only row. Full exports also include unrepresented identical copies as `additional_copy` and enumerator errors as `unreadable_folder`. Filtered exports cover the selected rows. Spreadsheet formula-like prefixes are escaped with a leading apostrophe. CSV contents are for review, never for automatic file deletion.

## Release checklist

Use the tracked source tree and sample screenshots only. Open the built HTML from disk in a clean browser. Run the demo and reopen a saved sample report. Test directory input with disposable folders on the target OS. Tag the version after review and attach the standalone HTML. Keep real trial material and reports outside the repository.
