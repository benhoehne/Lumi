# Fork notes (benhoehne/Lumi)

Lumi Desktop is used as the H5P editor. The HTML/SCORM batch export moved to
[h5p-export-cli](https://github.com/benhoehne/h5p-export-cli); the CLI in this fork (`npm run batch-export`)
stays as a fallback.

## Patches on top of upstream
- SCORM adaptor and manifest fix (`assets/scorm-client/h5p-adaptor.js`, `src/ops/export-h5p.ts`)
- Batch export CLI (`src/cli/batch-export.ts`, `CLI-BATCH-EXPORT.md`)
- Editor width 1240 px: the editor client is only shipped built, so this is a one-value patch in
  `client/assets/content-editor-*.js` (`maxWidth:"1000px"` to `"1240px"`); it has to be re-applied after every
  upstream update.

## Backlog
- **H5P Core 1.28 in the editor.** Upstream Lumi 1.0.3 and its H5P-Nodejs-library (9.3.3 / 10.0.x) support Core
  1.27 at most; the issue "H5P API version 1.28" in Lumieducation/H5P-Nodejs-library is open. Until it is solved,
  packages for the new look are built by tts (`H5P_LIBSET=v128`) and exported by h5p-export-cli with the 1.28 core;
  the editor cannot open them. Develop in this fork: bump the core and editor files to 1.28 in the
  h5p-server dependency (or a fork of it), then test with the H5P suite (T2 to T5).
