import { MaterialSymbols_400Regular } from '@expo-google-fonts/material-symbols/400Regular';
import { loadAsync } from 'expo-font';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

/**
 * App icons: the same Material Symbols on Android and iPhone, drawn here from the font at their
 * own size whatever the phone's font size (expo-symbols drew them as scaled text in a box of the
 * unscaled size, so at a font scale of 1.5 every icon was clipped: owner's phone, 30 Nov; on
 * iPhone it would use SF Symbols, which look different). Add new ones here with their Material name and code point
 * (__tests__/icons-test.ts checks the code points against expo-symbols' list).
 */
export const ICONS = {
  menu: { name: 'menu', code: 0xe5d2 },
  settings: { name: 'settings', code: 0xe8b8 },
  mic: { name: 'mic', code: 0xe029 },
  send: { name: 'arrow_upward', code: 0xe5d8 },
  down: { name: 'arrow_downward', code: 0xe5db },
  camera: { name: 'photo_camera', code: 0xe412 },
  cameraOff: { name: 'no_photography', code: 0xf1a8 },
  stop: { name: 'stop', code: 0xe047 },
  mute: { name: 'volume_off', code: 0xe04f },
  close: { name: 'close', code: 0xe5cd },
  offRecord: { name: 'visibility_off', code: 0xe8f5 },
  listen: { name: 'hearing', code: 0xe023 },
  more: { name: 'more_horiz', code: 0xe5d3 },
  context: { name: 'auto_awesome', code: 0xe65f },
  voiceChat: { name: 'graphic_eq', code: 0xe1b8 },
  shutter: { name: 'circle', code: 0xef4a },
  chevron: { name: 'chevron_right', code: 0xe5cc },
  chevronLeft: { name: 'chevron_left', code: 0xe5cb },
  check: { name: 'check', code: 0xe5ca },
  play: { name: 'play_arrow', code: 0xe037 },
  pause: { name: 'pause', code: 0xe034 },
  back5: { name: 'replay_5', code: 0xe05b },
  forward5: { name: 'forward_5', code: 0xe058 },
  share: { name: 'share', code: 0xe80d },
  attach: { name: 'attach_file', code: 0xe226 },
  save: { name: 'download', code: 0xf090 },
  delete: { name: 'delete', code: 0xe872 },
  edit: { name: 'edit', code: 0xe3c9 },
  info: { name: 'info', code: 0xe88e },
  warning: { name: 'warning', code: 0xe002 },
  copy: { name: 'content_copy', code: 0xe14d },
  retry: { name: 'refresh', code: 0xe5d5 },
  readAloud: { name: 'volume_up', code: 0xe050 },
  // Settings sections.
  chat: { name: 'chat', code: 0xe0b7 },
  link: { name: 'link', code: 0xe157 },
  search: { name: 'search', code: 0xe8b6 },
  lock: { name: 'lock', code: 0xe897 },
  phone: { name: 'smartphone', code: 0xe32c },
  tune: { name: 'tune', code: 0xe429 },
  history: { name: 'history', code: 0xe889 },
  storage: { name: 'folder', code: 0xe2c7 },
  // The camera's own controls.
  flipCamera: { name: 'cameraswitch', code: 0xefeb },
  torch: { name: 'flashlight_on', code: 0xf00b },
  flashOn: { name: 'flash_on', code: 0xe3e7 },
  flashAuto: { name: 'flash_auto', code: 0xe3e5 },
  flashOff: { name: 'flash_off', code: 0xe3e6 },
  timer: { name: 'timer', code: 0xe425 },
  video: { name: 'videocam', code: 0xe04b },
  gallery: { name: 'photo_library', code: 0xe413 },
  grid: { name: 'grid_on', code: 0xe3ec },
  fullscreen: { name: 'fullscreen', code: 0xe5d0 },
  undo: { name: 'undo', code: 0xe166 },
  brightness: { name: 'sunny', code: 0xe81a },
  // Result cards (features/ask/ResultCard.tsx): the sky, the wind and the calendar.
  sky_clear: { name: 'sunny', code: 0xe81a },
  sky_clearNight: { name: 'nightlight', code: 0xf03d },
  sky_partly: { name: 'partly_cloudy_day', code: 0xf172 },
  sky_partlyNight: { name: 'partly_cloudy_night', code: 0xf174 },
  sky_cloud: { name: 'cloud', code: 0xe2bd },
  sky_drizzle: { name: 'rainy_light', code: 0xf61e },
  sky_rain: { name: 'rainy', code: 0xf176 },
  sky_storm: { name: 'thunderstorm', code: 0xebdb },
  sky_snow: { name: 'snowing', code: 0xe80f },
  sky_sleet: { name: 'weather_mix', code: 0xf60b },
  sky_fog: { name: 'foggy', code: 0xe818 },
  convert: { name: 'swap_horiz', code: 0xe8d4 },
  calendar: { name: 'event', code: 0xe878 },
  clock: { name: 'schedule', code: 0xe8b5 },
  expand: { name: 'expand_more', code: 0xe5cf },
  collapse: { name: 'expand_less', code: 0xe5ce },
} as const;

export type IconName = keyof typeof ICONS;

const FONT = 'MaterialSymbols_400Regular';
let fontReady = false;
let fontLoad: Promise<void> | null = null;

function loadFont(): Promise<void> {
  fontLoad ??= loadAsync({ [FONT]: MaterialSymbols_400Regular })
    .then(() => {
      fontReady = true;
    })
    .catch(() => {});
  return fontLoad;
}

function GlyphIcon({ code, size, color }: { code: number; size: number; color: string }) {
  const [ready, setReady] = useState(fontReady);
  useEffect(() => {
    if (ready) return;
    let live = true;
    void loadFont().then(() => live && setReady(fontReady));
    return () => {
      live = false;
    };
  }, [ready]);
  return (
    <View collapsable={false} style={{ width: size, height: size }}>
      {ready ? (
        <Text
          aria-hidden
          allowFontScaling={false}
          style={{ fontFamily: FONT, color, fontSize: size, lineHeight: size }}
        >
          {String.fromCharCode(code)}
        </Text>
      ) : null}
    </View>
  );
}

export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color: string }) {
  return <GlyphIcon code={ICONS[name].code} size={size} color={color} />;
}
