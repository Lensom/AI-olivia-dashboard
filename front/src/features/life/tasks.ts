/** Life → Tasks (back/app/tasks/router.py): the board's document, shared with the roadmaps' calendar and Home, which show the tasks that have a day. */

import { useSavedDoc } from "@/lib/use-saved-doc";

export type TaskStatus = "todo" | "hold" | "in_progress" | "completed";
export type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  created_at: string;
  completed_at: string;
  /** The day it's for (ISO), or "" for a task without one. */
  due: string;
};
export type TaskBoard = { tasks: Task[] };

const EMPTY: TaskBoard = { tasks: [] };

export const useTasks = () =>
  useSavedDoc<TaskBoard>("/tasks", EMPTY, {
    // Tasks saved before days existed have no `due`.
    read: (d) => ({ tasks: d.tasks.map((x) => ({ ...x, due: x.due ?? "" })) }),
    loadError: "Could not load your tasks. Is the backend running?",
  });

/** Moves a task to `status`, placed before `beforeId` (or at the end of that column). */
export function moveTask(tasks: Task[], id: string, status: TaskStatus, beforeId: string | null): Task[] {
  const task = tasks.find((t) => t.id === id);
  if (!task || id === beforeId) return tasks;
  const moved: Task = {
    ...task,
    status,
    completed_at: status === "completed" ? task.completed_at || new Date().toISOString() : "",
  };
  const rest = tasks.filter((t) => t.id !== id);
  const at = beforeId ? rest.findIndex((t) => t.id === beforeId) : -1;
  if (at >= 0) return [...rest.slice(0, at), moved, ...rest.slice(at)];
  // End of the column: after its last task, so the order of other columns is untouched.
  const lastInColumn = rest.map((t) => t.status).lastIndexOf(status);
  return [...rest.slice(0, lastInColumn + 1), moved, ...rest.slice(lastInColumn + 1)];
}

/** A day's tasks; on today (`andEarlier`), the open ones left from days before it too. */
export const tasksOn = (tasks: readonly Task[], day: string, andEarlier = false) =>
  tasks.filter((x) => x.due === day || (andEarlier && x.due && x.due < day && x.status !== "completed"));
