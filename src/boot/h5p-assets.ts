import path from 'path';

/**
 * h5p-server 9.3.3 (and the copy of h5p-server 10.x inside @lumieducation/h5p-html-exporter)
 * ship asset lists for Core 1.27. H5P Core 1.28 has more core styles (fonts, theme, theme
 * variables, tooltip, table) and the core script h5p-tooltip.js; without them the content has no
 * new design and content types fail with "H5P.Tooltip is not a function".
 *
 * Newer h5p-server versions (11.x, not on npm yet) have these lists. Until Lumi uses them, the
 * lists are corrected here, in memory, at start. The JSON files are shared through the module
 * cache, so every user of the list sees the change. Nothing in node_modules is modified, so the
 * fix survives `npm ci`. The lists are the ones of H5P-Nodejs-library master (h5p-server 11).
 */

const CORE_STYLES = [
  'styles/h5p-fonts.css',
  'styles/h5p.css',
  'styles/h5p-confirmation-dialog.css',
  'styles/h5p-core-button.css',
  'styles/h5p-theme.css',
  'styles/h5p-theme-variables.css',
  'styles/h5p-tooltip.css',
  'styles/h5p-table.css'
];

const TOOLTIP_SCRIPT = 'js/h5p-tooltip.js';

interface IAssetList {
  scripts: { [group: string]: string[] };
  styles: { [group: string]: string[] };
}

function replaceAll(target: string[], items: string[]): void {
  target.splice(0, target.length, ...items);
}

function addScript(list: string[] | undefined, script: string): void {
  if (list && !list.includes(script)) {
    list.push(script);
  }
}

export function patchAssetList(list: IAssetList): void {
  replaceAll(list.styles.core, CORE_STYLES);
  addScript(list.scripts.core, TOOLTIP_SCRIPT);
  addScript(list.scripts.integrationCore, TOOLTIP_SCRIPT);
  if (list.styles.editor) {
    // the editor client of 1.28 ships cropper.css, not darkroom.css
    replaceAll(
      list.styles.editor,
      list.styles.editor.map((style) =>
        style === 'libs/darkroom.css' ? 'libs/cropper.css' : style
      )
    );
  }
}

/** Every copy of the asset lists that is installed: h5p-server of Lumi and the one of the HTML exporter. */
function assetListPaths(): string[] {
  const names = ['playerAssetList.json', 'editorAssetList.json'];
  const paths: string[] = [];
  const roots: (string | undefined)[] = [undefined];
  try {
    roots.push(require.resolve('@lumieducation/h5p-html-exporter'));
  } catch {
    // the exporter is optional here
  }
  roots.forEach((exporterEntry) => {
    names.forEach((name) => {
      try {
        const request = `@lumieducation/h5p-server/build/src/${name}`;
        paths.push(
          exporterEntry
            ? require.resolve(request, { paths: [path.dirname(exporterEntry)] })
            : require.resolve(request)
        );
      } catch {
        // this copy does not exist
      }
    });
  });
  return [...new Set(paths)];
}

let patched = false;

/** Patches the asset lists for Core 1.28. Call it before the H5P editor and player are used. */
export default function patchH5PAssets(): void {
  if (patched) {
    return;
  }
  assetListPaths().forEach((file) => {
    patchAssetList(require(file));
  });
  patched = true;
}
