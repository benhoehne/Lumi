import _path from 'path';
import fsExtra from 'fs-extra';
import promisePipe from 'promisepipe';
import archiver from 'archiver';
import { withDir } from 'tmp-promise';
import scopackager from 'simple-scorm-packager';
import HtmlExporter from '@lumieducation/h5p-html-exporter';
import {
  IUser,
  H5PEditor,
  ITranslationFunction
} from '@lumieducation/h5p-server';

import { Context } from '../boot';
import scormTemplate from './templates/scorm';
import simpleTemplate from './templates/simple';
import reporterTemplate from './templates/reporter';

// const t = i18next.getFixedT(null, 'lumi');

/**
 * Turns a text into a valid xs:ID (letters, digits, _ . -, not starting with
 * a digit), as the SCORM 1.2 schema requires for identifiers.
 */
const toXmlId = (text: string): string => {
  const id = text.replace(/[^A-Za-z0-9_.-]/g, '_');
  return /^[A-Za-z_]/.test(id) ? id : `_${id}`;
};

/**
 * simple-scorm-packager 0.2.7 writes a manifest that breaks the schema it
 * ships: <metadata> after <adlcp:masteryscore> in the item and <metadata>
 * directly under <resources>. This moves the item metadata in front of the
 * adlcp elements, drops the one under <resources> (the manifest keeps its own)
 * and makes the organization identifier a valid xs:ID.
 */
export function fixScormManifest(xml: string): string {
  const metadata = /\s*<metadata>[\s\S]*?<\/metadata>/;
  return xml
    .replace(
      /(<item [^>]*>\s*<title>[\s\S]*?<\/title>)((?:\s*<adlcp:[^>]*>[^<]*<\/adlcp:[^>]*>)+)(\s*<metadata>[\s\S]*?<\/metadata>)/,
      '$1$3$2'
    )
    .replace(new RegExp(`(<resources>)${metadata.source}`), '$1')
    .replace(
      /(<organizations default=|<organization identifier=)"([^"]*)"/g,
      (_match, prefix, id) => `${prefix}"${toXmlId(id)}"`
    );
}

/**
 * Zips the folder (its content at the root of the archive).
 */
function zipFolder(folder: string, zipPath: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const output = fsExtra.createWriteStream(zipPath);
    const archive = archiver('zip');
    output.on('close', () => resolve());
    archive.on('error', reject);
    archive.pipe(output);
    archive.directory(folder, false);
    archive.finalize();
  });
}

/**
 * Creates a SCORM package.
 */
export async function exportScorm(
  context: Context,
  htmlExporter: HtmlExporter,
  h5pEditor: H5PEditor,
  path: string,
  contentId: string,
  user: IUser,
  options: { language: string; masteryScore: number; showRights: boolean }
): Promise<void> {
  await withDir(
    async ({ path: tmpDir }) => {
      await fsExtra.copyFile(
        `${_path.join(context.paths.app, 'assets/scorm-client/h5p-adaptor.js')}`,
        _path.join(tmpDir, 'h5p-adaptor.js')
      );
      await fsExtra.copyFile(
        `${_path.join(context.paths.app, 'assets/scorm-client/SCORM_API_wrapper.js')}`,
        _path.join(tmpDir, 'SCORM_API_wrapper.js')
      );

      const { html, contentFiles } =
        await htmlExporter.createBundleWithExternalContentResources(
          contentId,
          user,
          undefined,
          {
            language: options.language,
            showFrame: options.showRights,
            showLicenseButton: options.showRights
          }
        );
      await fsExtra.writeFile(_path.join(tmpDir, 'index.html'), html);
      // eslint-disable-next-line no-restricted-syntax
      for (const filename of contentFiles) {
        const fn = _path.join(tmpDir, filename);
        // eslint-disable-next-line no-await-in-loop
        await fsExtra.mkdirp(_path.dirname(fn));
        const outputStream = fsExtra.createWriteStream(fn, {
          autoClose: true
        });
        // eslint-disable-next-line no-await-in-loop
        await promisePipe(
          // eslint-disable-next-line no-await-in-loop
          await h5pEditor.contentStorage.getFileStream(
            contentId,
            filename,
            user
          ),
          outputStream
        );
        outputStream.close();
      }

      const contentMetadata = await h5pEditor.contentManager.getContentMetadata(
        contentId,
        user
      );

      await new Promise<void>((resolve) => {
        const opt = {
          version: '1.2',
          organization:
            contentMetadata.authors && contentMetadata.authors[0]
              ? contentMetadata.authors[0].name
              : 'editor.exportDialog.defaults.authorName',
          title: contentMetadata.title || 'editor.exportDialog.defaults.title',
          language: contentMetadata.defaultLanguage || 'en',
          identifier: toXmlId(`lumi_${contentId}`),
          masteryScore: options.masteryScore,
          startingPage: 'index.html',
          source: tmpDir,
          package: {
            version: '1.0.0',
            zip: false,
            date: new Date().toISOString().slice(0, 10)
          }
        };
        scopackager(opt, () => resolve());
      });
      const manifestPath = _path.join(tmpDir, 'imsmanifest.xml');
      await fsExtra.writeFile(
        manifestPath,
        fixScormManifest(await fsExtra.readFile(manifestPath, 'utf8'))
      );
      await zipFolder(tmpDir, path);
    },
    {
      keep: false,
      unsafeCleanup: true
    }
  );
}

