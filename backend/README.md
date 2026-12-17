# Quantum Simulator backend

A small FastAPI + SQLite service that adds optional accounts to the Quantum Simulator
web app. A signed-in user can save, load, list and delete their own `.py` / `.json`
code files. The simulator itself works without signing in.

## Run it

From this `backend/` folder:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app:app --port 8000
```

The database is created at `backend/data/app.db` on startup.

Environment variables:

| Variable            | Default            | Meaning                                              |
|---------------------|--------------------|------------------------------------------------------|
| `QS_DB_PATH`        | `data/app.db`      | Path of the SQLite database file                     |
| `QS_SECURE_COOKIES` | off                | Set to `1` to mark the session cookie `Secure` (HTTPS) |

Run the tests:

```bash
.venv/bin/python -m pytest -q
```

## How the frontend reaches it

The React/Vite frontend (`../frontend`) calls `/api/...` on its own origin, and the Vite
dev server proxies `/api` to `http://localhost:8000`. Because requests are same-origin,
the session cookie works without any CORS setup. Start this server, then the Vite dev
server.

## Endpoints

All bodies are JSON. Errors are `{"detail": "<plain-English message>"}`.

| Method & path                | Body                       | Success                                         | Errors |
|------------------------------|----------------------------|-------------------------------------------------|--------|
| `GET /api/health`            |                            | 200 `{"ok": true}`                              | |
| `POST /api/auth/register`    | `{"username", "password"}` | 201 `{"username"}` and session cookie           | 409 taken, 422 invalid |
| `POST /api/auth/login`       | `{"username", "password"}` | 200 `{"username"}` and session cookie           | 401 wrong credentials, 429 too many failures |
| `POST /api/auth/logout`      |                            | 204, session deleted and cookie cleared          | |
| `GET /api/auth/me`           |                            | 200 `{"username"}`                              | 401 |
| `GET /api/files`             |                            | 200 `[{"name", "size", "updated_at"}]`, newest first | 401 |
| `GET /api/files/{name}`      |                            | 200 `{"name", "content", "updated_at"}`         | 401, 404, 422 bad name |
| `PUT /api/files/{name}`      | `{"content"}`              | 200 `{"name", "size", "updated_at"}` (create or overwrite) | 401, 409 file limit, 413 too large, 422 |
| `DELETE /api/files/{name}`   |                            | 204                                             | 401, 404, 422 |

Rules:

- Username: 3–32 characters, letters, digits, `_`, `.`, `-`; unique ignoring case.
- Password: 8–128 characters.
- File name: 1–100 characters, letters, digits, space, `_`, `.`, `-`; must end in `.py`
  or `.json`; no leading dot; no `..`. Names in URLs must be URL-encoded
  (e.g. `encodeURIComponent(name)`).
- File content: at most 1 MB (UTF-8 bytes). At most 200 files per user.
- `size` is in bytes; `updated_at` is an ISO 8601 UTC timestamp (e.g. `2026-12-17T10:15:30.123456Z`).

## Security notes

- Passwords are hashed with scrypt (n=2^14, r=8, p=1, 64-byte key) and a random 16-byte
  salt per user; comparison uses `hmac.compare_digest`.
- Session tokens are random (`secrets.token_urlsafe(32)`); only their SHA-256 hash is
  stored. Sessions last 30 days and are deleted on logout. The `qs_session` cookie is
  `HttpOnly`, `SameSite=Lax`, `Path=/`.
- After 10 failed logins for a username within 15 minutes, login returns 429
  (in memory, so it resets when the server restarts).
- Every SQL query is parameterized; each user can only access their own files.
