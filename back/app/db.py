from __future__ import annotations

import hashlib
import logging
import socket
import sys
import threading
import time
from collections.abc import Callable

from psycopg import Connection, errors
from psycopg_pool import ConnectionPool

_log = logging.getLogger(__name__)

# Seconds a query may wait for the server to acknowledge it before the socket is declared dead.
DEAD_SOCKET_SECONDS = 5
# Seconds without any request after which the pool's idle connections are assumed dead and replaced.
IDLE_DRAIN_SECONDS = 60
# Windows' option for it (ws2ipdef.h); Python's socket module doesn't name it.
_TCP_MAXRT = 5


def cap_retransmissions(conn: Connection) -> None:
    """On Windows, makes a query on a dead connection fail in seconds instead of about a minute.

    `tcp_user_timeout` does this on Linux, but Windows ignores it, and keepalives don't help while a query waits for
    its answer. Windows then retransmits for about 60 s before giving up, so after the laptop slept or Wi-Fi changed
    every request that drew a dead connection hung a minute: the menu never loaded and the pages stayed empty.
    """
    if sys.platform != "win32":
        return
    sock = socket.socket(fileno=conn.pgconn.socket)
    try:
        sock.setsockopt(socket.IPPROTO_TCP, _TCP_MAXRT, DEAD_SOCKET_SECONDS)
    except OSError as e:
        _log.warning("Couldn't cap retransmissions on a database connection: %s", e)
    finally:
        sock.detach()  # the socket belongs to libpq: don't close it


def create_pool(database_url: str) -> ConnectionPool:
    # Neon uses Postgres; SSL is typically required and included in the URL.
    # Neon closes idle connections (compute suspends): check each one before handing it out and
    # retire idle ones early, so a request never gets a dead connection.
    pool: ConnectionPool
    sweeping = threading.Lock()

    def sweep() -> None:
        try:
            pool.check()
        finally:
            sweeping.release()

    def check(conn: Connection) -> None:
        try:
            ConnectionPool.check_connection(conn)
        except Exception:
            # Connections die together (sleep, network change, Neon suspending): when one fails, the idle ones beside
            # it are likely dead too. Check them all in the background so the next requests don't each draw one.
            if sweeping.acquire(blocking=False):
                threading.Thread(target=sweep, name="pool-sweep", daemon=True).start()
            raise

    pool = ConnectionPool(
        conninfo=database_url,
        min_size=1,
        max_size=10,
        open=True,
        timeout=5,
        check=check,
        configure=cap_retransmissions,
        max_idle=240,
        # A connection whose network quietly died (the laptop slept, Wi-Fi changed, Neon suspended) would otherwise
        # hang a request until the page gives up after a minute: fail it in seconds so the next try gets a fresh one.
        # tcp_user_timeout works on Linux (Vercel); on Windows `cap_retransmissions` does its job.
        kwargs={
            "connect_timeout": 10,
            "keepalives": 1,
            "keepalives_idle": 10,
            "keepalives_interval": 3,
            "keepalives_count": 3,
            "tcp_user_timeout": DEAD_SOCKET_SECONDS * 1000,
        },
    )
    return pool


class IdleDrain:
    """Replaces the pool's connections when a request comes after a long quiet spell.

    On Vercel the function is frozen between visits, and a laptop sleeps: the connections in the pool then point at
    sockets that died meanwhile, and the pool's own threads, frozen too, never noticed. Every request of the page that
    opens next drew one and hung on it until the network gave up, so the page stayed on its skeletons until a reload.
    After a quiet spell no idle connection is trusted: they are closed without a round trip and fresh ones are opened.
    """

    def __init__(self, idle_seconds: float = IDLE_DRAIN_SECONDS, clock: Callable[[], float] = time.time) -> None:
        # Wall-clock time, not monotonic: a frozen machine's monotonic clock may not move while it sleeps.
        self._idle_seconds = idle_seconds
        self._clock = clock
        self._last = clock()
        self._lock = threading.Lock()

    def touch(self) -> bool:
        """Notes activity now; True if it's the first after a quiet spell, so the pool must be drained."""
        now = self._clock()
        with self._lock:
            quiet = now - self._last > self._idle_seconds
            self._last = now
        return quiet


def init_db(pool: ConnectionPool) -> None:
    """Brings the tables up to date, doing the work only when the schema below has changed since the last start.

    Every cold start on Vercel used to run all of it, and a page's requests start several instances at once. The
    `ALTER TABLE ... IF NOT EXISTS` lines lock their table exclusively even when there is nothing to add, until the
    whole run commits, so the instances queued behind each other and every read of those tables waited: the menu and
    the first page took 20 s and more. Now a start whose schema is already in place costs one small query.
    """
    version = schema_version()
    with pool.connection() as conn:
        if _stored_version(conn) == version:
            return
        # Instances starting together take turns: the first applies the schema, the others find it done.
        conn.execute("SELECT pg_advisory_xact_lock(%s)", (_SCHEMA_LOCK,))
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_version (id INT PRIMARY KEY, version TEXT NOT NULL, "
            "applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
        )
        if _stored_version(conn) != version:
            _create_schema(conn)
            conn.execute(
                "INSERT INTO schema_version (id, version) VALUES (1, %s) "
                "ON CONFLICT (id) DO UPDATE SET version = EXCLUDED.version, applied_at = NOW()",
                (version,),
            )
        conn.commit()


# Any fixed number, the same in every instance: the advisory lock that makes schema updates take turns.
_SCHEMA_LOCK = 7_402_011


class _Recorder:
    """Stands in for a connection to collect the schema's statements without running them."""

    def __init__(self) -> None:
        self.statements: list[str] = []

    def execute(self, sql: str, params: object = None) -> None:
        self.statements.append(" ".join(sql.split()))


