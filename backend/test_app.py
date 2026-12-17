import sqlite3
import time

import pytest
from fastapi.testclient import TestClient

import app as backend


@pytest.fixture()
def db_file(tmp_path, monkeypatch):
    path = tmp_path / "test.db"
    monkeypatch.setenv("QS_DB_PATH", str(path))
    monkeypatch.delenv("QS_SECURE_COOKIES", raising=False)
    backend.login_limiter.reset()
    return path


@pytest.fixture()
def make_client(db_file):
    clients = []

    def factory():
        c = TestClient(backend.app)
        c.__enter__()
        clients.append(c)
        return c

    yield factory
    for c in clients:
        c.__exit__(None, None, None)


@pytest.fixture()
def client(make_client):
    return make_client()


def register(c, username="alice", password="correct horse"):
    return c.post("/api/auth/register", json={"username": username, "password": password})


# --------------------------------------------------------------------------- health

def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"ok": True}


# --------------------------------------------------------------------------- auth flow

def test_register_login_me_logout_flow(client, db_file):
    r = register(client)
    assert r.status_code == 201
    assert r.json() == {"username": "alice"}
    set_cookie = r.headers["set-cookie"]
    assert "qs_session=" in set_cookie
    assert "HttpOnly" in set_cookie
    assert "samesite=lax" in set_cookie.lower()
    assert "Path=/" in set_cookie
    assert "Secure" not in set_cookie

    # Registration starts a session.
    assert client.get("/api/auth/me").json() == {"username": "alice"}

    token = client.cookies.get("qs_session")
    r = client.post("/api/auth/logout")
    assert r.status_code == 204
    assert client.get("/api/auth/me").status_code == 401

    # Session is gone server-side: replaying the old token fails.
    client.cookies.set("qs_session", token)
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.clear()

    r = client.post("/api/auth/login", json={"username": "alice", "password": "correct horse"})
    assert r.status_code == 200
    assert r.json() == {"username": "alice"}
    assert client.get("/api/auth/me").json() == {"username": "alice"}


def test_session_token_stored_only_as_hash(client, db_file):
    register(client)
    token = client.cookies.get("qs_session")
    conn = sqlite3.connect(db_file)
    hashes = [row[0] for row in conn.execute("SELECT token_hash FROM sessions")]
    conn.close()
    assert token not in hashes
    import hashlib
    assert hashlib.sha256(token.encode()).hexdigest() in hashes


def test_password_not_stored_in_plaintext(client, db_file):
    register(client, password="supersecret123")
    conn = sqlite3.connect(db_file)
    row = conn.execute("SELECT * FROM users").fetchone()
    conn.close()
    assert all(b"supersecret123" not in (v if isinstance(v, bytes) else str(v).encode()) for v in row)


def test_me_requires_session(client):
    r = client.get("/api/auth/me")
    assert r.status_code == 401
    assert isinstance(r.json()["detail"], str)


def test_expired_session_rejected(client, db_file):
    register(client)
    conn = sqlite3.connect(db_file)
    conn.execute("UPDATE sessions SET expires_at = ?", (time.time() - 1,))
    conn.commit()
    conn.close()
    assert client.get("/api/auth/me").status_code == 401


def test_secure_cookie_env(client, monkeypatch):
    monkeypatch.setenv("QS_SECURE_COOKIES", "1")
    r = register(client)
    assert "Secure" in r.headers["set-cookie"]


def test_login_username_case_insensitive(client):
    register(client, username="Alice")
    client.cookies.clear()
    r = client.post("/api/auth/login", json={"username": "aLiCe", "password": "correct horse"})
    assert r.status_code == 200
    assert r.json() == {"username": "Alice"}


# --------------------------------------------------------------------------- duplicates / bad password

def test_duplicate_username(client):
    assert register(client, username="bob").status_code == 201
    r = register(client, username="bob")
    assert r.status_code == 409
    assert isinstance(r.json()["detail"], str)
    # Case-insensitive.
    assert register(client, username="BOB").status_code == 409


