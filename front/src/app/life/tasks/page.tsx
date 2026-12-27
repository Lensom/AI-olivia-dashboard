"use client";

import { CalendarIcon, PencilIcon } from "@/components/layout/icons";
import { useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { BottomSheet, CheckIcon, SheetItem } from "@/components/layout/bottom-sheet";
import { CollapseScope } from "@/features/investing/dashboard/widgets";
import { investingPrimarySaveActive, investingToolbarBtnSm } from "@/features/investing/ui/investing-classes";
import { useT } from "@/lib/i18n";
import { moveTask, useTasks, type Task, type TaskStatus } from "@/features/life/tasks";
import { TasksSkeleton } from "@/components/skeletons/life";

const COLUMNS: { status: TaskStatus; label: string; dot: string; tint: string }[] = [
  { status: "todo", label: "To do", dot: "bg-stone-400", tint: "bg-background" },
  { status: "hold", label: "Hold", dot: "bg-amber-500", tint: "bg-warning-soft" },
  { status: "in_progress", label: "In progress", dot: "bg-sky-500", tint: "bg-accent-soft" },
  { status: "completed", label: "Completed", dot: "bg-emerald-500", tint: "bg-positive-soft" },
];
const columnOf = (s: TaskStatus) => COLUMNS.find((c) => c.status === s) ?? COLUMNS[0]!;

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "") : `${Date.now()}`);

