import { useEffect, useState } from 'react';

import { isActive, type Task } from '@/engine/tasks-logic';
import { onTasks, tasks as listTasks } from '@/engine/tasks';

/** The tasks, kept up to date; with a clock that ticks each second while one runs (its seconds). */
export function useTasks(tick = true): { list: Task[]; now: number } {
  const [list, setList] = useState<Task[]>(() => listTasks());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => onTasks((l) => setList([...l])), []);
  const running = list.some((x) => isActive(x.state));
  useEffect(() => {
    if (!tick || !running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [tick, running]);
  return { list, now };
}
