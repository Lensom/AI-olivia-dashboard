"""What there is to do on a day, for the assistant: the roadmaps' items due, the job search's week, habits.

The roadmaps, the career plan and the habits are written in the frontend (front/src/features/life), and the server keeps
only their progress. So the page sends what they say with each question (`PlanPayload`), and here it is joined with the
progress as saved now: an item ticked a second ago counts as done. The joining follows the pages: an item moved in the
calendar is on its new day, and one that sums up another roadmap is done when those items are (`withFollows` in
roadmaps/types.ts)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Annotated, Any

from pydantic import BaseModel, Field, StringConstraints

Key = Annotated[str, StringConstraints(max_length=60)]
Text = Annotated[str, StringConstraints(max_length=1000)]
Day = Annotated[str, StringConstraints(pattern=r"^(\d{4}-\d{2}-\d{2})?$")]

_NEXT_DAYS = 14
_MAX_OVERDUE = 40
_WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
STATES = ("not started", "in progress", "done")


class Follows(BaseModel):
    slug: Key
    ids: list[Key] = Field(default_factory=list, max_length=300)
    need: int | None = Field(default=None, ge=1)  # how many make it done; all when absent


class RoadmapItem(BaseModel):
    roadmap: Key  # the roadmap's slug
    id: Key
    name: Text
    hint: Text = ""
    topic: Text = ""
    area: Text = ""
    day: Day = ""  # as planned; one moved by hand has its own in the progress document
    must: bool = True
    follows: Follows | None = None


class Habit(BaseModel):
    id: Key
    name: Text
    from_day: Day
    to_day: Day
    days: list[int] = Field(default_factory=list, max_length=7)  # weekdays it has a turn on, 0 is Monday
    day_name: Text = ""  # what one turn is


class CareerItem(BaseModel):
    id: Key
    text: Text
    day: Day = ""  # the day the calendar has it on, if any


class CareerWeek(BaseModel):
    label: Text
    goal: Text = ""
    from_day: Day
    to_day: Day
    applications: Text = ""  # how many to send each week, as the plan writes it ("8–10")
    items: list[CareerItem] = Field(default_factory=list, max_length=60)


class PlanPayload(BaseModel):
    roadmaps: dict[Key, Text] = Field(default_factory=dict, max_length=30)  # slug → its name
    items: list[RoadmapItem] = Field(default_factory=list, max_length=2000)
    habits: list[Habit] = Field(default_factory=list, max_length=100)
    workouts: list[Text] = Field(default_factory=list, max_length=20)  # the next two weeks', each starting with its day
    career_goal: Text = ""
    career_rhythm: list[Text] = Field(default_factory=list, max_length=20)  # what every week and day of it asks for
    career_weeks: list[CareerWeek] = Field(default_factory=list, max_length=60)


@dataclass
class Planned:
    item: RoadmapItem
    roadmap: str
    day: str
    state: int  # 0 not started, 1 in progress, 2 done

    def line(self, *, with_day: bool = False, with_hint: bool = False) -> str:
        parts = [f"{self.day}: " if with_day and self.day else "", self.item.name]
        if with_hint and self.item.hint:
            parts.append(f" ({self.item.hint})")
        tags = [self.roadmap, self.item.area, "" if self.item.must else "optional", STATES[self.state]]
        return "".join(parts) + " [" + ", ".join(dict.fromkeys(t for t in tags if t)) + "]"


def _dict(v: Any) -> dict[str, Any]:
    return v if isinstance(v, dict) else {}


def placed(plan: PlanPayload, progress_doc: dict[str, Any]) -> list[Planned]:
    """Every roadmap item on its day with its state, in day order; ones without a day come last."""
    progress, days = _dict(progress_doc.get("progress")), _dict(progress_doc.get("days"))

    def state(slug: str, item_id: str) -> int:
        v = _dict(progress.get(slug)).get(item_id)
        return v if v in (1, 2) else 0

    out = []
    for i in plan.items:
        if i.follows:
            states = [state(i.follows.slug, x) for x in i.follows.ids]
            s = 2 if states and states.count(2) >= (i.follows.need or len(states)) else 1 if any(states) else 0
        else:
            s = state(i.roadmap, i.id)
        moved = _dict(days.get(i.roadmap)).get(i.id)
        out.append(Planned(item=i, roadmap=plan.roadmaps.get(i.roadmap, i.roadmap), day=moved or i.day, state=s))
    return sorted(out, key=lambda p: p.day or "9999")


def career_week(plan: PlanPayload, career: dict[str, Any], today: date) -> dict[str, Any] | None:
    """The job search's week that is on, or the next one to start; None once the plan is over."""
    now = today.isoformat()
    week = next((w for w in plan.career_weeks if now <= w.to_day), None)
    if week is None:
        return None
    checks = _dict(career.get("checks"))
    monday = today - timedelta(days=today.weekday())
    sent = sum(1 for a in career.get("applications") or [] if monday.isoformat() <= str(_dict(a).get("applied", "")) <= now)
    return {
        "goal_of_the_search": plan.career_goal,
        "week": f"{week.label}, {week.from_day} to {week.to_day}",
        "status": "on now" if week.from_day <= now else f"hasn't started: begins {week.from_day}",
        "goal": week.goal,
        "applications_to_send_a_week": week.applications,
        "applications_sent_since_monday": sent,
        "still_to_do": [f"{i.text} (for {i.day})" if i.day else i.text for i in week.items if not checks.get(i.id)],
        "done": [i.text for i in week.items if checks.get(i.id)],
        "rhythm": plan.career_rhythm,
    }


