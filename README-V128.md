# Lumi with H5P Core 1.28 (v128)

This branch (`se/lumi-v128`) is upstream Lumi 1.0.3 plus the changes needed to open and edit
`.h5p` files made for H5P Core 1.28 as a local desktop app. It contains no other fork changes:
the SCORM fixes, the batch export CLI, `FORK.md` and the wider editor layout are not part of it
(use `h5p-export-cli` for batch export; the editor width patch is commit `a244cfa6` on
`se/upstream-1.0.3`, in `client/assets/content-editor-*.js`, and can be cherry-picked).

## What changed

| Area | Change |
| --- | --- |
| `config/h5p-config.ts` | Core API version 1.28 (`h5pVersion` 1.28). |
| `assets/h5p/core`, `assets/h5p/editor` | H5P Core 1.28.0 and editor client 1.28.2. |
| `scripts/fetch-h5p-core.sh` | Fetches the two pieces above from GitHub (`npm run core:fetch`). |
| `src/boot/h5p-assets.ts` | At start, patches the asset lists of h5p-server and of the copy inside h5p-html-exporter: 8 theme stylesheets, `js/h5p-tooltip.js`, cropper.css instead of darkroom.css. It runs in memory, so it survives `npm ci`. |
| `src/express/controller/render-content.ts` | Tooltip hotfix removed; the tooltip script now comes from the asset list. |
| `src/ops/libraries_copy.ts` | Each target library folder is deleted before it is copied, so no mixed old and new files remain. The library set is installed at start (see below). |
| `scripts/sync-libraries-v128.sh` | Copies the v128 library set from the tts repository into `assets/h5p/libraries-v128` (not tracked by git). |
| `src/main.ts` | `LUMI_USER_DATA` sets the data folder (for tests and a second profile). |

## Library sets

The app ships the classic Lumi libraries (`assets/h5p/libraries`, 144 folders) and optionally the
v128 set (`assets/h5p/libraries-v128`, 67 folders from tts `h5p_libraries/v128`).

- `LUMI_LIBRARY_SET=v128` (default): the classic set is installed first, the v128 set on top.
- `LUMI_LIBRARY_SET=classic`: only the classic set.

The installed set is recorded in `<userData>/libraries-set.json`. If it differs from the requested
set at start, the libraries are installed again. If you declined the library install in the setup
dialog, nothing is installed. If `assets/h5p/libraries-v128` is missing, the classic set is used.

Content made with an older minor version of a library is edited with the newest installed minor
version of the same major version (normal H5P behaviour). Opening classic content and saving it
therefore upgrades the libraries in the saved file, for example InteractiveBook 1.11 to 1.15. To
stay on the classic libraries, start with `LUMI_LIBRARY_SET=classic` and a separate
`LUMI_USER_DATA` folder.

## Run on the Mac

Needs Node.js and git. The branch was built and started with Node.js 20.20 (upstream declares no Node version).

```bash
git clone https://github.com/benhoehne/Lumi.git && cd Lumi
git checkout se/lumi-v128
npm ci
# The v128 library set comes from the tts repository (branch with h5p_libraries/v128,
# for example origin/se/h5p-v128-customtypes). Check it out next to Lumi, then:
npm run libraries:v128 -- ../tts
npm run build
npm run start            # same as: npx electron .
```

Separate data folder, for example to keep the app away from an existing Lumi profile:

```bash
LUMI_USER_DATA="$HOME/lumi-v128-data" npm run start
```

Open a file directly:

```bash
LUMI_USER_DATA="$HOME/lumi-v128-data" npx electron . /path/to/file.h5p
```

Disk image (unsigned, for the own Mac):

```bash
npm run build:mac:dev
```

`build:mac:dev` was not run for this branch (no macOS in the test environment); `npm run build`
and `npm run start` were.

## Update core and libraries

```bash
npm run core:fetch                 # Core 1.28.0 and editor 1.28.2 again (empties the targets first)
npm run libraries:v128 -- ../tts   # new library set from tts
```

For another Core version, pass the tags to `scripts/fetch-h5p-core.sh` (arguments core ref and editor ref), change the
version in `config/h5p-config.ts`, and check the asset lists in `src/boot/h5p-assets.ts` against
the h5p-nodejs lists for that version.

## Known limits

- The H5P Hub is not reachable offline. The console shows a 500 for `content-hub-metadata-cache`
  and an uncaught `Object` rejection; the original Lumi 1.0.3 does the same. The content type list
  shows the installed libraries.
- HTML and SCORM export uses h5p-html-exporter, which removes CSS nesting that Core 1.28 content
  uses. Use `h5p-export-cli` for exports of v128 content.
- Saving a project twice per click (two PATCH requests) comes from upstream Lumi and is part of
  the storage problems, which this branch does not touch.
- The menu entry Save only works when the content window is the only open window.
- Content that is empty or incomplete (no dialogs in Dialog Cards, ImageHotspots without an image
  in Interactive Book, no messages in Chat) shows errors in the player. This is a property of the
  content, not of the app.