function TaskCard({
  task,
  dragging,
  dropBefore,
  onDragStart,
  onDragEnd,
  onDragOverCard,
  onDropOnCard,
  onRename,
  onDelete,
  onMove,
  onDue,
}: {
  task: Task;
  dragging: boolean;
  dropBefore: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOverCard: () => void;
  onDropOnCard: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  onMove: (status: TaskStatus) => void;
  onDue: (day: string) => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const [menu, setMenu] = useState(false);
  const done = task.status === "completed";
  // The date field shows once there is a day, or when you ask for one.
  const [dating, setDating] = useState(false);

  const finish = () => {
    setEditing(false);
    const t = draft.trim();
    if (t && t !== task.title) onRename(t);
    else setDraft(task.title);
  };

  return (
    <li
      draggable={!editing}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", task.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDragOverCard();
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDropOnCard();
      }}
      className="group relative"
    >
      {dropBefore ? <span aria-hidden className="absolute -top-1.5 left-1 right-1 h-0.5 rounded bg-accent" /> : null}
      <div
        className={`flex items-start gap-2.5 rounded-xl border border-black/5 bg-white px-3 py-2.5 shadow-hairline transition ${
          dragging ? "opacity-40" : "hover:shadow-lift"
        } ${editing ? "" : "sm:cursor-grab sm:active:cursor-grabbing"}`}
      >
        {/* One tap to complete (or reopen) — no dragging needed. */}
        <button
          type="button"
          onClick={() => onMove(done ? "todo" : "completed")}
          aria-label={done ? t("Reopen “{title}”", { title: task.title }) : t("Complete “{title}”", { title: task.title })}
          aria-pressed={done}
          className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition ${
            done ? "border-emerald-500 bg-emerald-500 text-on-strong" : "border-black/25 text-transparent hover:border-emerald-500 hover:text-emerald-500"
          }`}
        >
          <CheckIcon className="h-3 w-3" />
        </button>
        {editing ? (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={finish}
            onKeyDown={(e) => {
              if (e.key === "Enter") finish();
              if (e.key === "Escape") {
                setDraft(task.title);
                setEditing(false);
              }
            }}
            autoFocus
            maxLength={500}
            className="min-w-0 flex-1 rounded-md border border-black/10 px-1.5 py-0.5 text-sm outline-none focus:border-black/25"
          />
        ) : (
          <span
            onDoubleClick={() => setEditing(true)}
            title={t("Double-click to rename")}
            className={`min-w-0 flex-1 break-words text-sm ${done ? "text-subtle line-through decoration-black/20" : "text-ink"}`}
          >
            {task.title}
            {task.due || dating ? (
              <input
                type="date"
                value={task.due}
                autoFocus={dating}
                onChange={(e) => onDue(e.target.value)}
                onBlur={() => setDating(false)}
                onDoubleClick={(e) => e.stopPropagation()}
                aria-label={t("Day for “{title}”", { title: task.title })}
                className="mt-1 block rounded border border-black/10 bg-white px-1.5 py-0.5 text-[16px] text-ink-2 sm:text-xs"
              />
            ) : null}
          </span>
        )}
        {!editing ? (
          <>
            {/* Wider screens: rename and delete on hover (moving is the circle or a drag), laid over the card so they take no room from the title. */}
            <span className="absolute right-1.5 top-1.5 hidden items-center gap-0.5 rounded-lg bg-white p-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 sm:flex">
              <button type="button" onClick={() => setDating(true)} aria-label={t("Day for “{title}”", { title: task.title })} className="rounded px-1 text-xs text-subtle hover:bg-sunken hover:text-ink">
                <CalendarIcon className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setEditing(true)} aria-label={t("Rename “{title}”", { title: task.title })} className="rounded px-1 text-xs text-subtle hover:bg-sunken hover:text-ink">
                <PencilIcon className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={onDelete} aria-label={t("Delete “{title}”", { title: task.title })} className="rounded px-1 text-xs text-subtle hover:bg-rose-50 hover:text-rose-700">
                ✕
              </button>
            </span>
            {/* Phones: everything else lives in a bottom sheet. */}
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-label={t("Actions for “{title}”", { title: task.title })}
              aria-haspopup="dialog"
              className="-my-1 -mr-1.5 shrink-0 rounded-lg px-2 py-1 text-base leading-none text-subtle active:bg-black/5 sm:hidden"
            >
              ⋯
            </button>
          </>
        ) : null}
      </div>

      {menu ? (
        <BottomSheet title={task.title} onClose={() => setMenu(false)}>
          {(close) => (
            <div className="space-y-3">
              <div>
                <p className="px-3 pb-1 text-[11px] text-subtle">{t("Move to")}</p>
                <div className="space-y-1">
                  {COLUMNS.map((c) => (
                    <SheetItem
                      key={c.status}
                      active={c.status === task.status}
                      onClick={() => {
                        if (c.status !== task.status) onMove(c.status);
                        close();
                      }}
                    >
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                        {t(c.label)}
                      </span>
                      {c.status === task.status ? <CheckIcon /> : null}
                    </SheetItem>
                  ))}
                </div>
              </div>
              <div className="space-y-1 border-t border-black/5 pt-2">
                <SheetItem
                  onClick={() => {
                    close();
                    setDating(true);
                  }}
                >
                  {t("Set a day")}
                  <CalendarIcon className="h-3.5 w-3.5" />
                </SheetItem>
                <SheetItem
                  onClick={() => {
                    close();
                    setEditing(true);
                  }}
                >
                  {t("Rename")}
                  <PencilIcon className="h-3.5 w-3.5" />
                </SheetItem>
                <SheetItem
                  danger
                  onClick={() => {
                    close();
                    onDelete();
                  }}
                >
                  {t("Delete")}
                  <span aria-hidden>✕</span>
                </SheetItem>
              </div>
            </div>
          )}
        </BottomSheet>
      ) : null}
    </li>
  );
}

export default function TasksPage() {
  const t = useT();
  const { doc, loaded, error, edit, editWithUndo } = useTasks();
  const tasks = doc.tasks;
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ status: TaskStatus; beforeId: string | null } | null>(null);
  // Phones show one column at a time.
  const [tab, setTab] = useState<TaskStatus>("todo");

  /** A change to the board; one that leaves it as it was saves nothing. */
  const commit = (change: (t: Task[]) => Task[]) =>
    edit((d) => {
      const next = change(d.tasks);
      return next === d.tasks ? d : { tasks: next };
    });

  /** A change you can take back from the toast (moves and deletes). */
  function commitWithUndo(text: string, change: (t: Task[]) => Task[]) {
    void editWithUndo((d) => {
      const next = change(d.tasks);
      return next === d.tasks ? d : { tasks: next };
    }, text);
  }

  function moveTo(task: Task, status: TaskStatus) {
    commitWithUndo(t("Moved to {column}", { column: t(columnOf(status).label) }), (all) => moveTask(all, task.id, status, null));
  }

  function addTask() {
    const name = title.trim();
    if (!name) return;
    setTitle("");
    setDue("");
    setTab("todo");
    void commit((all) => [{ id: newId(), title: name, status: "todo", created_at: new Date().toISOString(), completed_at: "", due }, ...all]);
  }

  function drop(status: TaskStatus, beforeId: string | null) {
    if (dragId) void commit((all) => moveTask(all, dragId, status, beforeId));
    setDragId(null);
    setOver(null);
  }

  const doneCount = tasks.filter((x) => x.status === "completed").length;
  // Under the title, where things stand: what's moving, what waits, what's parked. Empty columns are left out.
  const standing = (
    [
      ["in_progress", "{n} in progress"],
      ["todo", "{n} to do"],
      ["hold", "{n} on hold"],
    ] as const
  )
    .map(([status, label]) => ({ label, n: tasks.filter((x) => x.status === status).length }))
    .filter((x) => x.n > 0);

  return (
    <RequireAuth>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold text-ink">{t("Tasks")}</h1>
            {loaded && standing.length ? (
              <p className="mt-1 text-sm text-muted">{standing.map((x) => t(x.label, { n: x.n })).join(" · ")}</p>
            ) : null}
          </div>
          {doneCount ? (
            <button
              type="button"
              onClick={() => commitWithUndo(t("Cleared {n} completed", { n: doneCount }), (all) => all.filter((x) => x.status !== "completed"))}
              className={investingToolbarBtnSm}
            >
              {t("Clear {n} completed", { n: doneCount })}
            </button>
          ) : null}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addTask();
          }}
          className="flex flex-wrap gap-2 sm:flex-nowrap"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("New task — press Enter to add it to To do")}
            maxLength={500}
            className="min-w-0 flex-1 basis-full rounded-full border border-black/10 bg-white px-4 py-2 text-sm outline-none focus:border-black/25"
          />
          <input
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            aria-label={t("Day (optional)")}
            title={t("With a day, the task is in the calendar and on Home")}
            className="w-[9.5rem] rounded-full border border-black/10 bg-white px-3 py-2 text-[16px] text-ink-2 outline-none focus:border-black/25 sm:text-sm"
          />
          <button type="submit" disabled={!title.trim()} className={`${investingPrimarySaveActive} whitespace-nowrap disabled:opacity-40`}>
            {t("Add task")}
          </button>
        </form>

        {error ? <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{t(error)}</p> : null}

        {!loaded ? (
          <TasksSkeleton />
        ) : (
          <>
            {/* Phones: one column at a time, picked here. */}
            <div role="tablist" aria-label={t("Task manager")} className="sticky top-[72px] z-10 -mx-1 grid grid-cols-4 gap-1 rounded-2xl bg-well/90 p-1 backdrop-blur sm:hidden">
              {COLUMNS.map((c) => {
                const n = tasks.filter((x) => x.status === c.status).length;
                const active = tab === c.status;
                return (
                  <button
                    key={c.status}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(c.status)}
                    className={`flex flex-col items-center rounded-xl px-1 py-1.5 transition ${active ? "bg-white shadow-sm" : "active:bg-white/50"}`}
                  >
                    <span className={`text-base font-semibold tabular-nums ${active ? "text-ink" : "text-muted"}`}>{n}</span>
                    <span className="flex items-center gap-1 text-[11px] leading-tight text-muted">
                      <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${c.dot}`} />
                      <span className="truncate">{t(c.label)}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 [&>*]:min-w-0">
              {COLUMNS.map((c) => {
                const list = tasks.filter((x) => x.status === c.status);
                const isOver = over?.status === c.status && dragId != null;
                return (
                  <CollapseScope key={c.status} id={`tasks-col-${c.status}`}>
                    {(open, toggle) => (
                      <section
                        aria-label={t(c.label)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (over?.status !== c.status || over.beforeId !== null) setOver({ status: c.status, beforeId: null });
                        }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          drop(c.status, null);
                        }}
                        className={`flex-col rounded-2xl p-3 transition ${tab === c.status ? "flex" : "hidden sm:flex"} ${
                          open ? "sm:min-h-[260px]" : "sm:self-start"
                        } ${c.tint} ${isOver ? "ring-2 ring-accent/40" : ""}`}
                      >
                        {/* Wider screens: the column title (and collapse toggle); phones use the tabs above. */}
                        <h2 className={`${open ? "mb-3" : ""} hidden text-sm font-semibold text-ink sm:block`}>
                          <button
                            type="button"
                            onClick={toggle}
                            aria-expanded={open}
                            title={open ? t("Collapse") : t("Expand")}
                            className="flex w-full items-center gap-2 rounded-lg px-1 text-left"
                          >
                            <span aria-hidden className={`h-2 w-2 rounded-full ${c.dot}`} />
                            {t(c.label)}
                            <span className="ml-auto rounded-full bg-white/80 px-2 text-xs font-medium tabular-nums text-muted">{list.length}</span>
                            <svg viewBox="0 0 16 16" className={`h-4 w-4 shrink-0 text-subtle transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden>
                              <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </button>
                        </h2>
                        <ul className={`flex-1 flex-col gap-2 ${open ? "flex" : "flex sm:hidden"}`}>
                          {list.map((task) => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              dragging={dragId === task.id}
                              dropBefore={isOver && over?.beforeId === task.id && dragId !== task.id}
                              onDragStart={() => setDragId(task.id)}
                              onDragEnd={() => {
                                setDragId(null);
                                setOver(null);
                              }}
                              onDragOverCard={() => {
                                if (over?.beforeId !== task.id) setOver({ status: c.status, beforeId: task.id });
                              }}
                              onDropOnCard={() => drop(c.status, task.id)}
                              onRename={(name) => void commit((all) => all.map((x) => (x.id === task.id ? { ...x, title: name } : x)))}
                              onDelete={() => commitWithUndo(t("Task deleted"), (all) => all.filter((x) => x.id !== task.id))}
                              onMove={(status) => moveTo(task, status)}
                              onDue={(day) => void commit((all) => all.map((x) => (x.id === task.id ? { ...x, due: day } : x)))}
                            />
                          ))}
                          {!list.length ? (
                            <li
                              className={`flex flex-1 items-center justify-center rounded-xl border border-dashed px-3 py-6 text-center text-xs ${
                                isOver ? "border-accent/50 text-accent" : "border-black/10 text-subtle"
                              }`}
                            >
                              {dragId ? t("Drop here") : c.status === "todo" ? t("Add a task above") : t("Nothing here yet")}
                            </li>
                          ) : null}
                        </ul>
                      </section>
                    )}
                  </CollapseScope>
                );
              })}
            </div>
          </>
        )}
      </div>

    </RequireAuth>
  );
}
