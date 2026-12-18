"""The app's own log lines (`olivia.*`): slow requests, outside sources that failed, the daily cron's outcome.

Market data, Finviz, job boards and the broker are allowed to fail: the page shows "—" and carries on. That used to
leave nothing behind, so a dash couldn't be traced to Yahoo being down, a block or a timeout. `source_failed` names
the source and the reason, at most once a minute per source, so an outage during a 30-ticker refresh is one line,
not thirty. Only the source's name and the kind of failure are logged: never a URL (some carry keys) or user data.
"""

from __future__ import annotations

import logging
import sys
import threading
import time
from urllib.error import HTTPError, URLError

_root = logging.getLogger("olivia")
if not _root.handlers:
    _handler = logging.StreamHandler(sys.stderr)
    _handler.setFormatter(logging.Formatter("%(levelname)s %(name)s: %(message)s"))
    _root.addHandler(_handler)
    _root.setLevel(logging.INFO)
    _root.propagate = False

sources_log = logging.getLogger("olivia.sources")

THROTTLE_SECONDS = 60.0
_lock = threading.Lock()
# source → (when it was last logged, failures not logged since)
_last: dict[str, tuple[float, int]] = {}


def reason(exc: BaseException | str) -> str:
    """A short, URL-free description of why a request failed."""
    if isinstance(exc, str):
        return exc
    if isinstance(exc, HTTPError):
        return f"HTTP {exc.code}"
    if isinstance(exc, TimeoutError):
        return "timed out"
    if isinstance(exc, URLError):
        inner = exc.reason
        return "timed out" if isinstance(inner, TimeoutError) else f"unreachable ({type(inner).__name__})"
    return type(exc).__name__


def source_failed(source: str, exc: BaseException | str, *, now: float | None = None) -> bool:
    """Logs that `source` failed and why, unless it was logged in the last minute. Returns whether it logged."""
    now = time.monotonic() if now is None else now
    with _lock:
        last, skipped = _last.get(source, (-THROTTLE_SECONDS, 0))
        if now - last < THROTTLE_SECONDS:
            _last[source] = (last, skipped + 1)
            return False
        _last[source] = (now, 0)
    more = f" (and {skipped} more since)" if skipped else ""
    sources_log.warning("%s failed: %s%s", source, reason(exc), more)
    return True
