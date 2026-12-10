import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Task } from '@/engine/tasks-logic';
import { TaskChip } from '@/features/ask/TaskChip';
import { LIGHT } from '@/features/ask/theme';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
let mockList: Task[] = [];
let mockListener: ((l: Task[]) => void) | null = null;
jest.mock('@/engine/tasks', () => ({
  tasks: () => mockList,
  onTasks: (fn: (l: Task[]) => void) => {
    mockListener = fn;
    return () => {};
  },
}));

const task = (over: Partial<Task>): Task =>
  ({
    id: 't1',
    name: '',
    request: 'find me some christmas markets in the area and compare prices',
    state: 'running',
    plan: [{}, {}, {}],
    steps: [],
    createdAt: 1,
    ...over,
  }) as unknown as Task;

const push = (list: Task[]) => act(async () => mockListener?.(list));

test('one chip: "Task" before it has a name, then the name with progress, then done', async () => {
  mockList = [task({})];
  await render(<TaskChip taskId="t1" theme={LIGHT} />);
  // Never the raw request text.
  expect(screen.getByText('Task')).toBeTruthy();
  expect(screen.queryByText(/christmas/i)).toBeNull();
  await push([task({ name: 'Christmas markets' })]);
  expect(screen.getByText('Task: Christmas markets')).toBeTruthy();
  await push([
    task({ name: 'Christmas markets', steps: [{ state: 'done' }] as unknown as Task['steps'] }),
  ]);
  expect(screen.getByText(/Task: Christmas markets\s+1\/3/)).toBeTruthy();
  await push([task({ name: 'Christmas markets', state: 'done' })]);
  expect(screen.getByText('Task: Christmas markets')).toBeTruthy();
  expect(screen.queryByText('See the task')).toBeNull();
});

test('tapping it opens the tasks', async () => {
  mockList = [task({ name: 'Markets' })];
  await render(<TaskChip taskId="t1" theme={LIGHT} />);
  await fireEvent.press(screen.getByLabelText(/Task: Markets/));
  expect(mockPush).toHaveBeenCalledWith('/tasks');
});
