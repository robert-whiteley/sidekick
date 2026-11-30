import { MODEL_FILES, OPTIONAL_SPEECH_FILES, SPEECH_FILES } from '@/engine/models';
import fs from 'fs';
import path from 'path';

import { BARGE_IN_VOICE, ownerBargesIn, ownerCentroid, SAME_VOICE } from '../src/memory/voices';

test('the owner centroid is the owner speaker, or null while unknown', () => {
  const people = [
    { id: 1, centroid: [1, 0], count: 3, isOwner: false },
    { id: 2, centroid: [0, 1], count: 9, isOwner: true },
  ];
  expect(ownerCentroid(people)).toEqual([0, 1]);
  expect(ownerCentroid(people.slice(0, 1))).toBeNull();
  expect(ownerCentroid([])).toBeNull();
});

const TURNS_KT = fs.readFileSync(
  path.join(
    __dirname,
    '../modules/sidekick-native/android/src/main/java/dev/sidekick/engine/Turns.kt',
  ),
  'utf8',
);
const ktConst = (name: string) =>
  Number(new RegExp(`const val ${name} = ([0-9.]+)f`).exec(TURNS_KT)?.[1]);

test('the memory and the native code share the same-voice threshold', () => {
  expect(SAME_VOICE).toBe(0.55);
  expect(ktConst('SAME_VOICE')).toBe(SAME_VOICE);
});

test('talking over Sidekick: the lower barge-in threshold, the same in the native check', () => {
  expect(ktConst('BARGE_IN_VOICE')).toBe(BARGE_IN_VOICE);
  expect(BARGE_IN_VOICE).toBeLessThan(SAME_VOICE);
  // Phone, vc13: the owner over Sidekick 0.40–0.51 (under SAME_VOICE), another voice 0.10.
  for (const owner of [0.4, 0.45, 0.51]) {
    expect(owner).toBeLessThan(SAME_VOICE);
    expect(ownerBargesIn(owner)).toBe(true);
  }
  expect(ownerBargesIn(0.1)).toBe(false);
  expect(ownerBargesIn(0.29)).toBe(false);
  expect(ownerBargesIn(null)).toBe(false);
  // A margin either side: well under the owner's lowest, well over the other voice.
  expect(0.4 - BARGE_IN_VOICE).toBeCloseTo(0.1);
  expect(BARGE_IN_VOICE - 0.1).toBeCloseTo(0.2);
});

test('Smart Turn is an optional download whose name matches the native code', () => {
  expect(OPTIONAL_SPEECH_FILES).toContain(MODEL_FILES.smartTurn);
  expect(SPEECH_FILES).not.toContain(MODEL_FILES.smartTurn); // listening works without it
  expect(MODEL_FILES.smartTurn.name).toBe('smart-turn-v3.2-gpu.onnx'); // SmartTurn.FILE
  expect(MODEL_FILES.smartTurn.url).toMatch(/\/resolve\/[0-9a-f]{40}\//); // pinned to a commit
});