def schema_version() -> str:
    """A fingerprint of every statement in `_create_schema`: editing the schema changes it, so nobody bumps a number."""
    recorder = _Recorder()
    _create_schema(recorder)  # type: ignore[arg-type]
    return hashlib.sha256("\n".join(recorder.statements).encode()).hexdigest()[:16]


def _stored_version(conn: Connection) -> str | None:
    try:
        with conn.transaction():
            row = conn.execute("SELECT version FROM schema_version WHERE id = 1").fetchone()
    except errors.UndefinedTable:
        return None
    return row[0] if row else None


def _create_schema(conn: Connection) -> None:
    """Every table and column the app uses. Additive only (there are no migrations): old documents must still load."""
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id BIGSERIAL PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Slow public answers of other services (app/cache.py), shared by every server instance. Nobody's own data.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS api_cache (
            key TEXT PRIMARY KEY,
            value JSONB NOT NULL,
            stored_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Failed logins per hashed email or address, for the limits in app/auth/limits.py.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS login_failures (
            key TEXT PRIMARY KEY,
            failures INT NOT NULL,
            window_start TIMESTAMPTZ NOT NULL
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS categories (
            id BIGSERIAL PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            slug TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE(user_id, slug)
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS subcategories (
            id BIGSERIAL PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            category_id BIGINT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            slug TEXT NOT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE(category_id, slug)
        );
        """
    )
    conn.execute(
        "ALTER TABLE subcategories ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0"
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_metrics (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            div_yield_percent TEXT NOT NULL DEFAULT '—',
            beta TEXT NOT NULL DEFAULT '—',
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_holdings (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            holdings JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_capital_entries (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            entries JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_notes (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            notes TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_activities (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            activities JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_picking (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            rows JSONB NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_refills (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            rows JSONB NOT NULL DEFAULT '[]'::jsonb,
            operating_expenses_usd TEXT NOT NULL DEFAULT '',
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_broker (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Fees paid outside the broker (deposit services, card currency exchange) that the broker never sees,
    # added to the broker's own fees in operating expenses.
    conn.execute("ALTER TABLE investing_refills ADD COLUMN IF NOT EXISTS external_fees_usd TEXT NOT NULL DEFAULT ''")
    # The same fees one by one (date, amount, note); external_fees_usd is kept as their sum.
    conn.execute("ALTER TABLE investing_refills ADD COLUMN IF NOT EXISTS external_fees JSONB NOT NULL DEFAULT '[]'::jsonb")
    # Hand-kept investing data saved before switching a section to the broker's API (Freedom24),
    # one row per table snapshot, so nothing typed by hand is ever lost.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_manual_archive (
            id BIGSERIAL PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            kind TEXT NOT NULL,
            data JSONB NOT NULL,
            source_updated_at TIMESTAMPTZ,
            archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS cinema_titles (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS library_items (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS life_pages (
            id TEXT PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            parent_id TEXT REFERENCES life_pages(id) ON DELETE CASCADE,
            title TEXT NOT NULL DEFAULT '',
            icon TEXT NOT NULL DEFAULT '',
            kind TEXT NOT NULL DEFAULT 'doc',
            content JSONB,
            sort_order INT NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS life_pages_user_parent ON life_pages(user_id, parent_id)")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS game_lists (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Life → Career (app/career/router.py): progress through the roadmap, item id → in progress / done.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS career_progress (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Life → Collecting (app/collection/router.py): categories, lines with a status, and what to buy, as one document.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS collection_lists (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Life → Purchases (app/purchases/router.py): lists of things to buy and bought, each in its own currency.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS purchase_lists (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Life → Plans (app/plans/router.py): a checklist of goals per year.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS plan_years (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Life → Roadmaps (app/roadmaps/router.py): progress of the roadmaps written in the frontend.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS roadmap_progress (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Life → Improvements (app/improvements/router.py): habits and goals by area of life, as one document.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS improvement_lists (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Life → Must visit (app/places/router.py): places and events, been there or planned, as one document.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS places_lists (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Life → Jobs (app/jobs/router.py): your CV's text and last refresh; the vacancies found, with your status.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS job_search_profiles (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            cv_text TEXT,
            cv_name TEXT,
            cv_updated_at TIMESTAMPTZ,
            last_refresh_at TIMESTAMPTZ,
            sources JSONB NOT NULL DEFAULT '[]'::jsonb
        );
        """
    )
    # When you last looked at the vacancies (what's "new"), and the language your assessments are written in,
    # so the daily run (GET /life/jobs/cron) writes them the same way.
    conn.execute("ALTER TABLE job_search_profiles ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ")
    conn.execute("ALTER TABLE job_search_profiles ADD COLUMN IF NOT EXISTS lang TEXT")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS job_search_jobs (
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            id TEXT NOT NULL,
            data JSONB NOT NULL,
            status TEXT NOT NULL DEFAULT 'new',
            first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            assessed_at TIMESTAMPTZ,
            PRIMARY KEY (user_id, id)
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS task_boards (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_total (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_crypto (
            user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    # Backup (app/backup/router.py): earlier versions of each section's document, kept by keep_history in
    # app/documents.py before a save replaces them. `doc` is the section's table; `saved_at` is when that version
    # was saved, `kept_at` when it was copied here.
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS document_history (
            id BIGSERIAL PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            doc TEXT NOT NULL,
            data JSONB NOT NULL,
            saved_at TIMESTAMPTZ,
            kept_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS document_history_user_doc ON document_history(user_id, doc, id)")
    # Latest Gemini analysis per ticker (app/investing/analysis.py).
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS investing_ai_analyses (
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            ticker TEXT NOT NULL,
            data JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (user_id, ticker)
        );
        """
    )
