import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { requestDelete } from '@/engine/delete-confirm';
import { AUDIO_KEEP_OPTIONS, RESERVE_OPTIONS, VIDEO_KEEP_OPTIONS } from '@/engine/device-profile';
import { onIphone } from '@/engine/platform-text';
import { updateSettings } from '@/engine/settings';
import {
  FOREVER_DAYS,
  formatBytes,
  type KeepChoices,
  type KeepKind,
  countLabel,
  KIND_LABELS,
  recommendedKeep,
  type StorageKind,
} from '@/engine/storage';
import {
  checkStorage,
  measureCounts,
  keepEstimates,
  keepFit,
  measureUsageNow,
  setStillsKeepDays,
  setThumbsKeepDays,
  smallPicturesKeepDays,
  stillsKeepDays,
  type StorageReport,
} from '@/engine/storage-monitor';
import { daysLabel, hoursLabel } from '@/features/settings/choice-logic';
import { Page } from '@/features/settings/Page';
import { DownloadsSection } from './DownloadsSection';
import { st as row } from '@/features/settings/registry-text';
import { useSettings } from '@/features/settings/useSettings';
import { AppText, Button, chart, ChoiceRow, makeStyles, radius, Section, space } from '@/ui';
import { t } from '@/i18n';

const KINDS: StorageKind[] = ['video', 'stills', 'photos', 'audio', 'text', 'models'];
const COLORS = Object.fromEntries(KINDS.map((k, i) => [k, chart[i]])) as Record<
  StorageKind,
  string
>;
/** iPhone: no live camera or background listening, so no video, stills or conversation audio. */
const IPHONE_KINDS: StorageKind[] = ['photos', 'text', 'models'];
const IPHONE_ROWS = new Set(['storage_reserve']);

function days(d: number) {
  return d >= FOREVER_DAYS ? 'Forever' : daysLabel(d);
}

const STILL_OPTIONS = [30, 90, 365, FOREVER_DAYS];
/** The options of every keep period, by what it is about (what the estimates and the fit use). */
const KEEP_OPTIONS: Record<KeepKind, number[]> = {
  video: VIDEO_KEEP_OPTIONS,
  stills: STILL_OPTIONS,
  thumbs: STILL_OPTIONS,
  audio: AUDIO_KEEP_OPTIONS,
};

/** The keep periods that change in [fix], as the lines of the confirmation. */
function changeLines(from: KeepChoices, fix: KeepChoices): string[] {
  const name: Record<KeepKind, [string, (n: number) => string]> = {
    video: ['Video', hoursLabel],
    stills: ['Camera timeline frames', days],
    thumbs: ['Small pictures', days],
    audio: ['Conversation audio', (n) => (n === 0 ? 'Forever' : daysLabel(n))],
  };
  return (Object.keys(name) as KeepKind[])
    .filter((k) => fix[k] !== from[k])
    .map(
      (k) =>
        `${name[k][0]}: kept for ${name[k][1](fix[k]).toLowerCase()} instead of ${name[k][1](from[k]).toLowerCase()}.`,
    );
}

