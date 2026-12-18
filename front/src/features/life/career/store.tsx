"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/state/auth-store";

/** Mirrors back/app/career/router.py. */
export type Stage = "applied" | "recruiter" | "technical" | "final" | "offer";
export type Application = {
  id: string;
  company: string;
  role: string;
  url: string;
  wave: "" | "A" | "B" | "C";
  applied: string;
  channel: "referral" | "recruiter" | "direct" | "cold";
  stage: Stage;
  closed: "" | "rejected" | "withdrawn";
  salary: string;
  sponsorship: "unknown" | "yes" | "no";
  notes: string;
  job_id: string;
};
export type WeekCounts = { messages: number; mock: number; post: number; funnel: boolean };
export type CareerData = {
  progress: Record<string, 1 | 2>;
  checks: Record<string, true>;
  weeks: Record<string, WeekCounts>;
  applications: Application[];
  notes: Record<string, string>;
};

const EMPTY: CareerData = { progress: {}, checks: {}, weeks: {}, applications: [], notes: {} };
/** A new application's fields before you fill in where and when. */
export const NEW_APPLICATION: Omit<Application, "id" | "company" | "applied"> = {
  role: "",
  url: "",
  wave: "",
  channel: "direct",
  stage: "applied",
  closed: "",
  salary: "",
  sponsorship: "unknown",
  notes: "",
  job_id: "",
};
const PARTS = Object.keys(EMPTY) as (keyof CareerData)[];
/** What the server answers: the document, and each part's version (see back/app/career/router.py). */
type CareerResponse = CareerData & { versions?: Record<string, string> };
/** Sent for a part this tab saw no version of. */
const NO_VERSION = "none";

const partsOf = (d: CareerResponse): CareerData => Object.fromEntries(PARTS.map((p) => [p, d[p] ?? EMPTY[p]])) as CareerData;

type Store = {
  data: CareerData;
  loaded: boolean;
  error: string | null;
  /** Applies a change to one or more parts and saves just those; puts them back if saving fails. */
  update: <K extends keyof CareerData>(parts: K[], change: (d: CareerData) => Pick<CareerData, K>) => void;
  /** Adds an application on the server (the Jobs page) and takes the list it answers with. */
  addApplication: (a: Application) => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

export function CareerProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [data, setData] = useState<CareerData>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<CareerData>(EMPTY);
  // Each part's version as this tab last saw it; a save sends those of the parts it changes, so it is refused
  // (409, the reload banner) if another tab or the Jobs page saved that part since.
  const versions = useRef<Record<string, string>>({});
  // Saves go one after another, so quick clicks reach the server in the order they were made, each with the
  // version the previous one returned.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!token) return;
    apiFetch<CareerResponse>("/life/career", { token })
      .then((d) => {
        versions.current = d.versions ?? {};
        latest.current = partsOf(d);
        setData(latest.current);
      })
      .catch(() => setError("Could not load your progress. Is the backend running?"))
      .finally(() => setLoaded(true));
  }, [token]);

  const update = useCallback<Store["update"]>(
    (parts, change) => {
      const prev = latest.current;
      const changed = change(prev);
      const next = { ...prev, ...changed };
      latest.current = next;
      setData(next);
      queue.current = queue.current.then(() => {
        const base = Object.fromEntries(parts.map((p) => [p, versions.current[p] ?? NO_VERSION]));
        return apiFetch<CareerResponse>("/life/career", { token: token ?? undefined, method: "PUT", body: JSON.stringify({ ...changed, base }) })
          .then((res) => {
            versions.current = { ...versions.current, ...res.versions };
            setError(null);
          })
          .catch(() => {
            // Only the parts this change touched go back, and only if nothing changed them since.
            const rollback = Object.fromEntries(parts.filter((p) => latest.current[p] === next[p]).map((p) => [p, prev[p]]));
            latest.current = { ...latest.current, ...rollback };
            setData(latest.current);
            setError("Could not save — the change was undone.");
          });
      });
    },
    [token],
  );

  const addApplication = useCallback<Store["addApplication"]>(
    (a) => {
      const run = queue.current.then(() =>
        apiFetch<CareerResponse>("/life/career/applications", { token: token ?? undefined, method: "POST", body: JSON.stringify(a) }).then((res) => {
          versions.current = { ...versions.current, ...res.versions };
          latest.current = { ...latest.current, applications: res.applications };
          setData(latest.current);
        }),
      );
      queue.current = run.catch(() => {});
      return run;
    },
    [token],
  );

  const value = useMemo(() => ({ data, loaded, error, update, addApplication }), [data, loaded, error, update, addApplication]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCareer(): Store {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCareer must be used inside CareerProvider");
  return ctx;
}

export const STAGES: { value: Stage; label: string }[] = [
  { value: "applied", label: "Applied" },
  { value: "recruiter", label: "Recruiter call" },
  { value: "technical", label: "Technical" },
  { value: "final", label: "Final" },
  { value: "offer", label: "Offer" },
];
export const stageIndex = (s: Stage) => STAGES.findIndex((x) => x.value === s);

export const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replace(/-/g, "").slice(0, 32) : `${Date.now()}`);