/**
 * Exports the content to a HTML file and stores media resources in extra files.
 */
async function exportHtmlExternal(
  htmlExporter: HtmlExporter,
  h5pEditor: H5PEditor,
  path: string,
  contentId: string,
  user: IUser,
  options: { language: string; showEmbed: boolean; showRights: boolean }
): Promise<void> {
  const dir = _path.dirname(path);
  const basename = _path.basename(path, '.html');

  const { html, contentFiles } =
    await htmlExporter.createBundleWithExternalContentResources(
      contentId,
      user,
      basename,
      {
        language: options.language,
        showEmbedButton: options.showEmbed,
        showLicenseButton: options.showRights,
        showFrame: options.showEmbed || options.showRights
      }
    );
  await fsExtra.writeFile(path, html);
  // eslint-disable-next-line no-restricted-syntax
  for (const filename of contentFiles) {
    const fn = _path.join(dir, basename, filename);
    // eslint-disable-next-line no-await-in-loop
    await fsExtra.mkdirp(_path.dirname(fn));
    const outputStream = fsExtra.createWriteStream(fn, {
      autoClose: true
    });
    // eslint-disable-next-line no-await-in-loop
    await promisePipe(
      // eslint-disable-next-line no-await-in-loop
      await h5pEditor.contentStorage.getFileStream(contentId, filename, user),
      outputStream
    );
    outputStream.close();
  }
}

/**
 * Exports the content with the contentId to the requested export format.
 * @param filePath
 * @param h5pEditor
 * @param translationFunction
 * @param contentId
 * @param user
 * @param language
 * @param options
 */
export default async function exportH5P(
  context: Context,
  filePath: string,
  h5pEditor: H5PEditor,
  translationFunction: ITranslationFunction,
  contentId: string,
  user: IUser,
  language: string,
  options: {
    cssPath?: string;
    format: 'bundle' | 'external' | 'scorm';
    includeReporter: boolean;
    marginX: number;
    marginY: number;
    masteryScore: number;
    maxWidth: number;
    restrictWidthAndCenter: boolean;
    showEmbed: boolean;
    showRights: boolean;
  }
): Promise<void> {
  let customCss: string;
  try {
    customCss = options.cssPath
      ? await fsExtra.readFile(options.cssPath, 'utf-8')
      : undefined;
  } catch {
    // Read error from file; don't include CSS and silently ignore for the
    // moment
  }

  const htmlExporter = new HtmlExporter(
    h5pEditor.libraryStorage,
    h5pEditor.contentStorage,
    h5pEditor.config,
    `${_path.join(context.paths.app, 'assets/h5p/core')}`,
    `${_path.join(context.paths.app, 'assets/h5p/editor')}`,
    // eslint-disable-next-line no-nested-ternary
    options.includeReporter && options.format !== 'scorm'
      ? reporterTemplate
      : options.format === 'scorm'
        ? scormTemplate(
            options.marginX,
            options.marginY,
            options.restrictWidthAndCenter ? options.maxWidth : undefined,
            customCss
          )
        : simpleTemplate(
            options.marginX,
            options.marginY,
            options.restrictWidthAndCenter ? options.maxWidth : undefined,
            customCss
          ),
    translationFunction
  );

  if (options.format === 'bundle') {
    const html = await htmlExporter.createSingleBundle(contentId, user, {
      language,
      showEmbedButton: options.showEmbed,
      showFrame: options.showEmbed || options.showRights,
      showLicenseButton: options.showRights
    });
    await fsExtra.writeFile(filePath, html);
  } else if (options.format === 'external') {
    await exportHtmlExternal(
      htmlExporter,
      h5pEditor,
      filePath,
      contentId,
      user,
      {
        language,
        showRights: options.showRights,
        showEmbed: options.showEmbed
      }
    );
  } else if (options.format === 'scorm') {
    await exportScorm(
      context,
      htmlExporter,
      h5pEditor,
      filePath,
      contentId,
      user,
      {
        language,
        showRights: options.showRights,
        masteryScore: options.masteryScore
      }
    );
  }
}
