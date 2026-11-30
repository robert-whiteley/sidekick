import { type Blurrable, blurWhenKeyboardHides } from '@/features/ask/keyboard-focus';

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
