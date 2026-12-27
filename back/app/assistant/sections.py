"""Every section's saved data as short lines the assistant can read, and the search over them.

A few hundred films with posters, casts and descriptions are most of a megabyte, so the documents never go to the model
whole. Each section becomes rows of one line each; the model asks for the ones it needs (`look_up`), and gets counts and
sums worked out here, since models are poor at counting long lists. The extra details of a row (description, cast,
notes) come only when a few rows match."""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import date
from difflib import get_close_matches
from typing import Any

from psycopg import Connection

from app.assistant.plan import STATES, PlanPayload, placed
from app.career.router import CareerData
from app.cinema.schemas import CinemaData, CinemaList, CinemaTitle
from app.collection.router import Collection, Piece
from app.games.router import GameList
from app.improvements.router import Improvements
from app.jobs.router import JobView, _state as jobs_state
from app.library.schemas import LibraryData, LibraryItem
from app.places.router import Places
from app.plans.router import Plans
from app.purchases.router import Purchases
from app.roadmaps.router import with_career_learning
from app.tasks.router import TaskBoard

_ANSWER_CHARS = 70_000  # of rows in one lookup: a list of some 400 films fits, and the prompt stays affordable
_WATCHLIST = 40  # planned films every question carries; look_up has the rest
_DETAILS_UP_TO = 8  # rows matched for each to come with its details


@dataclass
class Row:
    text: str
    names: list[str]  # what it's called, for the closest names when nothing matches
    status: str = ""
    kind: str = ""
    year: int | None = None  # when you watched, read, finished or visited it, or the year it's planned for
    score: float | None = None
    details: str = ""
    sums: dict[str, float] = field(default_factory=dict)
    order: tuple[float, ...] = ()


# The one-document sections, read in a single round trip. Cinema's fixed years are copies of its titles: left behind.
_TABLES = (
    "task_boards", "plan_years", "improvement_lists", "roadmap_progress", "career_progress", "purchase_lists",
    "collection_lists", "places_lists", "game_lists", "cinema_titles", "library_items",
)
_QUERY = " UNION ALL ".join(
    f"SELECT '{t}', {'data - ' + chr(39) + 'years' + chr(39) if t == 'cinema_titles' else 'data'} FROM {t} WHERE user_id = %(u)s"
    for t in _TABLES
)


@dataclass
class Everything:
    """One account's sections as saved at the moment of the question."""

    docs: dict[str, dict[str, Any]]
    jobs: list[JobView]
    plan: PlanPayload

    def doc(self, table: str) -> dict[str, Any]:
        return self.docs.get(table) or {}


def load(conn: Connection, user_id: int, plan: PlanPayload) -> Everything:
    docs = {t: d for t, d in conn.execute(_QUERY, {"u": user_id}).fetchall() if isinstance(d, dict)}
    docs["roadmap_progress"] = with_career_learning(docs.get("roadmap_progress") or {}, docs.get("career_progress"))
    return Everything(docs=docs, jobs=jobs_state(conn, user_id).jobs, plan=plan)


def _join(parts: Iterable[Any], sep: str = "; ") -> str:
    return sep.join(str(p) for p in parts if p not in (None, "", []))


def _num(v: float) -> str:
    return f"{v:g}"


def _money(v: float | None, currency: str) -> str:
    return "" if v is None else f"{v:,.2f}".removesuffix(".00") + f" {currency}"


_CINEMA_KINDS = {"film": "film", "tv": "series", "cartoon": "cartoon", "animated_series": "animated series", "anime": "anime", "show": "TV show"}


def _title(t: CinemaTitle) -> Row:
    named = t.title or t.original_title
    seasons = ""
    if t.seasons and t.kind not in ("film", "cartoon"):
        seasons = f"watched {t.watched_seasons} of {t.seasons} seasons" if t.watched_seasons is not None else f"{t.seasons} seasons"
    text = _join([
        f"{named}{f' ({t.original_title})' if t.original_title and t.original_title != named else ''}{f', {t.year}' if t.year else ''}",
        _CINEMA_KINDS[t.kind],
        f"{t.status}{f' in {t.view_year}' if t.view_year else ''}",
        f"my score {_num(t.score)}/10" if t.score is not None else "",
        f"IMDb {_num(t.imdb_rating)}" if t.imdb_rating else "",
        seasons,
        f"next: {t.next_episode} {t.next_air_date}".replace("  ", " ") if t.next_air_date else "",
        ", ".join(t.genres[:4]),
        f"by {', '.join(t.directors[:2])}" if t.directors else "",
        f"{t.runtime} min" if t.runtime else "",
        "recommended by me" if t.recommended else "",
    ])
    details = _join([
        f"cast: {', '.join(t.actors)}" if t.actors else "",
        f"studios: {', '.join(t.studios)}" if t.studios else "",
        f"franchise: {t.collection_name}" if t.collection_name else "",
        "seen in a cinema" if t.in_cinema else "",
        f"about: {t.overview[:700]}" if t.overview else "",
        f"my notes: {t.notes[:1500]}" if t.notes else "",
    ])
    rank = t.score if t.score is not None else (t.imdb_rating or 0) / 100  # yours first, then the world's
    return Row(text, [named, t.original_title], t.status, _CINEMA_KINDS[t.kind], t.view_year, t.score, details, order=(-rank,))


