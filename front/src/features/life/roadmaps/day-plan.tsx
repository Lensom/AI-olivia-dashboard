"use client";

/*
 * What a day holds besides the roadmaps' steps: the tasks given that day on the Tasks page, the steps of Career's weekly
 * plan and the week's rhythm (habits.ts: applications, Romanian, cooking…). All are ticked here, each where it is kept. A rhythm not done on its day isn't carried over:
 * the Sunday review looks at the week as a whole.
 */

import type { BoardProgress } from "@/features/shared/roadmap-board";
import { AREAS } from "@/features/life/roadmaps/areas";
import { RHYTHM, rhythmId, rhythmOn } from "@/features/life/roadmaps/habits";
import { stepsOn } from "@/features/life/career/plan";
import { useCareer } from "@/features/life/career/store";
import { moveTask, type Task, type TaskBoard } from "@/features/life/tasks";
import { useT } from "@/lib/i18n";

export function Row({ done, name, note, tag, onToggle }: { done: boolean; name: string; note?: string; tag?: { label: string; tag: string }; onToggle: () => void }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={done}
        onClick={onToggle}
        className={`flex w-full items-start gap-2.5 rounded-lg border-[1.5px] px-3 py-2 text-left ${done ? "border-emerald-500 bg-emerald-50" : "border-black/10 bg-white"}`}
      >
        <span
          aria-hidden
          className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border-[1.5px] text-xs font-bold ${done ? "border-emerald-600 bg-emerald-600 text-on-strong" : "border-faint"}`}
        >
          {done ? "✓" : ""}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block break-words text-sm font-semibold leading-snug text-ink ${done ? "line-through decoration-emerald-600/60" : ""}`}>{name}</span>
          {note ? <span className="mt-0.5 block text-xs leading-snug text-muted">{note}</span> : null}
        </span>
        {tag ? <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${tag.tag}`}>{tag.label}</span> : null}
      </button>
    </li>
  );
}

export function DayPlan({
  day,
  tasks,
  progress,
  onProgress,
  onTasks,
  columns = "",
}: {
  day: string;
  tasks: Task[];
  /** The rhythm's ticks (the RHYTHM slug of the roadmaps' progress). */
  progress: BoardProgress;
  onProgress: (slug: string, next: BoardProgress) => void;
  onTasks: (change: (d: TaskBoard) => TaskBoard) => void;
  /** Classes that lay the rows in columns, where there is room. */
  columns?: string;
}) {
  const t = useT();
  const { data, loaded, update } = useCareer();
  const steps = loaded ? stepsOn(day) : [];
  const rhythm = rhythmOn(day);
  const heading = "text-xs font-semibold text-muted";
  return (
    <>
      {tasks.length ? (
        <section className="space-y-1.5">
          <h3 className={heading}>{t("Tasks")}</h3>
          <ul className={`grid gap-1.5 ${columns}`}>
            {tasks.map((x) => {
              const done = x.status === "completed";
              return (
                <Row
                  key={x.id}
                  done={done}
                  name={x.title}
                  note={x.due < day ? t("Planned for {date}", { date: `${x.due.slice(8)}.${x.due.slice(5, 7)}` }) : undefined}
                  onToggle={() => onTasks((d) => ({ tasks: moveTask(d.tasks, x.id, done ? "todo" : "completed", null) }))}
                />
              );
            })}
          </ul>
        </section>
      ) : null}
      {steps.length ? (
        <section className="space-y-1.5">
          <h3 className={heading}>{t("Job search")}</h3>
          <ul className={`grid gap-1.5 ${columns}`}>
            {steps.map((x) => (
              <Row
                key={x.id}
                done={!!data.checks[x.id]}
                name={x.text}
                tag={AREAS.nl}
                onToggle={() =>
                  update(["checks"], (d) => {
                    const checks = { ...d.checks };
                    if (checks[x.id]) delete checks[x.id];
                    else checks[x.id] = true;
                    return { checks };
                  })
                }
              />
            ))}
          </ul>
        </section>
      ) : null}
      {rhythm.length ? (
        <section className="space-y-1.5">
          <h3 className={heading}>{t("Weekly rhythm")}</h3>
          <ul className={`grid gap-1.5 ${columns}`}>
            {rhythm.map((h) => {
              const id = rhythmId(h, day);
              const done = progress[id] === 2;
              return (
                <Row
                  key={id}
                  done={done}
                  name={h.on!.name}
                  note={h.on!.noteOn?.(day) ?? h.on!.note}
                  tag={AREAS[h.area]}
                  onToggle={() => {
                    const next = { ...progress };
                    if (done) delete next[id];
                    else next[id] = 2;
                    onProgress(RHYTHM, next);
                  }}
                />
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}
