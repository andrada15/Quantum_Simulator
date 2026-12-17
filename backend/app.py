"""Backend for the Quantum Simulator web app.

Optional accounts let a user save Python/JSON code files. Run from this folder with:

    uvicorn app:app --port 8000

Environment variables:
    QS_DB_PATH          SQLite database path (default: backend/data/app.db)
    QS_SECURE_COOKIES   set to "1" to mark the session cookie Secure (use behind HTTPS)
"""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import sqlite3
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel

# --------------------------------------------------------------------------- config

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BASE_DIR / "data" / "app.db"

COOKIE_NAME = "qs_session"
SESSION_DAYS = 30

USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")
PASSWORD_MIN, PASSWORD_MAX = 8, 128

FILENAME_RE = re.compile(r"^[A-Za-z0-9_. -]{1,100}$")
MAX_FILE_BYTES = 1024 * 1024  # 1 MB of UTF-8 content
MAX_FILES_PER_USER = 200
# Raw request-body cap. JSON escaping can inflate 1 MB of content several times,
# so this is larger than MAX_FILE_BYTES; the content itself is checked separately.
MAX_REQUEST_BYTES = 8 * 1024 * 1024

LOGIN_MAX_FAILURES = 10
LOGIN_WINDOW_SECONDS = 15 * 60

SCRYPT_N, SCRYPT_R, SCRYPT_P, SCRYPT_DKLEN = 2**14, 8, 1, 64

WRONG_CREDENTIALS = "Wrong username or password."
NOT_SIGNED_IN = "You need to sign in first."


def db_path() -> Path:
    return Path(os.environ.get("QS_DB_PATH") or DEFAULT_DB_PATH)


def secure_cookies() -> bool:
    return os.environ.get("QS_SECURE_COOKIES") == "1"


