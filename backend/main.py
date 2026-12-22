from contextlib import asynccontextmanager
from typing import Literal
from threading import RLock
import re, math, asyncio
from collections import deque
from fastapi import (
    FastAPI,
    Request,
    Response as HTTPResponse,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
    Depends,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from pydantic import BaseModel, Field, ConfigDict
from .universe import *
from .analysis import ENV, MODEL

origins = os.getenv(
    "SOMNIA_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
).split(",")
secure = os.getenv("SECURE_COOKIES") == "1"
lock = RLock()
ph = PasswordHasher()
limits = defaultdict(deque)


@asynccontextmanager
async def startup(app):
    Base.metadata.create_all(engine)
    if os.getenv("DEMO", "1") == "1":
        with DB() as db:
            seed(db)
    yield


app = FastAPI(title="Somnia", lifespan=startup)


@app.middleware("http")
async def guard(req: Request, call_next):
    if req.method not in ["GET", "OPTIONS"]:
        if (
            req.headers.get("origin", origins[0]) not in origins
            or req.headers.get("x-somnia") != "1"
        ):
            return JSONResponse({"detail": "Invalid origin"}, 403)
        if int(req.headers.get("content-length", "0")) > (
            6000000 if req.url.path == "/transcribe" else 80000
        ):
            return JSONResponse({"detail": "Too large"}, 413)
        login = req.url.path == "/auth"
        times = limits[(req.client.host, login)]
        now = time.monotonic()
        while times and now - times[0] > 60:
            times.popleft()
        if len(times) >= (15 if login else 90):
            return JSONResponse({"detail": "Try again in one minute"}, 429)
        times.append(now)
    result = await call_next(req)
    result.headers["Cache-Control"] = "no-store"
    return result


app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "PATCH"],
    allow_headers=["X-Somnia", "content-type"],
)


def transaction():
    with DB() as db:
        yield db


def identify(db, token):
    s = db.get(Session, digest(token or ""))
    return db.get(User, s.owner) if s and s.expires > time.time() else None


def me(req: Request, db=Depends(transaction)):
    user = identify(db, req.cookies.get("sid"))
    if not user:
        raise HTTPException(401, "Sign in to continue")
    return user


def owned(db, user, id):
    d = db.get(Dream, id)
    if not d or d.owner != user.id:
        raise HTTPException(404, "Dream unavailable")
    return d


class Identity(BaseModel):
    name: str = Field(pattern=r"^[a-zA-Z0-9_]{3,30}$")
    password: str = Field(min_length=10, max_length=128)
    signup: bool = Field(False, alias="register")


@app.post("/auth")
def auth(body: Identity, response: HTTPResponse, db=Depends(transaction)):
    with lock:
        name = body.name.lower()
        u = db.query(User).filter_by(name=name).first()
        if body.signup:
            if u:
                raise HTTPException(409, "This alias is taken")
            u = User(name=name, password=ph.hash(body.password))
            db.add(u)
            db.flush()
        else:
            try:
                if not u or u.demo or not ph.verify(u.password, body.password):
                    raise HTTPException(401, "Invalid credentials")
            except VerificationError:
                raise HTTPException(401, "Invalid credentials")
        token = secrets.token_urlsafe(36)
        db.add(Session(id=digest(token), owner=u.id, expires=time.time() + 604800))
        db.commit()
        response.set_cookie(
            "sid",
            token,
            max_age=604800,
            httponly=True,
            secure=secure,
            samesite="strict",
        )
        return {"name": name}


@app.post("/logout")
def logout(req: Request, response: HTTPResponse, db=Depends(transaction)):
    db.query(Session).filter_by(id=digest(req.cookies.get("sid", ""))).delete()
    db.commit()
    response.delete_cookie("sid")