def _films(e: Everything) -> list[Row]:
    return [_title(t) for t in CinemaData(items=e.doc("cinema_titles").get("items") or []).items]


def _book(b: LibraryItem) -> Row:
    named = b.title or b.original_title
    volumes = f"volumes read {b.volumes_read or 0}{f' of {b.volumes_total}' if b.volumes_total else ''}" if b.volumes_read or b.volumes_total else ""
    text = _join([
        f"{named}{f' ({b.original_title})' if b.original_title and b.original_title != named else ''}{f', {b.year}' if b.year else ''}",
        b.kind,
        f"by {', '.join(b.authors[:3])}" if b.authors else "",
        f"{b.status}{f', finished {b.finish_date}' if b.finish_date else ''}",
        f"my score {_num(b.score)}/5" if b.score is not None else "",
        volumes,
        f"{b.pages} pages" if b.pages else "",
        f"series: {b.series_name}" if b.series_name else "",
        ", ".join(b.genres[:4]),
        "recommended by me" if b.recommended else "",
    ])
    details = _join([
        f"publisher: {b.publisher}" if b.publisher else "",
        f"about: {b.description[:700]}" if b.description else "",
        f"my notes: {b.notes[:1500]}" if b.notes else "",
    ])
    year = int(b.finish_date[:4]) if re.match(r"\d{4}", b.finish_date) else None
    return Row(text, [named, b.original_title], b.status, b.kind, year, b.score, details, order=(-(b.score or 0),))


def _books(e: Everything) -> list[Row]:
    return [_book(b) for b in LibraryData(items=e.doc("library_items").get("items") or []).items]


def _tops(e: Everything) -> list[Row]:
    out = []
    for table in ("cinema_titles", "library_items"):
        doc = e.doc(table)
        titles = {i.get("id"): i.get("title") or i.get("original_title") for i in doc.get("items") or [] if isinstance(i, dict)}
        for raw in doc.get("lists") or []:
            top = CinemaList(**raw)
            entries = [f"{n}. {titles.get(x.title_id) or x.text}{f' ({x.note})' if x.note else ''}" for n, x in enumerate(top.entries, 1)]
            out.append(Row(f"{top.title}: {'; '.join(entries) or 'empty'}", [top.title]))
    return out


def _tasks(e: Everything) -> list[Row]:
    words = {"todo": "to do", "hold": "on hold", "in_progress": "in progress", "completed": "done"}
    out = []
    for t in TaskBoard(**e.doc("task_boards")).tasks:
        dates = _join([f"for {t.due}" if t.due else "", f"added {t.created_at[:10]}" if t.created_at else "", f"done {t.completed_at[:10]}" if t.completed_at else ""], ", ")
        year = int(t.completed_at[:4]) if re.match(r"\d{4}", t.completed_at) else None
        out.append(Row(_join([t.title, words[t.status], dates]), [t.title], words[t.status], year=year))
    return out


def _plans(e: Everything) -> list[Row]:
    out = []
    for y in sorted(Plans(**e.doc("plan_years")).years, key=lambda y: -y.year):
        for g in y.groups:
            for i in g.items:
                children = "; ".join(f"{c.text} ({'done' if c.done else 'open'})" for c in i.children)
                status = "done" if i.done else "open"
                text = f"{y.year}{f' / {g.title}' if g.title else ''}: {i.text} [{status}]{f' — {children}' if children else ''}"
                out.append(Row(text, [i.text], status, g.title, y.year))
    return out


def _improvements(e: Everything) -> list[Row]:
    words = {"todo": "to do", "in_progress": "in progress", "done": "done"}
    return [
        Row(
            f"{s.title} / {g.title}: {i.name} [{words[i.status]}{', in focus now' if i.focus else ''}]",
            [i.name], words[i.status], s.title,
            details=_join([i.details, f"my note: {i.note}" if i.note else ""]),
            order=(not i.focus, i.status != "in_progress"),
        )
        for s in Improvements(**e.doc("improvement_lists")).sections for g in s.groups for i in g.items
    ]