# --------------------------------------------------------------------------- database

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_salt BLOB NOT NULL,
    password_hash BLOB NOT NULL,
    created_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS files (
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    content    TEXT NOT NULL,
    size       INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, name)
);
"""


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(db_path(), timeout=10, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = connect()
    try:
        conn.execute("PRAGMA journal_mode = WAL")
        conn.executescript(SCHEMA)
    finally:
        conn.close()


def get_db() -> Iterator[sqlite3.Connection]:
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


@contextmanager
def transaction(conn: sqlite3.Connection) -> Iterator[None]:
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    else:
        conn.execute("COMMIT")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")


# --------------------------------------------------------------------------- passwords

def hash_password(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )


# Used to spend the same time on unknown usernames as on real ones.
_DUMMY_SALT = secrets.token_bytes(16)
_DUMMY_HASH = hash_password("dummy-password-for-timing", _DUMMY_SALT)


# --------------------------------------------------------------------------- login rate limit

class LoginLimiter:
    """In-memory count of failed logins per (lower-cased) username."""

    def __init__(self, max_failures: int, window_seconds: float) -> None:
        self.max_failures = max_failures
        self.window = window_seconds
        self._failures: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        q = self._failures[key]
        while q and now - q[0] > self.window:
            q.popleft()
        return q

    def is_blocked(self, key: str) -> bool:
        with self._lock:
            q = self._prune(key, time.monotonic())
            if not q:
                self._failures.pop(key, None)
            return len(q) >= self.max_failures

    def record_failure(self, key: str) -> None:
        with self._lock:
            now = time.monotonic()
            self._prune(key, now).append(now)

    def reset(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._failures.clear()
            else:
                self._failures.pop(key, None)


login_limiter = LoginLimiter(LOGIN_MAX_FAILURES, LOGIN_WINDOW_SECONDS)


# --------------------------------------------------------------------------- sessions

def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def start_session(conn: sqlite3.Connection, response: Response, user_id: int) -> None:
    token = secrets.token_urlsafe(32)
    expires = time.time() + SESSION_DAYS * 86400
    with transaction(conn):
        conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (time.time(),))
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (_token_hash(token), user_id, expires),
        )
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=SESSION_DAYS * 86400,
        path="/",
        httponly=True,
        samesite="lax",
        secure=secure_cookies(),
    )


def clear_cookie(response: Response) -> None:
    response.delete_cookie(
        COOKIE_NAME, path="/", httponly=True, samesite="lax", secure=secure_cookies()
    )


def current_user(request: Request, conn: sqlite3.Connection = Depends(get_db)) -> sqlite3.Row:
    token = request.cookies.get(COOKIE_NAME)
    if not token or len(token) > 200:
        raise HTTPException(401, NOT_SIGNED_IN)
    th = _token_hash(token)
    row = conn.execute(
        "SELECT u.id, u.username, s.expires_at FROM sessions s "
        "JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
        (th,),
    ).fetchone()
    if row is None:
        raise HTTPException(401, NOT_SIGNED_IN)
    if row["expires_at"] <= time.time():
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (th,))
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    return row


# --------------------------------------------------------------------------- validation

class Credentials(BaseModel):
    username: str
    password: str


class FileBody(BaseModel):
    content: str


def validate_username(username: str) -> None:
    if not (3 <= len(username) <= 32):
        raise HTTPException(422, "Username must be between 3 and 32 characters long.")
    if not USERNAME_RE.fullmatch(username):
        raise HTTPException(
            422,
            "Username may only contain letters, digits, underscores (_), dots (.) and hyphens (-).",
        )


def validate_password(password: str) -> None:
    if not (PASSWORD_MIN <= len(password) <= PASSWORD_MAX):
        raise HTTPException(
            422, f"Password must be between {PASSWORD_MIN} and {PASSWORD_MAX} characters long."
        )


def validate_filename(name: str) -> None:
    if not (1 <= len(name) <= 100):
        raise HTTPException(422, "File name must be between 1 and 100 characters long.")
    if not FILENAME_RE.fullmatch(name):
        raise HTTPException(
            422,
            "File name may only contain letters, digits, spaces, underscores (_), "
            "dots (.) and hyphens (-).",
        )
    if name.startswith("."):
        raise HTTPException(422, "File name must not start with a dot.")
    if ".." in name:
        raise HTTPException(422, 'File name must not contain "..".')
    if not (name.endswith(".py") or name.endswith(".json")):
        raise HTTPException(422, "File name must end in .py or .json.")


# --------------------------------------------------------------------------- app

@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="Quantum Simulator backend", lifespan=lifespan, docs_url=None, redoc_url=None)


class BodySizeLimit:
    """Reject request bodies over MAX_REQUEST_BYTES before they are parsed."""

    def __init__(self, inner: Any, max_bytes: int) -> None:
        self.inner = inner
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in ("POST", "PUT", "PATCH"):
            return await self.inner(scope, receive, send)

        too_big = JSONResponse({"detail": "The request is too large."}, status_code=413)
        for key, value in scope.get("headers", []):
            if key == b"content-length":
                try:
                    if int(value) > self.max_bytes:
                        return await too_big(scope, receive, send)
                except ValueError:
                    return await JSONResponse(
                        {"detail": "Invalid Content-Length header."}, status_code=400
                    )(scope, receive, send)

        chunks: list[bytes] = []
        total = 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body = message.get("body", b"")
            total += len(body)
            if total > self.max_bytes:
                return await too_big(scope, receive, send)
            chunks.append(body)
            if not message.get("more_body", False):
                break

        replayed = False

        async def replay():
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": b"".join(chunks), "more_body": False}
            return await receive()

        return await self.inner(scope, replay, send)


app.add_middleware(BodySizeLimit, max_bytes=MAX_REQUEST_BYTES)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("Cache-Control", "no-store")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError):
    """Turn FastAPI's structured validation errors into one plain-English message."""
    errors = exc.errors()
    message = "Invalid request."
    if errors:
        err = errors[0]
        loc = [str(p) for p in err.get("loc", ()) if p != "body"]
        field = loc[0] if loc else None
        etype = err.get("type", "")
        if etype == "json_invalid":
            message = "The request body is not valid JSON."
        elif etype == "missing" and field:
            message = f'The field "{field}" is required.'
        elif etype == "missing":
            message = "A JSON request body is required."
        elif etype.startswith("string") and field:
            message = f'The field "{field}" must be a string.'
        elif etype == "model_attributes_type":
            message = "The request body must be a JSON object."
        elif field:
            message = f'The field "{field}" is invalid.'
    return JSONResponse({"detail": message}, status_code=422)


# ---- health

@app.get("/api/health")
def health():
    return {"ok": True}


# ---- auth

@app.post("/api/auth/register", status_code=201)
def register(body: Credentials, response: Response, conn: sqlite3.Connection = Depends(get_db)):
    validate_username(body.username)
    validate_password(body.password)
    salt = secrets.token_bytes(16)
    pw_hash = hash_password(body.password, salt)
    try:
        with transaction(conn):
            cur = conn.execute(
                "INSERT INTO users (username, password_salt, password_hash, created_at) "
                "VALUES (?, ?, ?, ?)",
                (body.username, salt, pw_hash, now_iso()),
            )
    except sqlite3.IntegrityError:
        raise HTTPException(409, "That username is already taken.")
    start_session(conn, response, cur.lastrowid)
    return {"username": body.username}


