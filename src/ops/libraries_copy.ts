import path from 'path';
import crypto from 'crypto';
import { copy, existsSync, readdir, readJson, remove, writeJson } from 'fs-extra';

import { Context } from '../boot';

/**
 * The library sets that the app can install into the user's library folder.
 *
 * - classic: assets/h5p/libraries, the libraries of upstream Lumi (H5P Core 1.27 era, 144 folders)
 * - v128: assets/h5p/libraries-v128, the libraries for H5P Core 1.28 (H5P.Components,
 *   Question 1.5.5x, ...). It is not part of the repository; `npm run libraries:v128` copies it from
 *   the tts repository (h5p_libraries/v128).
 *
 * LUMI_LIBRARY_SET selects what is installed: "v128" (default, classic first and the v128 folders
 * on top) or "classic" (classic only).
 */
export type LibrarySet = 'classic' | 'v128';

const SET_DIRECTORIES: { [set in LibrarySet]: string } = {
  classic: 'libraries',
  v128: 'libraries-v128'
};

/** The file in the user data folder that records which set is installed. */
export function stampPath(ctx: Context): string {
  return path.join(path.dirname(ctx.paths.libraries), 'libraries-set.json');
}

export function selectedSet(): LibrarySet {
  return process.env.LUMI_LIBRARY_SET === 'classic' ? 'classic' : 'v128';
}

/** Folder with the bundled libraries of a set. In the packaged app they are unpacked from the asar. */
function sourceDirectory(ctx: Context, set: LibrarySet): string {
  const relative = path.join('assets', 'h5p', SET_DIRECTORIES[set]);
  if (process.resourcesPath) {
    const unpacked = path.join(
      process.resourcesPath,
      'app.asar.unpacked',
      relative
    );
    if (existsSync(unpacked)) {
      return unpacked;
    }
  }
  return path.join(ctx.paths.app, relative);
}

function setsToInstall(ctx: Context): { set: LibrarySet; source: string }[] {
  const sets: LibrarySet[] =
    selectedSet() === 'classic' ? ['classic'] : ['classic', 'v128'];
  return sets
    .map((set) => ({ set, source: sourceDirectory(ctx, set) }))
    .filter(({ set, source }) => {
      if (existsSync(source)) {
        return true;
      }
      if (set === 'v128') {
        ctx.log.warn(
          `libraries: ${source} is missing, the v128 libraries are not installed (run npm run libraries:v128)`
        );
      }
      return false;
    });
}

async function libraryFolders(source: string): Promise<string[]> {
  const entries = await readdir(source, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

/**
 * Describes what libraries_copy would install (selected set, folder names). It is the same when
 * nothing changed, so the app knows when the user's library folder is out of date.
 */
export async function librariesStamp(ctx: Context): Promise<string> {
  const hash = crypto.createHash('sha1');
  hash.update(selectedSet());
  // eslint-disable-next-line no-restricted-syntax
  for (const { set, source } of setsToInstall(ctx)) {
    hash.update(set);
    // eslint-disable-next-line no-await-in-loop
    hash.update((await libraryFolders(source)).join(','));
  }
  return hash.digest('hex');
}

/** Copies the bundled libraries into the user's library folder. */
export default async function libraries_copy(ctx: Context): Promise<void> {
  ctx.log.debug(`ops:libraries_copy`);

  try {
    // eslint-disable-next-line no-restricted-syntax
    for (const { set, source } of setsToInstall(ctx)) {
      ctx.log.debug(`Copying ${set} from: ${source} to: ${ctx.paths.libraries}`);
      // eslint-disable-next-line no-await-in-loop
      const folders = await libraryFolders(source);
      // eslint-disable-next-line no-restricted-syntax
      for (const folder of folders) {
        const target = path.join(ctx.paths.libraries, folder);
        // A folder of the same name can have another patch level. Copying over it would leave
        // files of both versions, so the target folder is removed first.
        // eslint-disable-next-line no-await-in-loop
        await remove(target);
        // eslint-disable-next-line no-await-in-loop
        await copy(path.join(source, folder), target);
      }
    }
    await writeJson(
      stampPath(ctx),
      { set: selectedSet(), stamp: await librariesStamp(ctx) },
      { spaces: 2 }
    );
    ctx.log.debug(`Libraries copied successfully.`);
  } catch (error) {
    ctx.log.error(`Error copying libraries: ${error}`);
  }
}

/**
 * Installs the bundled libraries when the folder of the user is not in the state the app expects:
 * first start of this version, another library set selected, or other libraries bundled. It does
 * nothing when the user has no libraries at all (the setup asks for them).
 */
export async function libraries_sync(ctx: Context): Promise<void> {
  let recorded: { stamp?: string } = {};
  try {
    recorded = await readJson(stampPath(ctx));
  } catch {
    // no stamp yet
  }
  if (
    !recorded.stamp &&
    !(existsSync(ctx.paths.libraries) && (await readdir(ctx.paths.libraries)).length)
  ) {
    // Nothing was ever installed: the user chose in the setup not to install the libraries.
    return;
  }
  if (recorded.stamp !== (await librariesStamp(ctx))) {
    ctx.log.info('libraries: the installed library set is out of date');
    await libraries_copy(ctx);
  }
}