def _purchases(e: Everything) -> list[Row]:
    out = []
    for pl in Purchases(**e.doc("purchase_lists")).lists:
        for i in pl.items:
            status = "bought" if i.bought else "to buy"
            text = _join([
                f"{pl.title}: {i.title}", i.category, status,
                f"expected {_money(i.planned, i.currency)}" if i.planned is not None else "",
                f"paid {_money(i.paid, i.currency)}" if i.paid is not None else "",
                i.store,
            ])
            sums = {f"paid, {i.currency}": i.paid} if i.bought and i.paid else {f"expected, {i.currency}": i.planned} if not i.bought and i.planned else {}
            out.append(Row(text, [i.title], status, pl.title, details=i.note, sums=sums, order=(i.bought,)))
    return out


def _collecting(e: Everything) -> list[Row]:
    words = {"idea": "to decide", "collecting": "collecting", "done": "complete", "dropped": "decided against"}

    def one(category: str, p: Piece, parent: str = "") -> Row:
        wishes = "; ".join(f"{w.title}{f' {_money(w.price, w.currency)}' if w.price is not None else ''} ({'bought' if w.bought else 'to buy'})" for w in p.wishes)
        have = f"have {p.count or 0}{f' of {p.goal}' if p.goal else ''}" if p.count is not None or p.goal else ""
        return Row(
            _join([f"{category}: {f'{parent} / ' if parent else ''}{p.title}", words[p.status], have, f"to get: {wishes}" if wishes else ""]),
            [p.title], words[p.status], category, details=p.note,
        )

    out = []
    for c in Collection(**e.doc("collection_lists")).categories:
        for i in c.items:
            out.append(one(c.name, i))
            out += [one(c.name, ch, i.title) for ch in i.children]
    return out


def _places(e: Everything) -> list[Row]:
    doc = Places(**e.doc("places_lists"))
    out = []
    for c in doc.categories:
        for p in c.items:
            status = "visited" if p.visited else "want to go"
            where = _join([p.location, p.group], ", ")
            out.append(Row(
                _join([f"{c.title}: {p.name}{f' ({where})' if where else ''}", f"{status}{f' in {p.visited_year}' if p.visited_year else ''}"]),
                [p.name, p.wiki], status, c.title, p.visited_year, details=p.note,
            ))
    if doc.countries:
        out.append(Row(f"Countries I've been to ({len(doc.countries)}): {', '.join(doc.countries)}", ["countries"]))
    return out


def _games(e: Everything) -> list[Row]:
    return [
        Row(f"{g.title}{f', finished in {g.year}' if g.year else ''}", [g.title], "finished", year=g.year)
        for g in GameList(**e.doc("game_lists")).games
    ]


def _roadmaps(e: Everything) -> list[Row]:
    return [
        Row(
            p.line(with_day=True), [p.item.name], STATES[p.state], p.roadmap, int(p.day[:4]) if p.day else None,
            details=_join([p.item.hint, f"part of: {p.item.topic}" if p.item.topic else ""]),
        )
        for p in placed(e.plan, e.doc("roadmap_progress"))
    ]


def _career(e: Everything) -> list[Row]:
    saved = e.doc("career_progress")
    doc = CareerData(applications=saved.get("applications") or [], checks=saved.get("checks") or {}, notes=saved.get("notes") or {})
    out = []
    for a in sorted(doc.applications, key=lambda a: a.applied, reverse=True):
        status = a.closed or ("offer" if a.stage == "offer" else "open")
        text = _join([
            f"Application: {a.company}{f', {a.role}' if a.role else ''}", f"sent {a.applied} ({a.channel})",
            f"got to: {a.stage}", status, a.salary, f"wave {a.wave}" if a.wave else "",
            f"visa sponsorship: {a.sponsorship}" if a.sponsorship != "unknown" else "",
        ])
        out.append(Row(text, [a.company, a.role], status, "application", int(a.applied[:4]), details=a.notes))
    for w in e.plan.career_weeks:
        for i in w.items:
            status = "done" if doc.checks.get(i.id) else "open"
            out.append(Row(f"{w.label} ({w.from_day} to {w.to_day}): {i.text} [{status}]", [i.text], status, "weekly plan"))
    out += [Row(f"Interview story {k}: {v}", [k], "", "interview story") for k, v in doc.notes.items() if v.strip()]
    return out


