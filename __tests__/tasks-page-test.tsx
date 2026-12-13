import { render, screen } from '@testing-library/react-native';

import type { Task } from '@/engine/tasks-logic';
import { GROUPS, inGroup, TasksScreen } from '@/features/tasks/TasksScreen';

jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: jest.fn() } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
const mk = (id: string, state: string, createdAt: number): Task =>
  ({
    id,
    name: id,
    request: id,
    state,
    plan: [],
    steps: [],
    kept: [],
    createdAt,
    estimateMs: 1000,
    offRecord: false,
    sent: null,
    photo: null,
    guess: [],
  }) as unknown as Task;
const mockList = [mk('b', 'done', 20), mk('a', 'done', 10), mk('r', 'running', 30)];
jest.mock('@/engine/tasks', () => ({
  tasks: () => mockList,
  onTasks: () => () => {},
  markSeen: jest.fn(),
  cancelTask: jest.fn(),
  removeTask: jest.fn(),
}));

test('oldest first, Running pinned as the last group at the bottom', () => {
  expect(inGroup(mockList, 'done').map((x) => x.id)).toEqual(['a', 'b']);
  expect(GROUPS[GROUPS.length - 1]).toBe('running');
});

test('no Remove button and no chat input at the bottom', async () => {
  await render(<TasksScreen />);
  expect(screen.queryByText('Remove')).toBeNull();
  expect(screen.queryByLabelText('Remove')).toBeNull();
  expect(screen.queryByText('Ask Sidekick')).toBeNull();
  expect(screen.queryByTestId('ask-dock')).toBeNull();
});