/** Storage: what uses space, the forecast, and how long things are kept. */
export function StorageScreen() {
  const [report, setReport] = useState<StorageReport>(() => checkStorage());
  const refresh = useCallback(() => setReport(checkStorage()), []);
  // How many of each (clips, frames, photos), counted from the folders.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recount when a clean-up changes the report
  const counts = useMemo(() => measureCounts(), [report.cleaned, report.keep]);
  // The camera recorder's exact sizes (includes files still being written).
  useEffect(() => {
    let live = true;
    void measureUsageNow().then((usage) => live && setReport((r) => ({ ...r, usage })));
    return () => {
      live = false;
    };
  }, [report.cleaned, report.keep]);

  // The same Recommended values and choices as Settings › Camera & audio and › Advanced.
  const { s, rec } = useSettings();
  const stillsRec = recommendedKeep(report.total).stillsKeepDays;
  const thumbsNow = smallPicturesKeepDays() === FOREVER_DAYS ? null : smallPicturesKeepDays();
  const iphone = onIphone();
  const kinds = iphone ? IPHONE_KINDS : KINDS;
  const used = kinds.reduce((n, k) => n + report.usage[k], 0);
  const st = useStyles();
  const estimates = (k: KeepKind) => keepEstimates(k, KEEP_OPTIONS[k]);

  const allRows: {
    /** The setting's id in the settings registry: its name and one line come from there. */
    id: string;
    current: number | null;
    recommended: number;
    fmt: (n: number) => string;
    options: number[];
    set: (v: number | null) => void;
    /** What the period is about: its options get "≈ 28 GB · fits" under them. */
    kind?: KeepKind;
  }[] = [
    {
      id: 'keep_video',
      current: s.videoKeepHours ?? null,
      recommended: rec.videoKeepHours,
      fmt: hoursLabel,
      options: VIDEO_KEEP_OPTIONS,
      set: (v) => updateSettings({ videoKeepHours: v }),
      kind: 'video',
    },
    {
      id: 'keep_stills',
      current: stillsKeepDays(),
      recommended: stillsRec,
      fmt: days,
      options: STILL_OPTIONS,
      set: setStillsKeepDays,
      kind: 'stills',
    },
    {
      id: 'keep_thumbs',
      current: thumbsNow,
      recommended: FOREVER_DAYS,
      fmt: days,
      options: STILL_OPTIONS,
      set: setThumbsKeepDays,
      kind: 'thumbs',
    },
    {
      id: 'keep_audio',
      current: s.audioKeepDays ?? null,
      recommended: rec.audioKeepDays,
      fmt: days,
      options: AUDIO_KEEP_OPTIONS,
      set: (v) => updateSettings({ audioKeepDays: v }),
      kind: 'audio',
    },
    {
      id: 'storage_reserve',
      current: s.storageReserveGB ?? null,
      recommended: rec.storageReserveGB,
      fmt: (g) => `${g} GB`,
      options: RESERVE_OPTIONS,
      set: (v) => updateSettings({ storageReserveGB: v }),
    },
  ];
  const rows = iphone ? allRows.filter((r) => IPHONE_ROWS.has(r.id)) : allRows;
  // What the choices use, and whether they fit: from this phone's own use once it is known.
  const fit = iphone ? null : keepFit(KEEP_OPTIONS);
  const applyFix = (fix: KeepChoices, from: KeepChoices) =>
    requestDelete({
      title: 'Keep less?',
      lines: changeLines(from, fix),
      exportFirst: true,
      run: () => {
        updateSettings({ videoKeepHours: fix.video, audioKeepDays: fix.audio });
        setStillsKeepDays(fix.stills);
        setThumbsKeepDays(fix.thumbs);
        refresh();
      },
    });

  return (
    <Page title="Storage">
      <AppText variant="titleSmall">
        {t('Sidekick uses {used} · {free} free on the phone', {
          used: formatBytes(used),
          free: formatBytes(report.free),
        })}
      </AppText>
      <View style={st.bar} accessibilityLabel={t('Storage used by kind')}>
        {kinds.map((k) => (
          <View
            key={k}
            style={{
              width: `${report.total > 0 ? (report.usage[k] / report.total) * 100 : 0}%`,
              backgroundColor: COLORS[k],
            }}
          />
        ))}
      </View>
      {kinds.map((k) => (
        <View key={k} style={styles.kind}>
          <View style={[styles.dot, { backgroundColor: COLORS[k] }]} />
          <AppText style={styles.flex}>
            {KIND_LABELS[k]}
            {countLabel(k, counts[k]) ? ` · ${countLabel(k, counts[k])}` : ''}
          </AppText>
          <AppText tone="muted">{formatBytes(report.usage[k])}</AppText>
        </View>
      ))}

      <DownloadsSection onChanged={refresh} />

      <Section title="Forecast">
        <AppText>{report.forecast.text}</AppText>
        {report.cleaned > 0 ? (
          <AppText variant="bodySmall" tone="muted">
            {t('Just freed {size} of old media.', { size: formatBytes(report.cleaned) })}
          </AppText>
        ) : null}
      </Section>

      <Section title="Keep periods">
        {fit ? (
          <>
            <AppText variant="bodySmall" tone="muted">
              {`${t(
                'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.',
                {
                  total: formatBytes(fit.total),
                  room: formatBytes(fit.room),
                },
              )}${fit.fix ? ` ${t('They do not fit.')}` : ''}`}
            </AppText>
            {fit.fix ? (
              <Button
                title="Keep less so it fits"
                onPress={() => applyFix(fit.fix!, fit.choices)}
              />
            ) : null}
          </>
        ) : null}
        {rows.map((r) => (
          <ChoiceRow<number>
            key={r.id}
            {...row(r.id)}
            options={r.options.map((o) => ({
              value: o,
              label: r.fmt(o),
              supporting: r.kind ? estimates(r.kind)[o] : undefined,
            }))}
            value={r.current}
            recommended={r.recommended}
            format={r.fmt}
            onChange={(v) => {
              r.set(v);
              refresh();
            }}
          />
        ))}
      </Section>
    </Page>
  );
}

const useStyles = makeStyles((c) => ({
  bar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: c.surfaceHigh,
    marginVertical: space.sm,
  },
}));

const styles = StyleSheet.create({
  kind: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dot: { width: 12, height: 12, borderRadius: 6 },
  flex: { flex: 1 },
});
