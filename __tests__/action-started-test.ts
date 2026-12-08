import { isAction, noteToolStarting, onActionStarted } from '../src/engine/action-started';

describe('action-started', () => {
  it('tells the chat when a tool that does something starts, not for a plain read', () => {
    const seen = jest.fn();
    const off = onActionStarted(seen);
    noteToolStarting('calculate', {});
    expect(seen).not.toHaveBeenCalled();
    noteToolStarting('event', {});
    expect(seen).toHaveBeenCalledTimes(1);
    off();
    noteToolStarting('event', {});
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('treats a tool with no declared risk as an action', () => {
    expect(isAction('no_such_tool', {})).toBe(true);
  });
});
