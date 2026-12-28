// Phone, build d00fc85 (3 of 3): with Speak answers off, a spoken "Yes." to a card was lost. Smart
// Turn said p=0.99 but the main VAD never opened a segment on the call input, and the verdict
// required it. Kotlin tests do not run in CI, so this guards the wiring in MicLoop.kt / Turns.kt.
import * as fs from 'fs';
import * as path from 'path';

const DIR = path.join(
  __dirname,
  '../modules/sidekick-native/android/src/main/java/dev/sidekick/engine',
);
const mic = fs.readFileSync(path.join(DIR, 'MicLoop.kt'), 'utf8');
const turns = fs.readFileSync(path.join(DIR, 'Turns.kt'), 'utf8');

describe('a short reply in the reply window with the main VAD silent', () => {
  test('the verdict no longer needs the main VAD to hold a segment', () => {
    expect(mic).not.toMatch(/endNow = p >= SmartTurn\.COMPLETE[^\n]*isSpeechDetected/);
    expect(mic).toContain('TurnCut.decide(p >= SmartTurn.COMPLETE, paused, speech)');
  });

  test('the verdict logs the VAD state, the pause, the end and the turn length', () => {
    expect(mic).toMatch(
      /turn verdict: vad speech=\$speech paused=\$paused end=.* turn=\$\{turnEnd\.turnMs\(\)\} ms/,
    );
  });

  test('with no segment the line is cut from the mic audio, once, through the same segment path', () => {
    expect(mic).toContain('if (cutMs > 0 && segs.isEmpty())');
    expect(mic).toContain('heard.last(cutMs * (SAMPLE_RATE / 1000))');
    expect(mic).toContain('if (cutMs == 0) vad.flush()');
    // the VAD is started afresh after either route, so the pause is never a second segment
    expect(mic).toMatch(/if \(endNow\) \{[^}]*vad\.reset\(\)/);
    expect(
      mic.match(
        /handleSegment\(ctx, engine, line\.audio, line\.atMs, wakeTag, line\.ownerHeard, line\.lead\)/g,
      ),
    ).toHaveLength(1);
  });

  test('the decision is one pure rule for Speak answers on and off', () => {
    expect(turns).toMatch(/!complete \|\| !stillPaused -> How\.WAIT/);
    expect(turns).toMatch(/vadSpeech -> How\.FLUSH/);
    expect(turns).toMatch(/else -> How\.CUT/);
  });
});