class Meta(BaseModel):
    date: str = Field("", max_length=10)
    lucidity: int = Field(3, ge=0, le=5)
    intensity: int = Field(3, ge=0, le=5)
    clarity: int = Field(3, ge=0, le=5)
    recurring: bool = False
    nightmare: bool = False
    perspective: Literal["first", "third", "unknown"] = "unknown"
    minutes: int = Field(0, ge=0, le=1440)
    layout: list[int] = Field(default_factory=list, max_length=100)


class Entry(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    text: str = Field(min_length=1, max_length=6000)
    visibility: Literal["private", "anonymous", "public"] = "private"
    meta: Meta = Meta()
    omit: list[str] = Field(default_factory=list, max_length=200)


@app.post("/dreams")
@app.patch("/dreams/{id}")
def save(body: Entry, id: str | None = None, u=Depends(me), db=Depends(transaction)):
    f, v = extract(body.text, body.meta.recurring, body.omit)
    with lock:
        d = owned(db, u, id) if id else Dream(owner=u.id)
        before = d.visibility
        seen = (
            read(d.data)["seen"]
            if id
            else [w.world for w in db.query(Visit).filter_by(owner=u.id)]
        )
        if body.visibility != "private":
            for other in db.query(Dream).filter(
                Dream.owner == u.id, Dream.visibility != "private"
            ):
                if (
                    other.id != id
                    and read(other.data)["text"].casefold() == body.text.casefold()
                ):
                    raise HTTPException(
                        409, "This account already contributed that entry"
                    )
        changed = (
            id
            and read(d.data)["text"] != body.text
            or id
            and read(d.data)["omit"] != body.omit
        )
        d.visibility = body.visibility
        store_dream(
            db,
            d,
            dict(
                text=body.text, meta=body.meta.model_dump(), omit=body.omit, seen=seen
            ),
            f,
            v,
        )
        if before in ("anonymous", "public") or d.visibility != "private":
            rebuild(
                db,
                purge=(
                    [d.id]
                    if changed
                    or d.visibility == "private"
                    or before == "public"
                    and d.visibility != "public"
                    else []
                ),
            )
        db.commit()
        return unpack(db, d)


@app.delete("/dreams/{id}")
def delete(id: str, u=Depends(me), db=Depends(transaction)):
    with lock:
        d = owned(db, u, id)
        d.visibility = "private"
        rebuild(db, purge=[id])
        db.delete(d)
        db.commit()


@app.delete("/account")
def forget(response: HTTPResponse, u=Depends(me), db=Depends(transaction)):
    with lock:
        dreams = db.query(Dream).filter_by(owner=u.id).all()
        for d in dreams:
            d.visibility = "private"
        rebuild(db, purge=[d.id for d in dreams])
        db.delete(u)
        db.commit()
        response.delete_cookie("sid")


QUESTIONS = [
    "What could you hear, if anything?",
    "What, if anything, was moving?",
    "What did you notice about the light?",
    "What could you feel underfoot?",
    "What could you smell, if anything?",
    "What, if anything, was written?",
]


def questions(m):
    shared = set(read(m.data)["shared"])
    keys = ["sounds", "events", "lighting", "terrain", None, None]
    return [
        q for q, k in zip(QUESTIONS, keys) if not k or not shared.intersection(PAT[k])
    ]


def pair(db, u, id):
    m = db.get(Match, id)
    if not m or u.id not in (db.get(Dream, m.a).owner, db.get(Dream, m.b).owner):
        raise HTTPException(404, "No comparison")
    return m


def clean(s):
    s = re.sub(r"\S+@\S+|https?://\S+|(?:\d[ .+-]?){7,}", "[redacted]", s.strip())
    if re.search(r"(?i)\b(kill yourself|doxx|kys)\b", s):
        return "[removed]"
    return s[:240]


class Answers(BaseModel):
    answers: list[str]
    consent: Literal[True]


@app.post("/experiment/{id}")
def answer(id: str, body: Answers, u=Depends(me), db=Depends(transaction)):
    with lock:
        m = pair(db, u, id)
        if read(m.data)["score"] < 65 or len(body.answers) != len(questions(m)):
            raise HTTPException(422, "Ineligible answers")
        if db.query(Response).filter_by(match=id, owner=u.id).first():
            raise HTTPException(409, "Already locked")
        db.add(
            Response(
                owner=u.id,
                match=id,
                data=seal(
                    dict(
                        questions=questions(m),
                        answers=[clean(t) or "Unknown" for t in body.answers],
                        at=time.time(),
                        consent=True,
                    )
                ),
            )
        )
        db.commit()


@app.get("/session")
def session(req: Request, db=Depends(transaction)):
    u = identify(db, req.cookies.get("sid"))
    if not u:
        return None
    return {**journal(u, db), "whisper": bool(os.getenv("WHISPER_MODEL"))}


@app.get("/journal")
def journal(u=Depends(me), db=Depends(transaction)):
    ds = db.query(Dream).filter_by(owner=u.id).order_by(Dream.created.desc()).all()
    ids = [d.id for d in ds]
    matches = []
    for m in db.query(Match).filter(Match.a.in_(ids) | Match.b.in_(ids)):
        mine, other = (m.a, m.b) if m.a in ids else (m.b, m.a)
        o = db.get(Dream, other)
        responses = {
            r.owner: read(r.data) for r in db.query(Response).filter_by(match=m.id)
        }
        result = read(m.data)
        locked = responses.get(u.id)
        revealed = locked and len(responses) == 2
        if not revealed and result["score"] >= 65:
            result.pop("different", None)
        matches.append(
            dict(
                id=m.id,
                dream=mine,
                world=m.world,
                **result,
                questions=questions(m),
                locked=locked,
                other=responses.get(o.owner) if revealed else None,
                date=o.created if o.visibility == "public" else None
            )
        )
    return dict(
        name=u.name,
        dreams=[unpack(db, d) for d in ds],
        matches=sorted(matches, key=lambda m: -m["score"]),
        bookmarks=[b.world for b in db.query(Bookmark).filter_by(owner=u.id)],
        fragments=[read(r.data) for r in db.query(Fragment).filter_by(owner=u.id)],
    )


@app.get("/export")
def export(u=Depends(me), db=Depends(transaction)):
    result = journal(u, db)
    result.update(
        consents=[
            dict(dream=c.dream, at=c.at, choice=c.choice)
            for c in db.query(Consent).join(Dream).filter(Dream.owner == u.id)
        ],
        notes=[
            dict(world=n.world, **read(n.data))
            for n in db.query(Note).filter_by(owner=u.id)
        ],
        visits=[
            dict(world=v.world, at=v.created)
            for v in db.query(Visit).filter_by(owner=u.id)
        ],
    )
    return JSONResponse(
        result, headers={"Content-Disposition": "attachment; filename=somnia.json"}
    )


@app.get("/worlds")
def worlds(req: Request, db=Depends(transaction)):
    u = identify(db, req.cookies.get("sid"))
    out = []
    for w in db.query(World):
        members = db.query(Dream).join(Member).filter(Member.world == w.id).all()
        public = [d for d in members if d.visibility == "public"]
        if len({d.owner for d in public}) < 2 and not any(
            u and d.owner == u.id for d in members
        ):
            continue
        scene = Scene.model_validate(read(w.data)).model_dump()
        # Never expose an anonymous-only trait in a mixed public room to visitors.
        if len(public) != len(members) and not any(
            u and d.owner == u.id for d in members
        ):
            continue
        versions = [
            dict(**Scene.model_validate(read(v.data)).model_dump(), at=v.created)
            for v in db.query(Version).filter_by(world=w.id).order_by(Version.created)
        ]
        out.append(
            dict(
                **scene,
                history=versions,
                stars=[
                    dict(
                        id=d.id,
                        at=d.created,
                        traits=(
                            sorted(labels(read(db.get(Feature, d.id).data)))
                            if w.demo
                            else scene["traits"]
                        ),
                    )
                    for d in public
                ]
            )
        )
    return sorted(out, key=lambda w: (w["demo"], w["name"]))


def accessible(db, u, id):
    w = db.get(World, id)
    if not w:
        return False
    if w.demo:
        return True
    members = db.query(Dream).join(Member).filter(Member.world == id).all()
    return (
        any(d.owner == u.id for d in members)
        or bool(members)
        and all(d.visibility == "public" for d in members)
    )


@app.post("/bookmark/{id}")
def bookmark(id: str, u=Depends(me), db=Depends(transaction)):
    if not accessible(db, u, id):
        raise HTTPException(404)
    b = db.query(Bookmark).filter_by(owner=u.id, world=id).first()
    if b:
        db.delete(b)
    else:
        db.add(Bookmark(owner=u.id, world=id))
    db.commit()


@app.get("/research")
def stats(db=Depends(transaction)):
    return dict(
        locations=db.query(World).filter_by(demo=0).count(),
        synthetic=db.query(User).filter_by(demo=1).count(),
        contributions=db.query(Dream)
        .join(User)
        .filter(User.demo == 0, Dream.visibility != "private")
        .count(),
    )


class Piece(BaseModel):
    text: str = Field(min_length=1, max_length=400)
    choice: int | None = Field(None, ge=0, le=2)


@app.post("/fragments")
def fragments(body: Piece, u=Depends(me), db=Depends(transaction)):
    f, _ = extract(body.text)
    matches = []
    for w in db.query(World):
        scene = read(w.data)
        overlap = labels(f) & set(scene["traits"])
        if overlap and accessible(db, u, w.id):
            matches.append((len(overlap), scene))
    matches.sort(key=lambda v: -v[0])
    options = []
    for i, phrase in enumerate(
        [
            "At low tide, a distant bell echoes through",
            "Beyond a silver curtain of rain lies",
            "As the stars go out, you return to",
        ]
    ):
        s = matches[i % len(matches)][1] if matches else None
        options.append(
            phrase
            + " "
            + (
                s["name"]
                + " · "
                + ", ".join(s["traits"][:3])
                + (" (synthetic)" if s["demo"] else "")
                if s
                else "a place shaped by “" + body.text + "”"
            )
            + "."
        )
    if body.choice is not None:
        db.add(
            Fragment(
                owner=u.id,
                data=seal(
                    dict(fragment=body.text, reconstruction=options[body.choice])
                ),
            )
        )
        db.commit()
    return options


rooms = defaultdict(dict)


async def broadcast(room, event, author):
    for sock, peer in list(rooms[room].items()):
        if author["uid"] in peer["blocked"] or peer["uid"] in author["blocked"]:
            continue
        try:
            await asyncio.wait_for(sock.send_json(event), timeout=2)
        except (RuntimeError, asyncio.TimeoutError, WebSocketDisconnect):
            rooms[room].pop(sock, None)


@app.websocket("/live/{world}")
async def live(ws: WebSocket, world: str, invite: str = ""):
    token = ws.cookies.get("sid")
    if ws.headers.get("origin") not in origins or not re.fullmatch(
        r"(?:[a-f0-9]{32})?", invite
    ):
        return await ws.close(1008)
    room = world + ":" + invite
    with DB() as db:
        u = identify(db, token)
        if not u or not accessible(db, u, world):
            return await ws.close(1008)
        db.add(Visit(owner=u.id, world=world))
        db.commit()
        blocked = {
            r.target if r.owner == u.id else r.owner
            for r in db.query(Block).filter(
                (Block.owner == u.id) | (Block.target == u.id)
            )
        }
        peer = dict(
            uid=u.id,
            alias="Echo " + digest(u.id + room)[:6],
            pos=[0, 1.65, 9],
            blocked=blocked,
        )
        room_state = db.get(Room, room)
        active = bool(room_state and room_state.active)
        notes = [
            read(n.data)
            for n in db.query(Note).filter_by(room=room).order_by(Note.id).limit(100)
            if n.owner not in blocked
        ]
    await ws.accept()
    peers = rooms[room]
    peers[ws] = peer
    last = time.monotonic()
    burst = deque()

    def position(p):
        return dict(type="position", alias=p["alias"], pos=p["pos"])

    try:
        await ws.send_json(
            dict(type="welcome", alias=peer["alias"], notes=notes, active=active)
        )
        for other in list(peers.values()):
            if other != peer and other["uid"] not in blocked:
                await ws.send_json(position(other))
        await broadcast(room, position(peer), peer)
        while True:
            try:
                msg = await asyncio.wait_for(ws.receive_text(), timeout=10)
            except asyncio.TimeoutError:
                msg = "{}"
            with DB() as db:
                if not identify(db, token) or not accessible(db, u, world):
                    await ws.close(1008)
                    break
            if len(msg) > 1500:
                break
            data = json.loads(msg)
            if not isinstance(data, dict):
                continue
            now = time.monotonic()
            while burst and now - burst[0] > 1:
                burst.popleft()
            if len(burst) >= 25:
                continue
            burst.append(now)
            kind = data.get("type")
            if kind == "position":
                p = data.get("pos")
                if (
                    not isinstance(p, list)
                    or len(p) != 3
                    or not all(
                        isinstance(x, (int, float))
                        and math.isfinite(x)
                        and abs(x) <= 45
                        for x in p
                    )
                    or not 1 <= p[1] <= 20
                ):
                    continue
                if math.dist(p, peer["pos"]) > min(16, (now - last) * 12 + 0.35):
                    continue
                last = now
                peer["pos"] = p
                event = position(peer)
            elif kind in ("block", "report"):
                target = next(
                    (
                        p
                        for p in peers.values()
                        if p["alias"] == data.get("alias") and p["uid"] != u.id
                    ),
                    None,
                )
                if not target:
                    continue
                with DB() as db:
                    if kind == "block":
                        peer["blocked"].add(target["uid"])
                        db.add(Block(owner=u.id, target=target["uid"]))
                        db.flush()
                        rebuild(db)
                    else:
                        db.add(
                            Report(
                                owner=u.id,
                                target=target["uid"],
                                data=seal(dict(world=world, at=time.time())),
                            )
                        )
                    db.commit()
                await ws.send_json(dict(type=kind, alias=target["alias"]))
                continue
            elif kind in ("chat", "note", "pulse"):
                text = clean(str(data.get("text", "")))
                if not text:
                    continue
                event = dict(type=kind, text=text, pos=peer["pos"], alias=peer["alias"])
                if kind == "pulse":
                    if math.hypot(peer["pos"][0], peer["pos"][2]) > 3.5:
                        continue
                    with DB() as db:
                        db.merge(Room(id=room, world=world, active=1))
                        db.commit()
                    event["active"] = True
                    event["text"] = "Awakened the beacon"
                if kind == "note":
                    with DB() as db:
                        db.add(
                            Note(owner=u.id, world=world, room=room, data=seal(event))
                        )
                        db.commit()
            else:
                continue
            await broadcast(room, event, peer)
    except (WebSocketDisconnect, ValueError, RuntimeError):
        pass
    finally:
        peers.pop(ws, None)
        await broadcast(room, dict(type="leave", alias=peer["alias"]), peer)
        if not peers:
            rooms.pop(room, None)


from functools import lru_cache
import io


@lru_cache(maxsize=1)
def whisper(model):
    from faster_whisper import WhisperModel

    return WhisperModel(model, device="cpu", compute_type="int8")


@app.post("/transcribe")
async def transcribe(req: Request, u=Depends(me)):
    model = os.getenv("WHISPER_MODEL")
    if not model:
        raise HTTPException(404, "Local transcription is disabled")
    data = await req.body()
    if not data or len(data) > 6000000:
        raise HTTPException(413)

    def recognize():
        segments, _ = whisper(model).transcribe(io.BytesIO(data), beam_size=3)
        return " ".join(s.text for s in segments)[:6000]

    return await asyncio.to_thread(recognize)
