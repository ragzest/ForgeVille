import type { TaskColumn } from '../../domain/index.ts';
import type { CommandResult } from '../../services/ports.ts';
import { useWorkflow } from '../../store/context.ts';
import { boardGame } from './score.ts';

/**
 * Moves a task through the workflow port and scores the play. Dragging a
 * note and the detail's move buttons both come through here, so they score alike.
 */
export function usePlayMove(): (taskId: string, to: TaskColumn) => CommandResult | null {
  const snapshot = useWorkflow((s) => s.snapshot);
  const moveTask = useWorkflow((s) => s.moveTask);
  return (taskId, to) => {
    const task = snapshot.tasks.find((t) => t.id === taskId);
    if (!task || task.column === to) return null;
    const result = moveTask(taskId, to);
    boardGame.getState().play(task.column, to, result.ok ? { ok: true } : { ok: false, reason: result.reason });
    return result;
  };
}
