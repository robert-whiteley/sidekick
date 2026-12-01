import {
  type Blurrable,
  blurWhenKeyboardHides,
  focusWhenSheetGone,
  SHEET_GONE_MS,
} from '@/features/ask/keyboard-focus';

function fakeKeyboard() {
  const fns = new Set<() => void>();
  return {
    addListener: (_event: 'keyboardDidHide', fn: () => void) => {
      fns.add(fn);
      return { remove: () => fns.delete(fn) };
    },
    hide: () => fns.forEach((fn) => fn()),
    count: () => fns.size,
  };
}

function field(focused: boolean) {
  const f = {
    focused,
    blurs: 0,
    isFocused: () => f.focused,
    blur: () => {
      f.blurs += 1;
      f.focused = false;
    },
  };
  return f;
}

describe('the composer lets go of focus when the keyboard closes (no idle caret blink)', () => {
  it('blurs a focused field when the keyboard hides', () => {
    const kb = fakeKeyboard();
    const f = field(true);
    blurWhenKeyboardHides(kb, () => f);
    kb.hide();
    expect(f.blurs).toBe(1);
    expect(f.focused).toBe(false);
  });

  it('leaves an unfocused field alone, and copes with no field yet', () => {
    const kb = fakeKeyboard();
    const f = field(false);
    blurWhenKeyboardHides(kb, () => f);
    kb.hide();
    expect(f.blurs).toBe(0);
    const none = fakeKeyboard();
    blurWhenKeyboardHides(none, () => null);
    expect(() => none.hide()).not.toThrow();
    const partial = fakeKeyboard();
    blurWhenKeyboardHides(partial, () => ({}) as Blurrable);
    expect(() => partial.hide()).not.toThrow();
  });

  it('a refocused field (tapped again) is blurred again next time', () => {
    const kb = fakeKeyboard();
    const f = field(true);
    blurWhenKeyboardHides(kb, () => f);
    kb.hide();
    f.focused = true;
    kb.hide();
    expect(f.blurs).toBe(2);
  });

  it('unsubscribes', () => {
    const kb = fakeKeyboard();
    const f = field(true);
    const off = blurWhenKeyboardHides(kb, () => f);
    expect(kb.count()).toBe(1);
    off();
    expect(kb.count()).toBe(0);
    kb.hide();
    expect(f.blurs).toBe(0);
  });
});

describe('"Ask about this": the keyboard opens once the sheet has gone (phone, vc16)', () => {
  const timer = () => {
    const t = { fn: null as null | (() => void), ms: 0, cancelled: false };
    return {
      t,
      wait: (fn: () => void, ms: number) => Object.assign(t, { fn, ms }),
      cancel: () => void (t.cancelled = true),
    };
  };
  const focusable = (focused: boolean) => {
    const f = Object.assign(field(focused), {
      focuses: 0,
      focus: () => void ((f.focuses += 1), (f.focused = true)),
    });
    return f;
  };

  it('focuses after the sheet’s closing time, not while it is still there', () => {
    const { t, wait, cancel } = timer();
    const f = focusable(false);
    focusWhenSheetGone(
      () => f,
      () => false,
      wait,
      cancel,
    );
    expect(f.focuses).toBe(0);
    expect(t.ms).toBe(SHEET_GONE_MS);
    t.fn!();
    expect(f.focuses).toBe(1);
  });

  it('a field focused without its keyboard is let go and focused again; one being typed in is left', () => {
    const a = timer();
    const lost = focusable(true);
    focusWhenSheetGone(
      () => lost,
      () => false,
      a.wait,
      a.cancel,
    );
    a.t.fn!();
    expect([lost.blurs, lost.focuses]).toEqual([1, 1]);
    const b = timer();
    const typing = focusable(true);
    focusWhenSheetGone(
      () => typing,
      () => true,
      b.wait,
      b.cancel,
    );
    b.t.fn!();
    expect([typing.blurs, typing.focuses]).toEqual([0, 0]);
  });

  it('cancels, and copes with no field', () => {
    const { t, wait, cancel } = timer();
    focusWhenSheetGone(
      () => null,
      () => false,
      wait,
      cancel,
    )();
    expect(t.cancelled).toBe(true);
    expect(() => t.fn!()).not.toThrow();
  });
});
