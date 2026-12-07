/**
 * A phone_setting call the model left half filled is completed from the user's own words
 * (phone-controls-logic.ts): found on the Pixel 5, 7 Dec 2026.
 */
import { ringerModeInWords, screenBrightnessInWords } from '@/integrations/phone-controls-logic';

test('the ringer mode in the words', () => {
  expect(ringerModeInWords('Put my phone on silent')).toBe('silent');
  expect(ringerModeInWords('mute the ringer')).toBe('silent');
  expect(ringerModeInWords('Put it on vibrate')).toBe('vibrate');
  expect(ringerModeInWords('vibration only please')).toBe('vibrate');
  expect(ringerModeInWords('Turn the ringer back on')).toBe('ring');
  expect(ringerModeInWords('take it off silent')).toBe('ring');
  expect(ringerModeInWords('unmute the phone')).toBe('ring');
  expect(ringerModeInWords('change the ringer')).toBeNull();
});

test('the screen brightness in the words', () => {
  expect(screenBrightnessInWords('Brightness to 30 percent')).toBe(30);
  expect(screenBrightnessInWords('set brightness 75%')).toBe(75);
  expect(screenBrightnessInWords('brightness 250%')).toBe(100);
  expect(screenBrightnessInWords('make the screen dimmer')).toBe('down');
  expect(screenBrightnessInWords('turn the brightness down')).toBe('down');
  expect(screenBrightnessInWords('brightness up')).toBe('up');
  // About the camera's picture, or not about brightness: not the screen's.
  expect(screenBrightnessInWords('make the camera brighter')).toBeNull();
  expect(screenBrightnessInWords('the picture is too dim')).toBeNull();
  expect(screenBrightnessInWords('switch to the selfie camera')).toBeNull();
});
