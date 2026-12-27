# StillTally · Photo backup checker

[简体中文说明](README.zh-CN.md) · [中文在线演示](https://liuzhiqiang2024-maker.github.io/StillTally/?lang=zh#demo) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

**Did every photo make it to the backup drive?** StillTally compares two folders by content and shows where renamed files went, which names now point to different files, and which originals need another look.

**[Try a sample album](https://liuzhiqiang2024-maker.github.io/StillTally/?lang=en#demo)**　·　[Compare folders](https://liuzhiqiang2024-maker.github.io/StillTally/)　·　[Download the offline HTML](https://github.com/liuzhiqiang2024-maker/StillTally/releases/latest/download/StillTally.html)

In the sample, `Coast.png` appears in two albums but only once on the backup drive. [Would you want a warning? Share your choice in the discussion.](https://github.com/liuzhiqiang2024-maker/StillTally/discussions/1)

![StillTally identifies a missing photo, shows two different pictures named River.png and finds renamed copies](docs/demo.gif)

The sample runs without access to your folders. For a private library, download the single HTML file and open it offline. No install, account, uploads or telemetry. The hosted page loads from GitHub Pages. All file comparison runs locally.

## Three things file counts can hide

| Your originals | Your backup | What you see |
| --- | --- | --- |
| `Trip/River.png` | Same name, different picture | A conflict with side-by-side previews |
| `Trip/Sea.png` | The original bytes in `Archive/Day-6.png` | Match with the new path |
| Two copies of the same photo | One copy | Two matching rows, one unique content match |

## Try it offline

1. Save [StillTally.html](https://github.com/liuzhiqiang2024-maker/StillTally/releases/latest/download/StillTally.html) or use **Download raw file** on [index.html](index.html).
2. Open the file in a recent desktop Edge or Chrome browser. Switch languages in the header if needed.
3. Click **Try a sample album**. The app generates 11 originals and 10 backup files in memory and runs the actual comparison. Look at the two different pictures called `River.png` and the missing `Dawn.png`.
4. To check your own files, pick two separate, non-nested folders. Use local files or a mounted drive or NAS share. Download cloud originals and unpack archives first. Pause sync and avoid edits during the check.

The app reads supported files in subfolders, compares size and content fingerprints, and flags same-name conflicts even when another copy has moved. One backup file can match multiple originals. Unique content counts and duplicate groups help explain the difference.

Open a row for paths, fingerprints and previews where supported. Export all or filtered results to CSV, or save an interactive HTML report without media. Treat reports as private. They may contain names, paths, timestamps, pairing IDs and fingerprints. **Copy summary** contains aggregate counts only.

## What the check covers

- All bytes of each readable media file are processed. Files up to 8 MiB use SHA-256. Larger files use SHA-256 over the ordered raw SHA-256 digests of fixed 8 MiB blocks. The latter carries a distinct prefix and differs from an ordinary whole-file digest.
- [Supported extensions](src/core.js) include common photos, camera RAW formats and videos. Browser decoding support is separate. Unavailable previews can still be checked.
- The app looks for [Apple pairing identifiers](https://developer.apple.com/documentation/avfoundation/avcapturephotosettings/livephotomoviemetadata) in supported stills and movie files. Same-stem hints are labeled separately. Unsupported layouts and stripped metadata can hide pairs. Automated tests for these tags use synthetic metadata.
- Unsupported extensions, cloud accounts, ZIP contents, album membership, edits, AppleDouble files and JSON/XMP sidecars are outside the comparison. Transcoding or editing metadata may change bytes without visibly changing the picture.
- A few format checks flag obvious problems. They do not verify playability. Read failures are reported, but the browser may omit inaccessible files or folders entirely. Folder handles allow a second metadata check. File-list fallback cannot establish folder identity. This is not an atomic snapshot.
- Memory consumption grows with file count. Try smaller folders if a browser runs out of memory. Re-select folders after changes.

**Keep your originals.** A match does not prove that an initial export was complete, that the copies are on independent devices or that a backup can be restored. Retain an independent copy and test a restore.

## Help test real-world backup workflows

Tried a phone export, USB drive or NAS? [Tell us what was hard to verify](https://github.com/liuzhiqiang2024-maker/StillTally/issues/new?template=feedback.yml). We especially welcome reports about Live Photo pairs and renamed albums. Share invented filenames and counts only. Keep your personal media, reports, paths and IDs private.

See [Contributing](CONTRIBUTING.md) for the build and test commands.
