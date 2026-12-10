"use client";

import Link from "next/link";
import { useState } from "react";
import { topicPeriod, type BoardProgress, type BoardTopic } from "@/features/shared/roadmap-board";
import { COOKING } from "@/features/life/roadmaps/cooking";
import { PLANS_2027 } from "@/features/life/roadmaps/plans-2027";
import { ROMANIAN } from "@/features/life/roadmaps/romanian";
import { SPORT } from "@/features/life/roadmaps/sport";
import { currentTopic, overdueCount, useRoadmapProgress, type RoadmapDef } from "@/features/life/roadmaps/types";
import { useLocale, useT } from "@/lib/i18n";

type Save = (slug: string, progress: BoardProgress) => void;

/** A tick on Home is "done"; the in-progress step is for the Roadmaps page. */
const toggled = (progress: BoardProgress, id: string): BoardProgress => {
  const next = { ...progress };
  if (next[id] === 2) delete next[id];
  else next[id] = 2;
  return next;
};

function Tick({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="flex w-full items-start gap-2.5 rounded-lg px-1 py-1.5 text-left text-sm hover:bg-surface">
      <span
        className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold leading-none ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-black/20 text-transparent"}`}
        aria-hidden
      >
        ✓
      </span>
      <span className={`min-w-0 ${on ? "text-subtle line-through decoration-black/30" : "text-ink"}`}>{children}</span>
    </button>
  );
}

function Bar({ done, total }: { done: number; total: number }) {
  return (
    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-black/5">
      <span className="block h-full w-full origin-left bg-emerald-600 transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${total ? done / total : 0})` }} />
    </span>
  );
}

const card = "rounded-2xl border border-black/5 bg-white/90 p-4 shadow-card sm:p-5";

/**
 * This month of the 2027 roadmap, to tick off where you look every day. Before the year starts it shows January once
 * it's less than a month away.
 */