def _habits(plan: PlanPayload, weeks: dict[str, Any], ticks: dict[str, Any], today: date) -> dict[str, Any]:
    now = today.isoformat()
    running = [h for h in plan.habits if h.from_day <= now <= h.to_day]
    reviewed = max((s for s, marks in weeks.items() if s <= now and _dict(marks)), default=None)
    names = {h.id: h.name for h in plan.habits}
    out: dict[str, Any] = {
        "kept_all_along_now": [h.name for h in running],
        "to_do_today": [f"{h.day_name} [{'done' if ticks.get(f'{h.id}-{now}') == 2 else 'open'}]" for h in running if today.weekday() in h.days],
    }
    if not running:
        coming = sorted((h for h in plan.habits if h.from_day > now), key=lambda h: h.from_day)
        out["starting_next"] = [f"{h.from_day}: {h.name}" for h in coming[:8]]
    if reviewed:
        out["last_sunday_review"] = {
            "sunday": reviewed,
            **{names.get(k, k): "kept" if v else "missed" for k, v in _dict(weeks[reviewed]).items()},
        }
    if running and today.weekday() == 6:
        marked = _dict(weeks.get(now))
        out["to_mark_in_todays_review"] = [h.name for h in running if h.id not in marked]
    return out


def day_view(plan: PlanPayload, roadmaps: dict[str, Any], career: dict[str, Any], today: date) -> dict[str, Any]:
    """The day worked out in code, so the model only has to tell it: what is due, left behind and next."""
    now = today.isoformat()
    until = (today + timedelta(days=_NEXT_DAYS)).isoformat()
    items = [p for p in placed(plan, roadmaps) if p.day]
    # A done workout is kept among Sport's ticks by its day (workoutId in roadmaps/training.ts).
    ticks = _dict(_dict(roadmaps.get("progress")).get("sport"))
    workouts = [f"{w} [done]" if ticks.get(f"wo-{w[:10]}") == 2 else w for w in plan.workouts]
    overdue = [p for p in items if p.day < now and p.state != 2]
    coming = [p for p in items if now < p.day <= until and p.state != 2]
    if not coming:  # a quiet fortnight: at least say when something starts
        after = [p for p in items if p.day > until and p.state != 2]
        coming = [p for p in after if p.day == after[0].day]
    return {
        "date": now,
        "weekday": _WEEKDAYS[today.weekday()],
        "roadmap_items_planned_for_today": [p.line(with_hint=True) for p in items if p.day == now],
        "workout_today": next((w for w in workouts if w.startswith(now)), None),
        "workouts_coming": [w for w in workouts if not w.startswith(now)],
        "roadmap_items_left_from_earlier_days": {
            "count": len(overdue),
            "latest": [p.line(with_day=True) for p in overdue[-_MAX_OVERDUE:]],
        },
        "roadmap_items_coming_next": [p.line(with_day=True) for p in coming],
        "habits": _habits(plan, _dict(roadmaps.get("weeks")), _dict(_dict(roadmaps.get("progress")).get("rhythm")), today),
        "job_search": career_week(plan, career, today),
    }