def _jobs(e: Everything) -> list[Row]:
    out = []
    for j in e.jobs:
        text = _join([
            f"{j.title} at {j.company}", _join([j.location, j.country], ", "), j.status,
            f"match {j.match}%" if j.match is not None else "not assessed yet",
            f"relocation {j.relocation.replace('_', ' ')}" if j.relocation else "",
            {"english_ok": "English is enough", "local_required": "needs the local language"}.get(j.language or "", ""),
            "registered sponsor" if j.sponsor else "", f"found {j.first_seen[:10]}", "" if j.still_listed else "no longer listed",
        ])
        details = _join([j.summary, f"fits: {', '.join(j.strengths)}" if j.strengths else "", f"gaps: {', '.join(j.gaps)}" if j.gaps else "", j.url])
        out.append(Row(text, [j.title, j.company], j.status, j.role, details=details, order=(j.status == "hidden", -(j.match or 0))))
    return out


SECTIONS: dict[str, Callable[[Everything], list[Row]]] = {
    "films": _films,
    "books": _books,
    "top_lists": _tops,
    "tasks": _tasks,
    "plans": _plans,
    "roadmaps": _roadmaps,
    "career": _career,
    "vacancies": _jobs,
    "improvements": _improvements,
    "purchases": _purchases,
    "collecting": _collecting,
    "places": _places,
    "games": _games,
}


# ---- Search ----

def _norm(s: str) -> str:
    return re.sub(r"[^\w]+", " ", re.sub(r"[ʼ'’`]", "", s.casefold().replace("ё", "е"))).strip()


def _stem(word: str) -> str:
    """The word without its ending, so "Нолана" finds "Нолан" and "фантастичні" finds "фантастика"."""
    return word[: max(4, len(word) - 3)] if len(word) > 5 else word[:-1] if len(word) == 5 else word


def _matching(rows: list[Row], query: str) -> tuple[list[Row], str]:
    """The rows with every word of the query, looser when none has: word endings, then the closest names."""
    words = _norm(query).split()
    if not words:
        return rows, ""
    texts = [f" {_norm(f'{r.text} {r.details}')}" for r in rows]
    exact = [r for r, t in zip(rows, texts) if all(f" {w}" in t for w in words)]
    if exact:
        named = [r for r in exact if any(all(f" {w}" in f" {_norm(n)}" for w in words) for n in r.names)]
        # A title that matches comes before rows that only mention it in a description.
        return [*named, *(r for r in exact if not any(r is x for x in named))], ""
    loose = [r for r, t in zip(rows, texts) if all(f" {_stem(w)}" in t for w in words)]
    if loose:
        return loose, "Matched by word stems."
    by_name = {_norm(n): r for r in rows for n in r.names if n}
    close = [by_name[n] for n in get_close_matches(" ".join(words), by_name, n=5, cutoff=0.6)]
    if close:
        return close, "Nothing matches exactly; these have the closest names."
    return [], "Nothing matches. Names may be saved in Ukrainian or in English: try the other spelling or a single word."


def _summary(rows: list[Row]) -> dict[str, Any]:
    """Counts and sums over all the matching rows, also those that didn't fit in the answer."""
    out: dict[str, Any] = {"matched": len(rows)}
    for name in ("status", "kind", "year"):
        counts = Counter(str(v) for r in rows if (v := getattr(r, name)))
        if 1 < len(counts) <= 40:
            out[f"count_by_{name}"] = dict(sorted(counts.items(), key=lambda kv: -kv[1]))
    scores = [r.score for r in rows if r.score is not None]
    if scores:
        out["average_my_score"] = round(sum(scores) / len(scores), 2)
    sums: dict[str, float] = {}
    for r in rows:
        for k, v in r.sums.items():
            sums[k] = sums.get(k, 0) + v
    if sums:
        out["sums"] = {k: round(v, 2) for k, v in sums.items()}
        out["rows_with_a_price"] = sum(1 for r in rows if r.sums)  # the rest have none, so the sums leave them out
    return out