function ThisMonthCard({ progress, save, error }: { progress: BoardProgress; save: Save; error: string | null }) {
  const t = useT();
  const locale = useLocale();
  const [day] = useState(() => new Date().toISOString().slice(0, 10));
  const road = PLANS_2027;
  const target = currentTopic(road.topics, day);
  if (!target) return null;
  const { topic } = target;
  const done = topic.items.filter((i) => progress[i.id] === 2).length;
  const overdue = overdueCount(road.topics, progress, day);

  return (
    <section className={card} aria-label={t(target.next ? "Next month" : "This month")}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-xs font-medium text-subtle">{t(target.next ? "Next month" : "This month")}</p>
        <h2 className="text-lg font-semibold text-ink">
          {topicPeriod(topic, locale, t("All year"))} {topic.from?.slice(0, 4)}
          <span className="font-normal text-muted"> · {topic.title}</span>
        </h2>
        <span className="ml-auto text-sm font-semibold tabular-nums text-ink">
          {done}/{topic.items.length}
        </span>
      </div>
      <Bar done={done} total={topic.items.length} />
      <ul className="mt-3 grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
        {topic.items.map((i) => {
          const tag = i.tag ? road.tags?.[i.tag] : undefined;
          return (
            <li key={i.id}>
              <Tick on={progress[i.id] === 2} onClick={() => save(road.slug, toggled(progress, i.id))}>
                {i.name}
                {tag ? <span className={`ml-1.5 rounded px-1 py-px text-[10px] font-semibold ${tag.tag}`}>{tag.label}</span> : null}
              </Tick>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-black/5 pt-3 text-xs">
        {overdue ? <span className="rounded-full bg-rose-50 px-2.5 py-1 font-medium text-rose-800">{t("{n} left from earlier months", { n: overdue })}</span> : null}
        {error ? <span className="text-rose-700">{t(error)}</span> : null}
        <Link href="/life/roadmaps" className="ml-auto font-medium text-ink-2 hover:text-ink">
          {t("Open the roadmap")} →
        </Link>
      </div>
    </section>
  );
}

const SHOWN = 6;

/**
 * A roadmap in a few lines: what's open in the topics running today (what's in progress first), or, before the
 * first one starts, the topics that start next.
 */
function CompactRoadmap({ def, href, progress, save }: { def: RoadmapDef; href: string; progress: BoardProgress; save: Save }) {
  const t = useT();
  const locale = useLocale();
  const [day] = useState(() => new Date().toISOString().slice(0, 10));
  const all = def.topics.flatMap((tp) => tp.items);
  const done = all.filter((i) => progress[i.id] === 2).length;

  const running = def.topics.filter((tp) => tp.from && tp.to && tp.from <= day && day <= tp.to);
  const firstStart = def.topics.map((tp) => tp.from).filter((f): f is string => !!f && f > day).sort()[0];
  const topics: BoardTopic[] = running.length ? running : def.topics.filter((tp) => tp.from === firstStart);
  // Ticked items stay in place until the page is opened again, so a tick can be undone right away.
  const [shownDone] = useState(() => new Set(all.filter((i) => progress[i.id] === 2).map((i) => i.id)));
  const open = topics
    .flatMap((tp) => tp.items.map((i) => ({ ...i, topic: tp.title })))
    .filter((i) => !shownDone.has(i.id))
    .sort((a, b) => (progress[b.id] === 1 ? 1 : 0) - (progress[a.id] === 1 ? 1 : 0));
  const shown = open.slice(0, SHOWN);
  const starts = !running.length && firstStart ? new Date(`${firstStart}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long" }) : null;

  return (
    <section className={card} aria-label={t(def.label)}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold text-ink">{t(def.label)}</h2>
        <span className="text-xs text-subtle">{starts ? t("Starts {date}", { date: starts }) : topics.map((tp) => tp.title).join(" · ")}</span>
        <span className="ml-auto text-sm font-semibold tabular-nums text-ink">
          {done}/{all.length}
        </span>
      </div>
      <Bar done={done} total={all.length} />
      {shown.length ? (
        <ul className="mt-3 space-y-0.5">
          {shown.map((i) => (
            <li key={i.id}>
              <Tick on={progress[i.id] === 2} onClick={() => save(def.slug, toggled(progress, i.id))}>
                {i.name}
                {progress[i.id] === 1 ? <span className="ml-1.5 rounded bg-amber-50 px-1 py-px text-[10px] font-semibold text-amber-800">{t("In progress")}</span> : null}
              </Tick>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-subtle">{t("Everything for now is done.")}</p>
      )}
      <div className="mt-3 flex items-center border-t border-black/5 pt-3 text-xs">
        {open.length > SHOWN ? <span className="text-subtle">{t("And {n} more", { n: open.length - SHOWN })}</span> : null}
        <Link href={href} className="ml-auto font-medium text-ink-2 hover:text-ink">
          {t("Open the roadmap")} →
        </Link>
      </div>
    </section>
  );
}

const COMPACT: { def: RoadmapDef; href: string }[] = [
  { def: SPORT, href: "/life/roadmaps/sport" },
  { def: COOKING, href: "/life/roadmaps/cooking" },
  { def: ROMANIAN, href: "/life/roadmaps/romanian" },
];

/** A roadmap whose last topic is over leaves Home: Romanian runs only through June. */
const stillRunning = (def: RoadmapDef, day: string) => def.topics.some((tp) => !tp.to || tp.to >= day);

/**
 * Home → the roadmaps: this month of 2027 in full, the others in a few lines under it. One load and one save for
 * all of them, so a tick in one card never puts back another's.
 */
export function HomeRoadmaps({ token }: { token: string | null }) {
  const { doc, error, save } = useRoadmapProgress(token);
  const [day] = useState(() => new Date().toISOString().slice(0, 10));
  if (!doc) return null;
  const of = (def: RoadmapDef) => doc.progress[def.slug] ?? {};
  const shown = COMPACT.filter(({ def }) => stillRunning(def, day));
  return (
    <div className="space-y-3 sm:space-y-4">
      <ThisMonthCard progress={of(PLANS_2027)} save={save} error={error} />
      <div className={`grid gap-3 sm:gap-4 md:grid-cols-2 ${shown.length === 3 ? "xl:grid-cols-3" : ""}`}>
        {shown.map(({ def, href }) => (
          <CompactRoadmap key={def.slug} def={def} href={href} progress={of(def)} save={save} />
        ))}
      </div>
    </div>
  );
}
