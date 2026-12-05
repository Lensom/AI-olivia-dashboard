"use client";

/* The roadmap view of Plans: months as columns, steps per area, and importing a roadmap from text. */

import { PencilIcon } from "@/components/layout/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  emptyRoadmap,
  isPast,
  monthName,
  moveToNextMonth,
  newId,
  percent,
  readRoadmap,
  roadmapCount,
  safeColor,
  stepsCount,
  type Roadmap,
  type Year,
} from "@/features/life/plans/types";
import { InlineEdit } from "@/features/shared/inline-edit";
import { useLocale, useT } from "@/lib/i18n";
import { Bar, Dialog, btn, card, chip, field, primary } from "@/features/life/plans/ui";

// The roadmap scrolls to the current month once per visit, not every time its tab is opened.
export const scrolledTo = new Set<number>();

export type Step = Roadmap["months"][number]["steps"][number];

// ---- Roadmap ----

export function RoadmapView({ year, roadmap, onChange }: { year: number; roadmap: Roadmap; onChange: (change: (r: Roadmap) => Roadmap) => void }) {
  const t = useT();
  const locale = useLocale();
  const [area, setArea] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editingLead, setEditingLead] = useState(false);
  const [editingMonth, setEditingMonth] = useState<number | null>(null);
  const [now] = useState(() => new Date());
  const thisMonth = now.getFullYear() === year ? now.getMonth() : -1;
  const nowRef = useRef<HTMLElement>(null);
  const count = roadmapCount(roadmap);
  const areas = new Map(roadmap.areas.map((a) => [a.key, a]));
  const overdue = roadmap.months.reduce((n, m, mi) => n + (isPast(year, mi, now) ? m.steps.filter((s) => !s.done).length : 0), 0);
  // "New level: … discipline. Never skip twice. …": the first sentence big, the rest small under it.
  const cut = roadmap.finish.indexOf(". ");
  const finishHead = cut > 0 ? roadmap.finish.slice(0, cut) : roadmap.finish;
  const finishRest = cut > 0 ? roadmap.finish.slice(cut + 2) : "";

  useEffect(() => {
    if (thisMonth <= 0 || scrolledTo.has(year)) return;
    scrolledTo.add(year);
    nowRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [thisMonth, year]);

  const editMonth = (mi: number, change: (m: Roadmap["months"][number]) => Roadmap["months"][number]) =>
    onChange((r) => ({ ...r, months: r.months.map((m, i) => (i === mi ? change(m) : m)) }));

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-semibold text-ink">{t("Roadmap {year}", { year })}</h2>
          <span className="ml-auto text-sm tabular-nums text-muted">{t("{done} of {total} steps", { done: count.done, total: count.total })}</span>
          <span className="text-2xl font-semibold tabular-nums text-ink">{percent(count)}%</span>
        </div>
        <Bar value={percent(count)} />
        {editingLead ? (
          <InlineEdit value={roadmap.lead} label={t("What the year is about")} max={1000} multiline allowEmpty onSave={(v) => onChange((r) => ({ ...r, lead: v }))} onClose={() => setEditingLead(false)} />
        ) : roadmap.lead || editing ? (
          <p className="text-sm text-muted">
            {roadmap.lead}{" "}
            {editing ? (
              <button type="button" className="text-xs text-subtle underline hover:text-ink" onClick={() => setEditingLead(true)}>
                {roadmap.lead ? t("Edit") : t("Add a line about the year")}
              </button>
            ) : null}
          </p>
        ) : null}
        {overdue ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{t("{n} steps left in past months: move them on with → or tick them off.", { n: overdue })}</p> : null}
      </section>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Areas")}>
        {roadmap.areas.map((a) => (
          <button key={a.key} type="button" onClick={() => setArea(area === a.key ? null : a.key)} aria-pressed={area === a.key} className={chip(area === a.key)}>
            <i className="h-2 w-2 rounded-full" style={{ background: safeColor(a.color) }} />
            {a.name}
          </button>
        ))}
        <span className="ml-auto flex flex-wrap gap-1">
          {thisMonth > 0 ? (
            <button type="button" onClick={() => nowRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })} className={chip(false)}>
              {t("To this month")}
            </button>
          ) : null}
          <button type="button" onClick={() => setEditing((e) => !e)} aria-pressed={editing} className={chip(editing)}>
            {editing ? t("Done editing") : t("Edit")}
          </button>
        </span>
      </div>

      {/* The road, as on roadmap.sh: a blue spine, a yellow box per month, its steps on dashed brackets to both sides.
          On a phone the spine runs down the left and the steps stack under their month. */}
      <div className="relative pt-2">
        <span className="absolute bottom-0 left-[14px] top-0 w-1 -translate-x-1/2 rounded bg-accent md:left-1/2" aria-hidden />
        {roadmap.months.map((m, mi) => {
          const stage = roadmap.stages.find((s) => s.month === mi);
          const c = stepsCount(m.steps);
          const full = c.total > 0 && c.done === c.total;
          const current = mi === thisMonth;
          const left = c.total - c.done;
          // What's left in a month that's over can move on to the next one (not past December).
          const late = isPast(year, mi, now) && left > 0;
          const canMove = late && mi < 11;
          const next = mi < 11 ? monthName(mi + 1, locale) : "";
          const half = Math.ceil(m.steps.length / 2);
          const side = (steps: Step[], isLeft: boolean) => (
            <div
              className={`flex flex-col gap-2 border-dashed border-accent py-1.5 max-md:ml-14 max-md:border-l-2 max-md:pl-[18px] max-md:pt-2 ${
                isLeft ? "md:col-start-1 md:row-start-1 md:items-end md:border-r-2 md:pr-[22px]" : "md:col-start-3 md:row-start-1 md:items-start md:border-l-2 md:pl-[22px]"
              }`}
            >
              {steps.map((s) => (
                <StepNode
                  key={s.id}
                  step={s}
                  area={areas.get(s.area)}
                  left={isLeft}
                  dim={!!area && s.area !== area}
                  editing={editing}
                  late={late && !s.done}
                  moveTo={canMove && !s.done ? next : null}
                  onMove={() => onChange((r) => moveToNextMonth(r, mi, [s.id]))}
                  onChange={(change) => editMonth(mi, (x) => ({ ...x, steps: x.steps.flatMap((y) => (y.id === s.id ? (change(y) ?? []) : [y])) }))}
                />
              ))}
            </div>
          );
          return (
            <div key={mi}>
              {stage ? (
                <div className="relative mb-7 mt-2 flex pl-[34px] md:justify-center md:pl-0">
                  <span className="relative rounded-full border-2 border-accent bg-white px-4 py-1.5 text-center text-[15px] font-bold text-accent">{stage.title}</span>
                </div>
              ) : null}
              <section
                ref={current ? nowRef : undefined}
                aria-label={monthName(mi, locale)}
                className="relative mb-8 grid scroll-mt-20 grid-cols-[minmax(0,1fr)] items-start md:mb-11 md:grid-cols-[minmax(0,1fr)_220px_minmax(0,1fr)]"
              >
                <div
                  className={`relative z-10 ml-[34px] rounded-xl border-2 border-ink px-3 py-2.5 text-ink shadow-lift before:absolute before:right-full before:top-[26px] before:w-5 before:border-t-2 before:border-dashed before:border-accent before:content-[''] md:col-start-2 md:row-start-1 md:mx-2.5 md:text-center md:after:absolute md:after:left-full md:after:top-[26px] md:after:w-5 md:after:border-t-2 md:after:border-dashed md:after:border-accent md:after:content-[''] ${
                    full ? "bg-signal-go" : "bg-signal-wait"
                  } ${current ? "ring-4 ring-accent" : ""}`}
                >
                  <h3 className="text-[22px] font-bold leading-tight">{monthName(mi, locale)}</h3>
                  {editingMonth === mi ? (
                    <div className="my-1.5">
                      <InlineEdit value={m.title} label={t("What the month is about")} max={60} allowEmpty onSave={(v) => editMonth(mi, (x) => ({ ...x, title: v }))} onClose={() => setEditingMonth(null)} />
                    </div>
                  ) : m.title ? (
                    <p className="mb-1.5 mt-0.5 text-sm">{m.title}</p>
                  ) : null}
                  <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
                    <span className={`rounded-full bg-ink px-2.5 py-px text-[13px] font-bold tabular-nums ${full ? "text-signal-go" : "text-signal-wait"}`}>
                      {c.done}/{c.total}
                    </span>
                    {current ? <span className="rounded-full bg-accent px-2 py-px text-[12px] font-bold text-white">{t("now")}</span> : null}
                    {late ? <span className="rounded-full bg-rose-600 px-2 py-px text-[12px] font-bold text-white">{t("{n} left", { n: left })}</span> : null}
                    {editing && editingMonth !== mi ? (
                      <button type="button" className="text-xs underline" onClick={() => setEditingMonth(mi)}>
                        {t("Edit")}
                      </button>
                    ) : null}
                  </span>
                  {canMove ? (
                    <button
                      type="button"
                      onClick={() => onChange((r) => moveToNextMonth(r, mi))}
                      className="mt-2 block w-full rounded-lg bg-ink px-2 py-1 text-xs font-medium text-signal-wait hover:bg-black"
                    >
                      {t("Move what's left to {month}", { month: next })} →
                    </button>
                  ) : null}
                </div>
                {m.steps.length ? side(m.steps.slice(0, half), true) : null}
                {m.steps.length > half ? side(m.steps.slice(half), false) : null}
                {editing ? (
                  <div className="max-md:ml-14 max-md:pl-[18px] md:col-span-3 md:mx-auto md:w-full md:max-w-xl">
                    <AddStep areas={roadmap.areas} onAdd={(text, a) => editMonth(mi, (x) => ({ ...x, steps: [...x.steps, { id: newId(), text, area: a, done: false }] }))} />
                  </div>
                ) : null}
              </section>
            </div>
          );
        })}
        {roadmap.finish ? (
          <div className="relative flex pl-[34px] md:justify-center md:pl-0">
            <div className="max-w-[420px] rounded-[10px] bg-ink px-[22px] py-3.5 text-center text-lg font-bold text-white">
              {finishHead}
              {finishRest ? <small className="mt-1 block text-sm font-normal opacity-80">{finishRest}</small> : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** One step on the road: tap to tick. The dashed line joins it to its bracket (left of it on a phone and on the
 *  right side, right of it on the left side). An overdue step has a red edge and → to move it to the next month;
 *  in edit mode it gets ✎ (renamed in place) and ✕. */
export function StepNode({
  step,
  area,
  left,
  dim,
  editing,
  late,
  moveTo,
  onMove,
  onChange,
}: {
  step: Step;
  area: Roadmap["areas"][number] | undefined;
  left: boolean;
  dim: boolean;
  editing: boolean;
  late: boolean;
  moveTo: string | null;
  onMove: () => void;
  onChange: (change: (s: Step) => Step | null) => void;
}) {
  const t = useT();
  const [renaming, setRenaming] = useState(false);
  const line = "before:absolute before:right-full before:top-1/2 before:w-[18px] before:border-t-2 before:border-dashed before:border-accent before:content-[''] md:before:w-5";
  const lineLeft = "md:before:hidden md:after:absolute md:after:left-full md:after:top-1/2 md:after:w-5 md:after:border-t-2 md:after:border-dashed md:after:border-accent md:after:content-['']";
  const tool = "rounded px-1.5 py-1 text-xs hover:bg-black/5";
  return (
    <span
      className={`relative flex max-w-full items-start rounded-lg border shadow-hairline transition-[opacity,background-color,border-color] motion-reduce:transition-none md:max-w-[330px] ${line} ${left ? lineLeft : ""} ${dim ? "opacity-25" : ""} ${
        step.done ? "border-emerald-600/25 bg-emerald-50" : late ? "border-rose-300 bg-white hover:border-accent" : "border-black/10 bg-white hover:border-accent"
      }`}
    >
      {renaming ? (
        <span className="min-w-56 flex-1 p-1.5">
          <InlineEdit value={step.text} label={t("Rename")} max={300} onSave={(v) => onChange((s) => ({ ...s, text: v }))} onClose={() => setRenaming(false)} />
        </span>
      ) : (
        <button
          type="button"
          aria-pressed={step.done}
          title={area?.name}
          onClick={() => onChange((s) => ({ ...s, done: !s.done }))}
          className={`flex min-h-10 min-w-0 flex-1 items-start gap-2 rounded-lg px-3 py-2 text-left text-[15px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            step.done ? "text-subtle line-through decoration-black/30" : "text-ink"
          }`}
        >
          <i className="mt-[5px] h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: safeColor(area?.color ?? "") }} />
          <span className="min-w-0">{step.text}</span>
        </button>
      )}
      {!renaming && (moveTo || editing) ? (
        <span className="flex shrink-0 items-center self-center pr-1">
          {moveTo ? (
            <button type="button" className={`${tool} font-semibold text-rose-700`} title={t("Move to {month}", { month: moveTo })} aria-label={t("Move to {month}", { month: moveTo })} onClick={onMove}>
              →
            </button>
          ) : null}
          {editing ? (
            <>
              <button type="button" className={`${tool} text-subtle hover:text-ink`} title={t("Rename")} aria-label={t("Rename")} onClick={() => setRenaming(true)}>
                <PencilIcon className="h-3.5 w-3.5" />
              </button>
              <button type="button" className={`${tool} text-rose-700 hover:bg-rose-50`} title={t("Delete")} aria-label={t("Delete")} onClick={() => onChange(() => null)}>
                ✕
              </button>
            </>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

export function AddStep({ areas, onAdd }: { areas: Roadmap["areas"]; onAdd: (text: string, area: string) => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [area, setArea] = useState(areas[0]?.key ?? "");
  return (
    <form
      className="mt-2 flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim().slice(0, 300), area);
        setText("");
      }}
    >
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Add a step…")} aria-label={t("Add a step…")} className={`${field} flex-1 basis-48`} />
      {areas.length ? (
        <select value={area} onChange={(e) => setArea(e.target.value)} aria-label={t("Area")} className={field}>
          {areas.map((a) => (
            <option key={a.key} value={a.key}>
              {a.name}
            </option>
          ))}
        </select>
      ) : null}
    </form>
  );
}

export function RoadmapImportDialog({ year, onImport, onClose }: { year: Year; onImport: (r: Roadmap) => void; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const parsed = useMemo(() => {
    if (!text.trim()) return null;
    try {
      return readRoadmap(JSON.parse(text)) ?? ("bad" as const);
    } catch {
      return "bad" as const;
    }
  }, [text]);
  const count = parsed && parsed !== "bad" ? roadmapCount(parsed) : null;

  return (
    <Dialog label={t("Roadmap {year}", { year: year.year })} onClose={onClose}>
      <p className="text-sm text-muted">{t("Start an empty roadmap and add steps month by month, or import one as JSON (areas, stages and twelve months).")}</p>
      {year.roadmap ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t("Importing replaces the current roadmap of this year, ticks included.")}</p> : null}
      <div className="flex gap-2">
        <button type="button" onClick={() => fileRef.current?.click()} className={btn}>
          {t("Choose file")}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) f.text().then(setText);
            e.target.value = "";
          }}
        />
      </div>
      <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"areas": [...], "stages": [...], "months": [...]}' className={`${field} w-full font-mono !text-xs`} aria-label={t("JSON")} />
      {parsed === "bad" ? <p className="text-xs text-rose-700">{t('This isn\'t a roadmap: it needs a "months" array, January first.')}</p> : null}
      {count && parsed && parsed !== "bad" ? (
        <p className="text-xs text-muted">{t("{n} steps in {areas} areas, {done} done", { n: count.total, areas: parsed.areas.length, done: count.done })}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {!year.roadmap ? (
          <button type="button" onClick={() => onImport(emptyRoadmap())} className={btn}>
            {t("Start empty")}
          </button>
        ) : null}
        <button type="button" onClick={onClose} className="ml-auto rounded-full px-3 py-1.5 text-sm text-muted hover:bg-sunken">
          {t("Cancel")}
        </button>
        <button type="button" disabled={!parsed || parsed === "bad"} onClick={() => parsed && parsed !== "bad" && onImport(parsed)} className={primary}>
          {t("Import")}
        </button>
      </div>
    </Dialog>
  );
}