def test_wrong_password_and_unknown_user_same_message(client):
    register(client)
    client.cookies.clear()
    r1 = client.post("/api/auth/login", json={"username": "alice", "password": "wrong password"})
    r2 = client.post("/api/auth/login", json={"username": "nobody", "password": "whatever123"})
    assert r1.status_code == r2.status_code == 401
    assert r1.json() == r2.json() == {"detail": "Wrong username or password."}
    assert "qs_session" not in client.cookies


def test_login_brute_force_lockout(client):
    register(client)
    client.cookies.clear()
    for _ in range(10):
        r = client.post("/api/auth/login", json={"username": "alice", "password": "nope nope"})
        assert r.status_code == 401
    r = client.post("/api/auth/login", json={"username": "alice", "password": "correct horse"})
    assert r.status_code == 429
    assert "try again" in r.json()["detail"].lower()
    # Other usernames are unaffected.
    register(client, username="carol")
    client.cookies.clear()
    r = client.post("/api/auth/login", json={"username": "carol", "password": "correct horse"})
    assert r.status_code == 200


# --------------------------------------------------------------------------- validation

@pytest.mark.parametrize(
    "username,password",
    [
        ("ab", "longenough"),            # too short
        ("a" * 33, "longenough"),        # too long
        ("bad name", "longenough"),      # space
        ("bad/name", "longenough"),      # slash
        ("émile", "longenough"),         # non-ASCII
        ("goodname", "short"),           # password too short
        ("goodname", "x" * 129),         # password too long
    ],
)
def test_register_validation(client, username, password):
    r = register(client, username=username, password=password)
    assert r.status_code == 422
    assert isinstance(r.json()["detail"], str) and r.json()["detail"]


@pytest.mark.parametrize(
    "body",
    [{}, {"username": "alice"}, {"username": 123, "password": "longenough"}, []],
)
def test_register_malformed_body(client, body):
    r = client.post("/api/auth/register", json=body)
    assert r.status_code == 422
    assert isinstance(r.json()["detail"], str)


def test_invalid_json(client):
    r = client.post(
        "/api/auth/register", content=b"{not json", headers={"content-type": "application/json"}
    )
    assert r.status_code == 422
    assert isinstance(r.json()["detail"], str)


def test_register_boundaries_accepted(client):
    assert register(client, username="a.b", password="x" * 8).status_code == 201
    assert register(client, username="A_b-c." + "z" * 26, password="x" * 128).status_code == 201


# --------------------------------------------------------------------------- files

def test_files_require_sign_in(client):
    assert client.get("/api/files").status_code == 401
    assert client.get("/api/files/a.py").status_code == 401
    assert client.put("/api/files/a.py", json={"content": "x"}).status_code == 401
    assert client.delete("/api/files/a.py").status_code == 401


def test_file_crud(client):
    register(client)
    assert client.get("/api/files").json() == []

    r = client.put("/api/files/bell state.py", json={"content": "print('hi')\n"})
    assert r.status_code == 200
    body = r.json()
    assert body["name"] == "bell state.py"
    assert body["size"] == len("print('hi')\n")
    assert body["updated_at"]

    time.sleep(0.01)
    r = client.put("/api/files/circuit.json", json={"content": '{"gates": []}'})
    assert r.status_code == 200

    listing = client.get("/api/files").json()
    assert [f["name"] for f in listing] == ["circuit.json", "bell state.py"]
    assert set(listing[0]) == {"name", "size", "updated_at"}

    r = client.get("/api/files/bell state.py")
    assert r.status_code == 200
    assert r.json()["content"] == "print('hi')\n"
    assert set(r.json()) == {"name", "content", "updated_at"}

    # Overwrite moves it to the top and updates size.
    time.sleep(0.01)
    r = client.put("/api/files/bell state.py", json={"content": "ü"})
    assert r.json()["size"] == 2  # UTF-8 bytes
    listing = client.get("/api/files").json()
    assert [f["name"] for f in listing] == ["bell state.py", "circuit.json"]
    assert client.get("/api/files/bell state.py").json()["content"] == "ü"

    assert client.delete("/api/files/bell state.py").status_code == 204
    assert client.get("/api/files/bell state.py").status_code == 404
    assert client.delete("/api/files/bell state.py").status_code == 404
    assert [f["name"] for f in client.get("/api/files").json()] == ["circuit.json"]


