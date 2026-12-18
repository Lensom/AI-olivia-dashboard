/*
 * The save rules in api.ts: a save carries the version this tab last saw, and nothing is saved from a document whose
 * read failed (the page would be showing an empty one). Each test uses its own token: the versions are kept per
 * token and path for the life of the module.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, type ApiError } from "@/lib/api";

type Call = { url: string; method: string; base: string | null };

/** Answers each request in turn with the given status and body, and records what was sent. */
function serve(...answers: { status: number; body?: unknown }[]) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method ?? "GET", base: new Headers(init.headers).get("X-Base-Version") });
      const a = answers.shift() ?? { status: 200, body: {} };
      return new Response(JSON.stringify(a.body ?? {}), { status: a.status, headers: { "Content-Type": "application/json" } });
    }),
  );
  return calls;
}

const put = (token: string) => apiFetch("/tasks", { token, method: "PUT", body: "{}" });
const failure = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

afterEach(() => vi.unstubAllGlobals());

describe("saving a document", () => {
  it("sends the version the last read returned", async () => {
    const calls = serve({ status: 200, body: { tasks: [], updated_at: "2026-12-01 10:00:00.000000+00:00" } }, { status: 200, body: { updated_at: "2026-12-01 10:05:00.000000+00:00" } });
    await apiFetch("/tasks", { token: "a" });
    await put("a");
    expect(calls[1]).toMatchObject({ method: "PUT", base: "2026-12-01 10:00:00.000000+00:00" });
  });

  it("sends the version its own previous save returned", async () => {
    const calls = serve(
      { status: 200, body: { updated_at: "2026-12-01 10:00:00.000000+00:00" } },
      { status: 200, body: { updated_at: "2026-12-01 10:05:00.000000+00:00" } },
      { status: 200, body: { updated_at: "2026-12-01 10:06:00.000000+00:00" } },
    );
    await apiFetch("/tasks", { token: "b" });
    await put("b");
    await put("b");
    expect(calls[2].base).toBe("2026-12-01 10:05:00.000000+00:00");
  });

  it("keeps the newer version when an older read comes back after a save", async () => {
    const calls = serve(
      { status: 200, body: { updated_at: "2026-12-01 10:05:00.000000+00:00" } },
      { status: 200, body: { updated_at: "2026-12-01 10:00:00.000000+00:00" } },
      { status: 200, body: {} },
    );
    await put("c");
    await apiFetch("/tasks", { token: "c" });
    await put("c");
    expect(calls[2].base).toBe("2026-12-01 10:05:00.000000+00:00");
  });

  it("is refused without a request when the document's read failed", async () => {
    const calls = serve({ status: 400, body: { detail: "nope" } });
    await failure(apiFetch("/tasks", { token: "d" }));
    const err = await failure(put("d"));
    expect(err?.code).toBe("not_loaded");
    expect(calls).toHaveLength(1);
  });

  it("goes through again once a read succeeds", async () => {
    const calls = serve({ status: 400 }, { status: 200, body: { updated_at: "2026-12-01 10:00:00.000000+00:00" } }, { status: 200, body: {} });
    await failure(apiFetch("/tasks", { token: "e" }));
    await apiFetch("/tasks", { token: "e" });
    await put("e");
    expect(calls[2]).toMatchObject({ method: "PUT", base: "2026-12-01 10:00:00.000000+00:00" });
  });

  it("still goes through for a document this tab already had, if a later read failed", async () => {
    const calls = serve({ status: 200, body: { updated_at: "2026-12-01 10:00:00.000000+00:00" } }, { status: 400 }, { status: 200, body: {} });
    await apiFetch("/tasks", { token: "f" });
    await failure(apiFetch("/tasks", { token: "f" }));
    await put("f");
    expect(calls[2]).toMatchObject({ method: "PUT", base: "2026-12-01 10:00:00.000000+00:00" });
  });

  it("is sent without a version to a path this tab never read", async () => {
    const calls = serve({ status: 200, body: {} });
    await put("g");
    expect(calls[0]).toMatchObject({ method: "PUT", base: null });
  });
});
