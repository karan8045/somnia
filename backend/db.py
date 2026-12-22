import json, os, time, secrets, hashlib
from pathlib import Path
from sqlalchemy import (
    create_engine,
    String,
    Text,
    Float,
    ForeignKey,
    Column,
    Integer,
    UniqueConstraint,
    event,
)
from sqlalchemy.orm import declarative_base, sessionmaker
from cryptography.fernet import Fernet

root = Path(os.getenv("SOMNIA_DATA", ".data"))
root.mkdir(mode=0o700, exist_ok=True)
key = root / "journal.key"
if not os.getenv("SOMNIA_KEY") and not key.exists():
    with key.open("xb") as fp:
        fp.write(Fernet.generate_key())
    key.chmod(0o600)
cipher = Fernet(os.getenv("SOMNIA_KEY") or key.read_bytes())


def seal(o):
    return cipher.encrypt(json.dumps(o).encode()).decode()


def read(s):
    return json.loads(cipher.decrypt(s.encode()))


def uid():
    return secrets.token_hex(12)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


engine = create_engine(
    os.getenv("DATABASE_URL") or "sqlite:///" + str(root / "somnia.db")
)
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def constraints(db, _):
        db.execute("PRAGMA foreign_keys=ON")


DB = sessionmaker(engine, expire_on_commit=False)
Base = declarative_base()


def pk():
    return Column(String(100), primary_key=True, default=uid)


def ref(name):
    return Column(
        String(100),
        ForeignKey(name + ".id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )


class User(Base):
    __tablename__ = "users"
    id = pk()
    name = Column(String(40), unique=True, nullable=False)
    password = Column(Text, nullable=False)
    demo = Column(Integer, default=0)


class Session(Base):
    __tablename__ = "sessions"
    id = pk()
    owner = ref("users")
    expires = Column(Float, nullable=False)


class Dream(Base):
    __tablename__ = "dreams"
    id = pk()
    owner = ref("users")
    data = Column(Text, nullable=False)
    visibility = Column(String(12), nullable=False, default="private", index=True)
    created = Column(Float, default=time.time)


class Feature(Base):
    __tablename__ = "dream_features"
    id = Column(ForeignKey("dreams.id", ondelete="CASCADE"), primary_key=True)
    data = Column(Text, nullable=False)


class Embedding(Base):
    __tablename__ = "dream_embeddings"
    id = Column(ForeignKey("dreams.id", ondelete="CASCADE"), primary_key=True)
    data = Column(Text, nullable=False)


class Consent(Base):
    __tablename__ = "privacy_consents"
    id = pk()
    dream = ref("dreams")
    choice = Column(String(12))
    at = Column(Float, default=time.time)


class World(Base):
    __tablename__ = "generated_worlds"
    id = pk()
    data = Column(Text)
    demo = Column(Integer, index=True)


class Member(Base):
    __tablename__ = "cluster_members"
    id = pk()
    world = ref("generated_worlds")
    dream = ref("dreams")


class Version(Base):
    __tablename__ = "world_versions"
    id = pk()
    world = ref("generated_worlds")
    data = Column(Text)
    created = Column(Float, default=time.time)


class Match(Base):
    __tablename__ = "dream_matches"
    id = pk()
    a = ref("dreams")
    b = ref("dreams")
    world = ref("generated_worlds")
    data = Column(Text)


class Response(Base):
    __tablename__ = "experiment_responses"
    id = pk()
    match = ref("dream_matches")
    owner = ref("users")
    data = Column(Text)
    __table_args__ = (UniqueConstraint("match", "owner"),)


class Visit(Base):
    __tablename__ = "world_visits"
    id = pk()
    world = ref("generated_worlds")
    owner = ref("users")
    created = Column(Float, default=time.time)


class Bookmark(Base):
    __tablename__ = "bookmarks"
    id = pk()
    world = ref("generated_worlds")
    owner = ref("users")


class Fragment(Base):
    __tablename__ = "dream_fragments"
    id = pk()
    owner = ref("users")
    data = Column(Text)


class Block(Base):
    __tablename__ = "blocked_users"
    id = pk()
    owner = ref("users")
    target = ref("users")


class Report(Base):
    __tablename__ = "reports"
    id = pk()
    owner = ref("users")
    target = ref("users")
    data = Column(Text)


class Note(Base):
    __tablename__ = "spatial_messages"
    id = pk()
    owner = ref("users")
    world = ref("generated_worlds")
    room = Column(String(100), index=True)
    data = Column(Text)


class Room(Base):
    __tablename__ = "multiplayer_rooms"
    id = pk()
    world = ref("generated_worlds")
    active = Column(Integer, default=0, nullable=False)
