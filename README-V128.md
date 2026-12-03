# Lumi with H5P Core 1.28 (v128)

This branch (`se/lumi-v128`) is upstream Lumi 1.0.3 plus the changes needed to open and edit
`.h5p` files made for H5P Core 1.28 as a local desktop app. It contains no other fork changes:
the SCORM fixes, the batch export CLI and `FORK.md` are not part of it (use `h5p-export-cli` for
batch export). The editor is widened to 1240 px by a one-value patch of the built editor client
(`client/assets/content-editor-*.js`, `maxWidth` 1000px to 1240px, commit "Widen the editor to
1240 px"); repeat it if the client is replaced by an upstream update.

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
| `builder.config.v128.js`, `scripts/adhoc-sign.js` | Packaging for an installed Apple Silicon app named "Lumi v128" (see below). |
| `client/assets/content-editor-*.js` | Editor width 1240 px. |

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

## Run from the repository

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

## Installed app "Lumi v128" (Apple Silicon)

The target `builder.config.v128.js` builds an arm64 app that is separate from the stock Lumi:

| | Stock Lumi (`builder.config.js`) | Lumi v128 (`builder.config.v128.js`) |
| --- | --- | --- |
| Product name, app file | Lumi, `Lumi.app` | Lumi v128, `Lumi v128.app` |
| Bundle id | `education.lumi.lumi` | `education.lumi.lumi.v128` |
| Data folder (content, libraries, settings) | `~/Library/Application Support/Lumi` or `.../lumi` (not checked; either way a different folder) | `~/Library/Application Support/Lumi v128` |
| Architectures | arm64 and x64, signed, hardened runtime | arm64 only, no identity, no hardened runtime, no notarization |
| Update feed | GitHub releases of Lumi | none (no `app-update.yml`), so the stock updater cannot replace it |

Both apps can be installed at the same time. Both register the `.h5p` file type; choose the app
in Finder with Open With, or Get Info, Open with, Change All.

The v128 libraries are in `assets/h5p/libraries-v128` and are unpacked outside the asar archive
(`asarUnpack`). Run `npm run libraries:v128 -- ../tts` before the build, otherwise the app contains
the classic set only.

### Build on the Mac

```bash
git clone https://github.com/benhoehne/Lumi.git && cd Lumi && git checkout se/lumi-v128
git clone https://github.com/benhoehne/tts.git ../tts && git -C ../tts checkout se/h5p-v128-customtypes
npm ci
npm run libraries:v128 -- ../tts
npm run build:mac:v128:dir        # the app folder: dist/mac-arm64/Lumi v128.app
# or, for an installer image:
npm run build:mac:v128            # a .dmg in dist/ (named after product, version and arch)
```

The build downloads Electron 34.2.0 for darwin-arm64 once. It needs no Xcode tools and no
certificate. On a Mac, `scripts/adhoc-sign.js` signs the app ad hoc (`codesign --sign -`), which
Apple Silicon needs to start the binaries.

### Install and first start

```bash
cp -R "dist/mac-arm64/Lumi v128.app" /Applications/
xattr -dr com.apple.quarantine "/Applications/Lumi v128.app"
open "/Applications/Lumi v128.app"
```

- An app built on the same Mac has no quarantine flag; the `xattr` command matters if the app or
  the dmg came through a download, AirDrop or a shared folder.
- If macOS still says the developer cannot be verified: Control-click (right-click) the app, Open,
  Open. Or System Settings, Privacy and Security, Open Anyway.
- If macOS says the app is damaged, repeat the `xattr` command and sign again:
  `codesign --force --deep --sign - "/Applications/Lumi v128.app"`.
- At the first start Lumi shows its setup page. Leave "Install default libraries" on (it is on by
  default); this installs the classic set and the v128 set on top. Automatic updates are off by
  default and have no feed in this app.
- Classic libraries only: start the executable from a terminal, with its own data folder:
  `LUMI_LIBRARY_SET=classic LUMI_USER_DATA="$HOME/lumi-classic" "/Applications/Lumi v128.app/Contents/MacOS/Lumi v128"`.
  (A variable set in the shell does not reach an app started with `open` or from the Finder.)

### What was checked without a Mac

- `electron-builder --mac dir --arm64` ran on Linux and produced `Lumi v128.app`: the executable is
  a Mach-O arm64 file, `Info.plist` has the bundle id `education.lumi.lumi.v128`, the name
  `Lumi v128` and the `h5p` file type, `Resources/app.asar.unpacked/assets/h5p/libraries-v128`
  holds the 67 library folders, and there is no `app-update.yml`.
- The same configuration built for Linux (`npm run build:linux:v128:dir`) and was started under
  Xvfb with an empty home folder: the data folder is `~/.config/Lumi v128`, the setup page offers
  the library install (on by default), afterwards 160 library folders are installed with
  `libraries-set.json` set to `v128`, and a v128 quiz package displays with the 1.28 theme. With
  `LUMI_LIBRARY_SET=classic` 144 folders are installed.

Not checked: the dmg build (it needs macOS tools), the ad-hoc signature, Gatekeeper behaviour, the
start of the arm64 app and the macOS data folder path (`~/Library/Application Support/Lumi v128`
follows from the product name by Electron's convention).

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
