// Spoken follow-ups and barge-in (phone check, 1 Dec): a question the owner said over Sidekick,
// found to be theirs by the native barge-in check, is the owner's ("You"), not "Someone".
import {
  BARGE_IN_VOICE,
  chooseSpeaker,
  cosine,
  ownerVoiceHeard,
  ownerWithoutVoice,
  SAME_VOICE,
  type Speaker,
} from '../src/memory/voices';

/** A unit vector whose cosine with [1, 0] is [sim]. */
const at = (sim: number) => [sim, Math.sqrt(1 - sim * sim)];

const owner: Speaker = { id: 1, centroid: [1, 0], count: 20, isOwner: true };
const sam: Speaker = { id: 2, centroid: at(0.45), count: 20, isOwner: false };

describe('a barged question in the owner’s voice', () => {
  // On the phone the owner scored 0.51 and 0.39 over Sidekick's voice (over BARGE_IN_VOICE).
  const barged = at(0.39);

  it('used to be matched like anyone else’s and show as "Someone"', () => {
    expect(cosine(barged, owner.centroid)).toBeLessThan(SAME_VOICE);
    expect(cosine(barged, owner.centroid)).toBeGreaterThanOrEqual(BARGE_IN_VOICE);
    const c = chooseSpeaker(barged, true, 3000, false, [owner, sam]);
    expect(c.owner).toBe(false);
  });

  it('is the owner’s when the native check heard their voice', () => {
    const c = chooseSpeaker(barged, true, 3000, false, [owner, sam], undefined, undefined, true);
    expect(c).toEqual({ kind: 'join', speaker: owner, owner: true, learn: false });
  });

  it('teaches the owner’s voice only from a clean match', () => {
    expect(ownerVoiceHeard(at(0.51), owner).learn).toBe(false);
    expect(ownerVoiceHeard(at(0.8), owner).learn).toBe(true);
  });

  it('a short clip stays the owner’s and teaches nothing', () => {
    expect(chooseSpeaker(barged, false, 1000, false, [owner], undefined, undefined, true)).toEqual({
      kind: 'none',
      owner: true,
    });
  });

  it('with no owner voice known yet, the line is matched as before', () => {
    const c = chooseSpeaker(barged, false, 3000, false, [sam], undefined, undefined, true);
    expect(c.owner).toBe(false);
  });
});

describe('a short line that claims to be the owner’s (phone, vc17)', () => {
  // A two-word bystander line, let through in the follow-up window, showed as "You".
  it('is not "You" from another voice once the owner’s voice is known', () => {
    const c = chooseSpeaker(at(0.09), true, 1000, false, [owner, sam]);
    expect(c.owner).toBe(false);
  });

  it('is "You" on a positive match, under the full-line floor', () => {
    expect(chooseSpeaker(at(0.3), true, 1000, false, [owner, sam])).toEqual({
      kind: 'none',
      owner: true,
    });
  });

  it('stays the owner’s while no owner voice is known, and from push-to-talk', () => {
    expect(chooseSpeaker(at(0.09), true, 1000, false, [sam]).owner).toBe(true);
    expect(chooseSpeaker(at(0.09), true, 1000, true, [owner, sam]).owner).toBe(true);
  });

  it('with no voiceprint at all, is "You" only while no owner voice is known', () => {
    expect(chooseSpeaker(null, true, 400, false, [owner, sam]).owner).toBe(false);
    expect(chooseSpeaker(null, true, 400, false, [sam]).owner).toBe(true);
    expect(chooseSpeaker(null, true, 400, true, [owner]).owner).toBe(true);
    const heard = chooseSpeaker(null, true, 400, false, [owner], undefined, undefined, true);
    expect(heard.owner).toBe(true);
  });
});

describe('a line with no voiceprint on the journal path (phone, vc18)', () => {
  // A bystander's one-word "Okay." in the follow-up window had no voiceprint and showed as "You".
  it('is not "You" on its claim alone once the owner’s voice is known', () => {
    expect(ownerWithoutVoice(true, false, false, true)).toBe(false);
  });

  it('is the owner’s from push-to-talk, the barge-in check, or while no owner voice is known', () => {
    expect(ownerWithoutVoice(true, true, false, true)).toBe(true);
    expect(ownerWithoutVoice(true, false, true, true)).toBe(true);
    expect(ownerWithoutVoice(true, false, false, false)).toBe(true);
  });

  it('never makes a line that does not claim to be the owner’s theirs', () => {
    expect(ownerWithoutVoice(false, true, true, false)).toBe(false);
  });
});
