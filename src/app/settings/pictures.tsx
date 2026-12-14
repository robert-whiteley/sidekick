import { useEffect, useState } from 'react';

import { PICTURE_TERMS_MD } from '@/content/legal';
import { MarkdownView } from '@/features/about/MarkdownView';
import { Page } from '@/features/settings/Page';
import { st } from '@/features/settings/registry-text';
import { askToDelete } from '@/engine/delete-plans';
import { PICTURE_FILES } from '@/engine/models';
import {
  deletePictureModel,
  downloadPictureModel,
  onPictureDownload,
  pictureAvailability,
  pictureDownload,
  pictureFilesReady,
  type PictureDownload,
} from '@/engine/picture';
import { AppText, Button, ProgressBar, Section, useOnScreen } from '@/ui';
import { t } from '@/i18n';

const SIZE_GB = ((PICTURE_FILES.model.bytes + PICTURE_FILES.decoder.bytes) / 1e9).toFixed(1);

/**
 * Settings → Assistant → Make pictures: the optional picture model. Its licence terms are shown
 * in full and agreed to by downloading (the model's licence requires users to accept them).
 */
export default function PicturesScreen() {
  const offer = pictureAvailability();
  const [ready, setReady] = useState(pictureFilesReady);
  const [d, setD] = useState<PictureDownload>(pictureDownload);
  useEffect(
    () =>
      onPictureDownload((x) => {
        setD(x);
        if (!x.busy) setReady(pictureFilesReady());
      }),
    [],
  );
  useOnScreen(
    'status:pictures',
    d.busy ? `Download progress: ${d.text}` : d.error && `Error: ${d.error}`,
  );

  return (
    <Page title="Make pictures">
      <AppText>
        {t('Ask Sidekick to draw something and it makes the picture on this phone.')}
      </AppText>
      {offer.note ? <AppText tone="muted">{offer.note}</AppText> : null}
      {!offer.offer ? null : ready ? (
        <Section title="Downloaded">
          <AppText variant="bodySmall" tone="muted">
            {t('The picture model is on this phone ({size} GB).', { size: SIZE_GB })}
          </AppText>
          <Button
            title={st('delete_picture_model').label}
            variant="outlined"
            danger
            onPress={() =>
              void askToDelete({ kind: 'pictureModel' }, () =>
                deletePictureModel().then(() => setReady(pictureFilesReady())),
              )
            }
          />
        </Section>
      ) : (
        <Section title="Download">
          {d.busy ? (
            <>
              <ProgressBar fraction={d.fraction} label="Downloading the picture model" />
              <AppText variant="bodySmall" tone="muted">
                {d.text}
              </AppText>
            </>
          ) : (
            <Button
              title={t('Agree and download ({size} GB)', { size: SIZE_GB })}
              variant="filled"
              onPress={() => void downloadPictureModel()}
            />
          )}
          {d.error ? <AppText tone="danger">{d.error}</AppText> : null}
          <AppText variant="bodySmall" tone="muted">
            {t('By downloading you agree to the terms below.')}
          </AppText>
        </Section>
      )}
      <Section title="Terms">
        <MarkdownView md={PICTURE_TERMS_MD} skipTitle />
      </Section>
    </Page>
  );
}