def look_up(e: Everything, section: str, query: str = "", status: str = "", kind: str = "", year: int | None = None) -> dict[str, Any]:
    if section == "all":
        if not query.strip():
            return {"error": "Searching everywhere needs a query."}
        found = {}
        for name in SECTIONS:
            rows, note = _matching(SECTIONS[name](e), query)
            if rows and not note:  # loose matches from thirteen sections would drown the real ones
                found[name] = {"matched": len(rows), "rows": [r.text for r in rows[:10]]}
        return found or {"note": "Nothing matches in any section. Try the other language's spelling, or one section."}
    if section not in SECTIONS:
        return {"error": f"No such section. Sections: {', '.join(SECTIONS)}, all."}

    rows = SECTIONS[section](e)
    out: dict[str, Any] = {"section": section, "saved_in_section": len(rows)}
    for name, want in (("status", status), ("kind", kind)):
        if want.strip():
            kept = [r for r in rows if _norm(want) in _norm(getattr(r, name))]
            if not kept:
                known = sorted({getattr(r, name) for r in rows} - {""})
                return {**out, "matched": 0, "note": f"No rows with {name} {want!r}. It can be: {', '.join(known) or 'nothing here'}."}
            rows = kept
    if year is not None:
        rows = [r for r in rows if r.year == year]
    rows, note = _matching(rows, query)
    if not query.strip():
        rows = sorted(rows, key=lambda r: r.order)
    out.update(_summary(rows))
    if note:
        out["note"] = note
    with_details = len(rows) <= _DETAILS_UP_TO
    shown, used = [], 0
    for r in rows:
        line = f"{r.text}; {r.details}" if with_details and r.details else r.text
        used += len(line)
        if used > _ANSWER_CHARS:
            out["not_shown"] = f"{len(rows) - len(shown)} more rows: narrow the search to see them. The counts include them."
            break
        shown.append(line)
    out["rows"] = shown
    return out


_COMMON_WORD = 25  # rows with a word from the question: more, and it's a common word that says nothing
_MENTIONED = 40


def mentioned(e: Everything, question: str) -> dict[str, list[str]]:
    """Rows from any section that share a telling word with the question ("Formula", "Nolan"), found before the model
    is asked: a small one often answers from what it has instead of looking up what it hasn't."""
    stems = {_stem(w) for w in _norm(question).split() if len(w) > 3}
    rows = [(name, r, f" {_norm(r.text)}") for name, read in SECTIONS.items() for r in read(e)]
    hits: dict[int, int] = {}
    for stem in stems:
        found = [i for i, (_, _, text) in enumerate(rows) if f" {stem}" in text]
        if len(found) <= _COMMON_WORD:
            for i in found:
                hits[i] = hits.get(i, 0) + 1
    out: dict[str, list[str]] = {}
    for i in sorted(hits, key=lambda i: -hits[i])[:_MENTIONED]:
        out.setdefault(rows[i][0], []).append(rows[i][1].text)
    return out


# ---- What every question gets ----

def overview(e: Everything, today: date) -> dict[str, Any]:
    """What is open now in every section, and how much each holds, so the model knows where to look."""
    rows = {name: read(e) for name, read in SECTIONS.items()}

    def pick(section: str, *statuses: str) -> list[str]:
        return [r.text for r in sorted(rows[section], key=lambda r: r.order) if r.status in statuses]

    titles = CinemaData(items=e.doc("cinema_titles").get("items") or []).items
    soon = sorted((t for t in titles if t.next_air_date and 0 <= _days(today, t.next_air_date) <= 30 and t.status != "dropped"), key=lambda t: t.next_air_date)
    done_lately = [r.text for r, t in zip(rows["tasks"], TaskBoard(**e.doc("task_boards")).tasks) if t.completed_at and 0 <= -_days(today, t.completed_at[:10]) <= 7]
    return {
        "tasks_in_progress": pick("tasks", "in progress"),
        "tasks_to_do": pick("tasks", "to do"),
        "tasks_on_hold": pick("tasks", "on hold"),
        "tasks_done_in_the_last_week": done_lately,
        "goals_of_the_year": [r.text for r in rows["plans"] if r.year in (today.year, today.year + 1)],
        "improvements_in_progress": pick("improvements", "in progress"),
        "watching_now": pick("films", "watching"),
        "episodes_and_premieres_in_the_next_30_days": [f"{t.next_air_date}: {t.title or t.original_title} {t.next_episode}".strip() for t in soon],
        "watchlist_best_rated_first": pick("films", "planned")[:_WATCHLIST],
        "reading_now": pick("books", "reading"),
        "to_buy": pick("purchases", "to buy"),
        "to_buy_totals": _summary([r for r in rows["purchases"] if r.status == "to buy"]),
        "job_applications_open": [r.text for r in rows["career"] if r.kind == "application" and r.status in ("open", "offer")],
        "what_each_section_holds": {
            name: {"rows": len(rs), **({"by_status": dict(counts)} if len(counts := Counter(r.status for r in rs if r.status)) > 1 else {})}
            for name, rs in rows.items()
        },
    }


def _days(today: date, iso: str) -> int:
    try:
        return (date.fromisoformat(iso[:10]) - today).days
    except ValueError:
        return -10_000
