import os, tempfile

os.environ["SOMNIA_DATA"] = tempfile.mkdtemp()
os.environ["DEMO"] = "0"
os.environ.pop("DATABASE_URL", None)
from fastapi.testclient import TestClient
from backend.main import app, DB, Dream, User, Version, extract, engine


def account(c, name):
    c.headers.update({"x-somnia": "1"})
    assert (
        c.post(
            "/auth", json=dict(name=name, password="Example password.", register=True)
        ).status_code
        == 200
    )


def test_flow():
    with TestClient(app) as a, TestClient(app) as b, TestClient(app) as guest:
        account(a, "alice")
        account(b, "bravo")

        def worlds(c):
            return c.get("/worlds").json()

        body = dict(
            text="My SECRET floating train station over the ocean, with a red door and a clock."
        )
        one = a.post("/dreams", json=body).json()
        assert one["visibility"] == "private" and "clock" in one["features"]["objects"]
        with DB() as db:
            assert "SECRET" not in db.get(Dream, one["id"]).data
        url = "/dreams/" + one["id"]
        assert b.delete(url).status_code == 404
        two = b.post(
            "/dreams",
            json=dict(
                text="A floating railway station with a clock, red door and ocean.",
                visibility="anonymous",
            ),
        ).json()
        assert not worlds(b) and not b.get("/journal").json()["matches"]
        assert a.patch(url, json=dict(**body, visibility="anonymous")).is_success
        w = worlds(a)[0]
        assert w == worlds(b)[0] and not worlds(guest) and w["count"] == 2
        assert "SECRET" not in b.get("/journal").text
        m = a.get("/journal").json()["matches"][0]
        assert "station" in m["shared"] and m["score"] >= 65
        path = "/experiment/" + m["id"]
        answer = dict(consent=True, answers=["private answer"] * len(m["questions"]))
        assert a.post(path, json=answer).is_success
        assert (
            a.post(path, json=answer).status_code == 409
            and "private answer" not in b.get("/journal").text
        )
        assert (
            b.post(path, json=answer).is_success
            and a.get("/journal").json()["matches"][0]["other"]
        )

        def connect(c):
            return c.websocket_connect(
                "/live/" + w["id"], headers={"origin": "http://localhost:3000"}
            )

        with connect(a) as s, connect(b) as t:
            for ws in [s, t]:
                assert ws.receive_json()["type"] == "welcome"
                ws.receive_json()
                ws.receive_json()
            s.send_json(dict(type="position", pos=[0, 1.65, 8.9]))
            assert t.receive_json()["pos"][2] == 8.9
            t.send_json(dict(type="position", pos=[0, 1.65, 8.8]))
            s.receive_json()
            assert s.receive_json()["pos"][2] == 8.8
            s.send_json(dict(type="note", text="a bell"))
            assert s.receive_json()["text"] == "a bell"
        with connect(a) as s:
            assert s.receive_json()["notes"][0]["text"] == "a bell"
        assert worlds(b)[0]["seed"] == w["seed"]
        assert a.patch(url, json=body).is_success
        assert not worlds(b) and not b.get("/journal").json()["matches"]
        with DB() as db:
            assert not db.query(Version).count()
        assert a.delete(url).is_success and b.delete("/account").is_success
        assert b.get("/journal").status_code == 401


def test_supported():
    f, _ = extract("Una estación sobre el mar")
    assert f["environment"]["type"] == "station" and f["environment"]["weather"] is None


def test_public_evolution():
    with TestClient(app) as a, TestClient(app) as b, TestClient(app) as c, TestClient(
        app
    ) as visitor:
        for client, name in [(a, "alpha"), (b, "beta"), (c, "gamma")]:
            account(client, name)

        def submit(client, text):
            return client.post("/dreams", json=dict(visibility="public", text=text))

        one = "An abandoned train station over the ocean with a broken clock."
        two = "An abandoned station over the ocean with a red door."
        assert submit(a, one).is_success
        assert submit(a, one).status_code == 409
        assert not visitor.get("/worlds").json()
        second = submit(b, two).json()
        w = visitor.get("/worlds").json()[0]
        assert "red door" not in w["traits"]
        assert submit(c, two + " I was waiting.").is_success
        updated = visitor.get("/worlds").json()[0]
        assert updated["seed"] == w["seed"] and "red door" in updated["traits"]
        assert len(updated["history"]) == 2 and updated["count"] == 3
        assert b.delete("/dreams/" + second["id"]).is_success
        clean = visitor.get("/worlds").json()[0]
        assert "red door" not in str(clean) and clean["count"] == 2
        assert visitor.post("/dreams", json={"text": "x"}).status_code == 403
        for client in (a, b, c):
            assert client.delete("/account").is_success