def test_missing_file_404(client):
    register(client)
    r = client.get("/api/files/nothing.py")
    assert r.status_code == 404
    assert isinstance(r.json()["detail"], str)


def test_put_requires_string_content(client):
    register(client)
    assert client.put("/api/files/a.py", json={}).status_code == 422
    assert client.put("/api/files/a.py", json={"content": 5}).status_code == 422


@pytest.mark.parametrize(
    "path",
    [
        "/api/files/..%2Fx.py",          # encoded path traversal
        "/api/files/%2E%2E%2Fx.py",
        "/api/files/sub%2Fx.py",
        "/api/files/..%5Cx.py",          # backslash
        "/api/files/a..py",
        "/api/files/..py",
        "/api/files/.hidden.py",
        "/api/files/script.txt",
        "/api/files/script",
        "/api/files/py",
        "/api/files/bad%00name.py",       # NUL byte
        "/api/files/semi;colon.py",
        "/api/files/" + "a" * 98 + ".py",  # 101 chars
    ],
)
def test_filename_validation(client, path):
    register(client)
    for method in ("get", "put", "delete"):
        kwargs = {"json": {"content": "x"}} if method == "put" else {}
        r = getattr(client, method)(path, **kwargs)
        assert r.status_code == 422, (method, path, r.status_code, r.text)
        assert isinstance(r.json()["detail"], str)


def test_unencoded_traversal_does_not_escape(client):
    register(client)
    # httpx normalises "../" so this targets a different route; it must not succeed.
    r = client.put("/api/files/../x.py", json={"content": "x"})
    assert r.status_code in (404, 405, 422)
    assert client.get("/api/files").json() == []


def test_filename_boundaries_accepted(client):
    register(client)
    name = "a" * 97 + ".py"  # exactly 100 chars
    assert client.put(f"/api/files/{name}", json={"content": ""}).status_code == 200
    assert client.put("/api/files/my-file_v1.2 final.json", json={"content": "{}"}).status_code == 200


def test_size_limit(client):
    register(client)
    exactly = "a" * (1024 * 1024)
    assert client.put("/api/files/big.py", json={"content": exactly}).status_code == 200
    r = client.put("/api/files/big2.py", json={"content": exactly + "a"})
    assert r.status_code == 413
    assert isinstance(r.json()["detail"], str)
    # Multi-byte characters count as bytes.
    r = client.put("/api/files/big3.py", json={"content": "é" * (512 * 1024 + 1)})
    assert r.status_code == 413


def test_huge_raw_body_rejected(client):
    register(client)
    r = client.put(
        "/api/files/huge.py",
        content=b'{"content": "' + b"a" * (9 * 1024 * 1024) + b'"}',
        headers={"content-type": "application/json"},
    )
    assert r.status_code == 413


def test_file_count_limit(client, monkeypatch):
    monkeypatch.setattr(backend, "MAX_FILES_PER_USER", 3)
    register(client)
    for i in range(3):
        assert client.put(f"/api/files/f{i}.py", json={"content": ""}).status_code == 200
    r = client.put("/api/files/f3.py", json={"content": ""})
    assert r.status_code == 409
    assert "limit" in r.json()["detail"]
    # Overwriting an existing file is still allowed.
    assert client.put("/api/files/f0.py", json={"content": "x"}).status_code == 200


def test_file_count_limit_default_is_200():
    assert backend.MAX_FILES_PER_USER == 200


def test_users_cannot_see_each_others_files(make_client):
    a = make_client()
    b = make_client()
    register(a, username="alice")
    register(b, username="bob")

    assert a.put("/api/files/secret.py", json={"content": "alice's secret"}).status_code == 200

    assert b.get("/api/files").json() == []
    assert b.get("/api/files/secret.py").status_code == 404
    assert b.delete("/api/files/secret.py").status_code == 404

    # Bob can have his own file with the same name without touching Alice's.
    assert b.put("/api/files/secret.py", json={"content": "bob's"}).status_code == 200
    assert a.get("/api/files/secret.py").json()["content"] == "alice's secret"
    assert b.get("/api/files/secret.py").json()["content"] == "bob's"
    assert [f["name"] for f in a.get("/api/files").json()] == ["secret.py"]
