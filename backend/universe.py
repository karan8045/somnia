import itertools, networkx as nx
from collections import defaultdict, Counter
from sqlalchemy import text
from .db import *
from .analysis import labels, extract, compare, THEMES, examples, PAT
from pydantic import BaseModel, Field


class Scene(BaseModel):
    id: str
    seed: int = Field(ge=0)
    name: str
    biome: str
    traits: list[str]
    emotions: list[str]
    count: int
    demo: bool
    origin: float
    coordinates: list[int]
    provenance: dict[str, int]
    independent: int
    description: str
    objects: list[str]
    anomalies: list[str]
    gravity: float
    weather: str
    soundtrack: str


def store_dream(db, d, body, features, vector):
    d.data = seal(body)
    db.add(d)
    db.flush()
    db.merge(Feature(id=d.id, data=seal(features)))
    db.merge(Embedding(id=d.id, data=seal(vector)))
    db.add(Consent(dream=d.id, choice=d.visibility))
    if os.getenv("PGVECTOR") == "1" and db.bind.dialect.name == "postgresql":
        db.execute(text("DELETE FROM search_vectors WHERE dream=:id"), {"id": d.id})
        if d.visibility != "private" and len(vector) == 384:
            db.execute(
                text(
                    "INSERT INTO search_vectors(dream,features) VALUES (:id,CAST(:v AS vector))"
                ),
                {"id": d.id, "v": json.dumps(vector)},
            )


def unpack(db, d):
    return dict(
        id=d.id,
        created=d.created,
        visibility=d.visibility,
        features=read(db.get(Feature, d.id).data),
        **read(d.data)
    )


def rebuild(db, demo=False, purge=()):
    """Rebuild the eligible cohort in the caller's transaction. A withdrawal invalidates
    even old snapshots of affected worlds. Retain unrelated matches and locked answers.
    """
    db.flush()
    worlds = {w.id: w for w in db.query(World).filter_by(demo=int(demo))}
    for ident in purge:
        for m in db.query(Member).filter_by(dream=ident):
            if m.world in worlds:
                db.delete(worlds.pop(m.world))
    db.flush()
    rows = (
        db.query(Dream, Feature, Embedding)
        .join(User, User.id == Dream.owner)
        .join(Feature, Feature.id == Dream.id)
        .join(Embedding, Embedding.id == Dream.id)
        .filter(User.demo == int(demo), Dream.visibility != "private")
        .order_by(Dream.created, Dream.id)
    )
    data = {
        d.id: dict(
            owner=d.owner,
            created=d.created,
            features=read(f.data),
            vector=read(e.data),
            seen=read(d.data).get("seen", []),
        )
        for d, f, e in rows
    }
    counts = Counter(t for a in data.values() for t in labels(a["features"]))
    blocked = {frozenset([b.owner, b.target]) for b in db.query(Block)}
    graph = nx.Graph()
    for i, j in itertools.combinations(data, 2):
        a, b = data[i], data[j]
        if a["owner"] == b["owner"] or frozenset([a["owner"], b["owner"]]) in blocked:
            continue
        result = compare(a, b, counts, len(data))
        if result:
            graph.add_edge(i, j, result=result)
    keep = set()
    matches = set()
    for nodes in nx.connected_components(graph):
        ids = sorted(nodes, key=lambda i: (data[i]["created"], i))
        support = defaultdict(set)
        for i in ids:
            for t in labels(data[i]["features"]):
                support[t].add(data[i]["owner"])
        traits = sorted(
            (t for t in support if len(support[t]) >= 2),
            key=lambda t: (-len(support[t]), t),
        )
        prior = db.query(Member).filter(Member.dream.in_(ids)).all()
        wid = next(
            (m.world for m in prior if m.world in worlds and m.world not in keep),
            digest("world" + ids[0])[:18],
        )
        if wid in keep:
            wid = digest("split" + ",".join(ids))[:18]
        keep.add(wid)
        old = worlds.get(wid)
        seed = int(wid[:7], 16)
        kind, title = next(
            ((t, n) for t, n, _ in THEMES if t in traits),
            (traits[0], "The " + traits[0].title() + " Archive"),
        )
        scene = Scene(
            id=wid,
            seed=seed,
            name=title,
            biome=kind,
            traits=traits,
            emotions=[t for t in traits if t in PAT["emotions"]],
            count=len({data[i]["owner"] for i in ids}),
            demo=demo,
            origin=data[ids[1]]["created"],
            coordinates=[seed % 997, seed // 997 % 997, seed // 994009],
            provenance={t: len(support[t]) for t in traits},
            independent=len(
                {data[i]["owner"] for i in ids if wid not in data[i]["seen"]}
            ),
            description="A shared landscape shaped by " + ", ".join(traits[:6]) + ".",
            objects=[
                t for t in traits if t in PAT["objects"] or t in PAT["architecture"]
            ],
            anomalies=[t for t in traits if t in PAT["physics_anomalies"]],
            gravity=3 if "floating" in traits else 14,
            weather=next((t for t in traits if t in PAT["weather"]), "clear"),
            soundtrack="tide" if "ocean" in traits else kind,
        ).model_dump()
        if not old or read(old.data) != scene:
            db.merge(World(id=wid, demo=int(demo), data=seal(scene)))
            db.flush()
            db.add(
                Version(
                    world=wid,
                    data=seal(scene),
                    created=data[ids[-1]]["created"] if demo else time.time(),
                )
            )
        db.query(Member).filter_by(world=wid).delete()
        db.add_all(Member(world=wid, dream=i) for i in ids)
        for i, j, info in graph.subgraph(nodes).edges(data=True):
            i, j = sorted((i, j))
            mid = digest(i + j)[:24]
            matches.add(mid)
            db.merge(Match(id=mid, a=i, b=j, world=wid, data=seal(info["result"])))
    for wid, w in worlds.items():
        if wid not in keep:
            db.delete(w)
    for m in db.query(Match).filter(Match.world.in_(keep)):
        if m.id not in matches:
            db.delete(m)
    db.flush()


def seed(db):
    if db.query(User).filter_by(demo=1).first():
        return
    now = time.time()
    for index, (name, raw) in enumerate(examples()):
        db.add(User(id=name, name=name, password="!", demo=1))
        db.flush()
        d = Dream(
            id="sample" + name,
            owner=name,
            visibility="public",
            created=now - (111 - index) * 86400,
        )
        store_dream(db, d, dict(text=raw, meta={}), *extract(raw))
        if index % 10 == 3 or index == 109:
            rebuild(db, True)
    db.commit()


if __name__ == "__main__":
    Base.metadata.create_all(engine)
    with DB() as db:
        seed(db)