@app.post("/api/auth/login")
def login(body: Credentials, response: Response, conn: sqlite3.Connection = Depends(get_db)):
    key = body.username.lower()[:64]
    if login_limiter.is_blocked(key):
        raise HTTPException(
            429, "Too many failed sign-in attempts. Please wait 15 minutes and try again."
        )

    row = None
    if USERNAME_RE.fullmatch(body.username) and len(body.password) <= PASSWORD_MAX:
        row = conn.execute(
            "SELECT id, username, password_salt, password_hash FROM users WHERE username = ?",
            (body.username,),
        ).fetchone()

    if row is not None:
        ok = hmac.compare_digest(hash_password(body.password, row["password_salt"]),
                                 row["password_hash"])
    else:
        hmac.compare_digest(hash_password(body.password[:PASSWORD_MAX], _DUMMY_SALT), _DUMMY_HASH)
        ok = False

    if not ok:
        login_limiter.record_failure(key)
        raise HTTPException(401, WRONG_CREDENTIALS)

    login_limiter.reset(key)
    start_session(conn, response, row["id"])
    return {"username": row["username"]}


@app.post("/api/auth/logout", status_code=204)
def logout(request: Request, conn: sqlite3.Connection = Depends(get_db)):
    token = request.cookies.get(COOKIE_NAME)
    if token:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))
    response = Response(status_code=204)
    clear_cookie(response)
    return response


@app.get("/api/auth/me")
def me(user: sqlite3.Row = Depends(current_user)):
    return {"username": user["username"]}


# ---- files

@app.get("/api/files")
def list_files(user: sqlite3.Row = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    rows = conn.execute(
        "SELECT name, size, updated_at FROM files WHERE user_id = ? "
        "ORDER BY updated_at DESC, name ASC",
        (user["id"],),
    ).fetchall()
    return [{"name": r["name"], "size": r["size"], "updated_at": r["updated_at"]} for r in rows]


@app.get("/api/files/{name:path}")
def read_file(name: str, user: sqlite3.Row = Depends(current_user),
              conn: sqlite3.Connection = Depends(get_db)):
    validate_filename(name)
    row = conn.execute(
        "SELECT name, content, updated_at FROM files WHERE user_id = ? AND name = ?",
        (user["id"], name),
    ).fetchone()
    if row is None:
        raise HTTPException(404, "File not found.")
    return {"name": row["name"], "content": row["content"], "updated_at": row["updated_at"]}


@app.put("/api/files/{name:path}")
def write_file(name: str, body: FileBody, user: sqlite3.Row = Depends(current_user),
               conn: sqlite3.Connection = Depends(get_db)):
    validate_filename(name)
    size = len(body.content.encode("utf-8"))
    if size > MAX_FILE_BYTES:
        raise HTTPException(413, "File is too large. The maximum size is 1 MB.")
    updated_at = now_iso()
    with transaction(conn):
        exists = conn.execute(
            "SELECT 1 FROM files WHERE user_id = ? AND name = ?", (user["id"], name)
        ).fetchone()
        if not exists:
            (count,) = conn.execute(
                "SELECT COUNT(*) FROM files WHERE user_id = ?", (user["id"],)
            ).fetchone()
            if count >= MAX_FILES_PER_USER:
                raise HTTPException(
                    409,
                    f"You have reached the limit of {MAX_FILES_PER_USER} saved files. "
                    "Delete some files before saving new ones.",
                )
        conn.execute(
            "INSERT INTO files (user_id, name, content, size, updated_at) VALUES (?, ?, ?, ?, ?) "
            "ON CONFLICT (user_id, name) DO UPDATE SET "
            "content = excluded.content, size = excluded.size, updated_at = excluded.updated_at",
            (user["id"], name, body.content, size, updated_at),
        )
    return {"name": name, "size": size, "updated_at": updated_at}


@app.delete("/api/files/{name:path}", status_code=204)
def delete_file(name: str, user: sqlite3.Row = Depends(current_user),
                conn: sqlite3.Connection = Depends(get_db)):
    validate_filename(name)
    cur = conn.execute("DELETE FROM files WHERE user_id = ? AND name = ?", (user["id"], name))
    if cur.rowcount == 0:
        raise HTTPException(404, "File not found.")
    return Response(status_code=204)
