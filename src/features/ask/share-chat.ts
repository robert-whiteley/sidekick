/**
 * Share an answer or a stretch of the chat as a file: code writes the PDF (or Word file) from
 * the text as it stands (files/make-file.ts makeFile, the save_as tool's writer) into the app's
 * cache and hands it to the phone's share sheet. Nothing leaves the phone unless the user picks
 * an app there. The same on Android and iPhone.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { safeFileName, SAVE_KINDS } from '@/engine/device-tools-logic';
import { t } from '@/i18n';
import { errorLabel } from '@/engine/log';
import { makeFile } from '@/files/make-file';
import { showDialog } from '@/ui/Dialog';

async function shareFile(text: string, name: string, format: 'pdf' | 'word'): Promise<boolean> {
  const kind = SAVE_KINDS[format];
  try {
    const { bytes } = makeFile(text, format);
    const dir = new Directory(Paths.cache, 'made');
    if (!dir.exists) dir.create({ intermediates: true });
    const file = new File(dir, safeFileName(name, text, kind.ext));
    if (file.exists) file.delete();
    file.create();
    await file.write(bytes);
    if (!(await Sharing.isAvailableAsync())) return false;
    await Sharing.shareAsync(file.uri, {
      mimeType: kind.mime,
      dialogTitle: t('Share {name}', { name: file.name }),
    });
    return true;
  } catch (e) {
    console.log(`[share] file: ${errorLabel(e)}`);
    return false;
  }
}

/**
 * Shares [text] as a PDF named [name]. A PDF made here holds Western European letters only:
 * with other letters in the text the user chooses a Word file (every script) or the PDF anyway.
 */
export async function shareAsPdf(text: string, name: string): Promise<void> {
  const failed = () => showDialog(t('Share'), t('I couldn’t make the file.'));
  const go = async (format: 'pdf' | 'word') => {
    if (!(await shareFile(text, name, format))) failed();
  };
  let note = '';
  try {
    note = makeFile(text, 'pdf').note;
  } catch {
    return failed();
  }
  if (!note) return go('pdf');
  showDialog(
    t('Share as PDF'),
    t(
      'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.',
    ),
    [
      { text: t('Share as a Word file'), onPress: () => void go('word') },
      { text: t('Share the PDF anyway'), onPress: () => void go('pdf') },
      { text: t('Cancel'), style: 'cancel' },
    ],
  );
}
