import Label from "./label";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Stars, Line } from "@react-three/drei";
import * as T from "three";
import { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { prefs, Scene, hash, rng, snap, date } from "./client";
function Print({ seed }: { seed: number }) {
  const ref = useRef<T.Group>(null),
    { reduced } = prefs();
  const pattern = useMemo(() => {
    const r = rng(seed),
      offset = r() * 6,
      fold = 2 + Math.floor(r() * 6);
    return Array.from({ length: 48 }, (_, i) => {
      const points: T.Vector3[] = [];
      for (let j = 0; j < 300; j++) {
        const t = (j * Math.PI) / 148 + i * 0.014,
          rad = 0.3 + i * 0.057 + 0.13 * Math.cos(fold * t + offset + i * 0.04);
        points.push(
          new T.Vector3(
            rad * Math.cos(t) * 0.78,
            rad * Math.sin(t),
            Math.cos(t * 3 + i * 0.12 + offset) * 0.54,
          ),
        );
      }
      return {
        points,
        color: new T.Color().setHSL(0.5 + 0.28 * r(), 0.89, 0.72),
      };
    });
  }, [seed]);
  useFrame(({ clock }) => {
    if (ref.current && !reduced)
      ref.current.rotation.y = 0.5 * Math.sin(clock.elapsedTime * 0.34);
  });
  return (
    <group ref={ref}>
      {pattern.map(({ points, color }, i) => (
        <Line
          key={i}
          points={points}
          color={color}
          transparent
          opacity={0.65}
        />
      ))}
    </group>
  );
}
function Graph({
  list,
  pick,
  chosen,
  detail,
}: {
  list: Scene[];
  pick: (s: string) => void;
  chosen?: Scene;
  detail: boolean;
}) {
  const coords = list.map(
    (w, i) =>
      new T.Vector3(
        Math.cos(i * 2.4) * Math.sqrt(i) * 1.5,
        Math.sin(i * 2.4) * Math.sqrt(i) * 1.12,
        (w.seed % 19) / 14,
      ),
  );
  return (
    <>
      {list.map((w, i) => (
        <group key={w.id} position={coords[i]}>
          {list
            .slice(0, i)
            .map((other, j) =>
              w.traits.some((t) => other.traits.includes(t)) ? (
                <Line
                  key={j}
                  points={[[0, 0, 0], coords[j].clone().sub(coords[i])]}
                  transparent
                  opacity={0.34}
                  color="#b5a0fc"
                />
              ) : null,
            )}
          <mesh
            onClick={(e) => {
              e.stopPropagation();
              pick(w.id);
            }}
          >
            <icosahedronGeometry args={[detail ? 0.14 : 0.31, 4]} />
            <meshStandardMaterial
              color={w.id === chosen?.id ? "#84fbff" : "#bea1fe"}
              emissive={w.id === chosen?.id ? "#3675b7" : "#492283"}
              roughness={0.72}
              flatShading
            />
          </mesh>
          <mesh rotation={[1.25, 0.2, i]}>
            <torusGeometry args={[0.48, 0.008, 6, 60]} />
            <meshBasicMaterial color="#d2c9fb" />
          </mesh>
          {detail &&
            w.stars.map((s, k) => (
              <mesh
                key={s.id}
                position={[
                  Math.cos(k * 2.4) * 0.55,
                  Math.sin(k * 2.4) * 0.47,
                  (k % 5) * 0.06,
                ]}
                onClick={() => pick(w.id)}
              >
                <sphereGeometry args={[0.044, 8, 8]} />
                <meshBasicMaterial color="white" />
              </mesh>
            ))}
          <Label
            text={w.name}
            offset={-0.61}
            active={w.id === chosen?.id}
            select={() => pick(w.id)}
          />
        </group>
      ))}
    </>
  );
}
export default function Space({
  route,
  worlds,
  data,
}: {
  route: string;
  worlds: Scene[];
  data: any;
}) {
  const [q, find] = useState(""),
    [selected, pick] = useState(""),
    [day, travel] = useState(""),
    [older, archive] = useState(false),
    [min, limit] = useState(0),
    [playing, play] = useState(false),
    [time, seek] = useState(-1);
  const { flat, reduced } = prefs();
  const fingerprint = route === "fingerprint",
    timeline = route === "timeline";
  const list = worlds.filter(
    (w) =>
      (!older ||
        (w.history.at(-1)?.at || 0) * 1000 < Date.now() - 30 * 86400000) &&
      (w.name + " " + w.traits.join(" "))
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (!day ||
        w.history.some((s) => s.at * 1000 <= Date.parse(day) + 86400000)) &&
      (!min ||
        data?.matches.some((m: any) => m.world === w.id && m.score >= min)),
  );
  const active = list.find((w) => w.id === selected) || list[0];
  const versions =
    active?.history.filter(
      (v) => !day || v.at * 1000 <= Date.parse(day) + 86400000,
    ) || [];
  const version = versions[time] || versions.at(-1);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => seek((t) => (t >= versions.length - 1 ? 0 : t + 1)),
      1700,
    );
    return () => clearInterval(timer);
  }, [playing, versions.length]);
  const seed = hash(
    JSON.stringify(data?.dreams.map((d: any) => d.features)) || "",
  );
  if (fingerprint && !data.dreams.length)
    return (
      <section className="panel">
        <h2>Dream fingerprint</h2>
        <Link href="/record">
          Record your first dream to create a fingerprint →
        </Link>
      </section>
    );
  return (
    <section className="atlas">
      <div className="spread">
        <h2>
          {fingerprint
            ? "Dream fingerprint"
            : timeline
              ? "Time machine"
              : route === "constellation"
                ? "Dream constellation"
                : "The universe"}
        </h2>
        <div className="row">
          {["Universe", "Constellation", "Timeline"].map((n) => (
            <Link key={n} href={"/" + n.toLowerCase()}>
              {n}
            </Link>
          ))}
        </div>
      </div>
      {!fingerprint && (
        <div className="row">
          <input
            type="search"
            placeholder="Search places, emotions or objects"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
          <input
            aria-label="As of date"
            type="date"
            value={day}
            onChange={(e) => travel(e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={older}
              onChange={(e) => archive(e.target.checked)}
            />
            Inactive for 30 days
          </label>
          {data && (
            <label>
              Similarity ≥ {min}%{" "}
              <input
                type="range"
                value={min}
                onChange={(e) => limit(+e.target.value)}
              />
            </label>
          )}
        </div>
      )}
      <div className="split">
        <div className="sky">
          {!flat ? (
            <Canvas
              gl={{ preserveDrawingBuffer: true }}
              camera={{
                position: [0, 0, fingerprint ? 8 : innerWidth < 700 ? 14 : 11],
                fov: 48,
              }}
            >
              <Stars
                radius={55}
                fade
                factor={1.8}
                depth={30}
                count={2000}
                speed={reduced ? 0 : 0.4}
              />
              <ambientLight intensity={0.48} />
              <directionalLight position={[-4, 5, 3]} intensity={3} />
              {fingerprint ? (
                <Print seed={seed} />
              ) : (
                <Graph
                  list={list}
                  pick={pick}
                  chosen={active}
                  detail={route === "constellation"}
                />
              )}
              <OrbitControls
                enablePan
                autoRotate={!reduced && !fingerprint}
                autoRotateSpeed={0.25}
                minDistance={2}
                maxDistance={24}
              />
            </Canvas>
          ) : fingerprint ? (
            <p>Enable 3D in settings to render your fingerprint.</p>
          ) : (
            list.map((w) => (
              <button key={w.id} onClick={() => pick(w.id)}>
                {w.name}
              </button>
            ))
          )}
        </div>
        {fingerprint ? (
          <article>
            <h3>Imprint {seed.toString(16)}</h3>
            <p>
              An artistic visualization seeded by the patterns in{" "}
              {data.dreams.length} journal entries. Drag to rotate.
            </p>
            {!flat && (
              <button onClick={snap} className="primary">
                Export PNG
              </button>
            )}
          </article>
        ) : active && version ? (
          <article>
            <select
              aria-label="Location"
              value={active.id}
              onChange={(e) => {
                pick(e.target.value);
                seek(-1);
              }}
            >
              {list.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <div className="label">
              {active.demo ? "Synthetic data" : "Shared world"} ·{" "}
              {version.count} dreamers
            </div>
            <h3>{version.name}</h3>
            <p>{version.description}</p>
            {version.emotions.length > 0 && (
              <p>
                Dream weather ·{" "}
                {version.emotions.some((t) => ["fear", "anxiety"].includes(t))
                  ? "Thunderclouds"
                  : version.emotions.includes("sadness")
                    ? "Rain"
                    : "Clear skies"}
                <small>
                  Artistic forecast from {version.emotions.join(", ")}
                </small>
              </p>
            )}
            <small>
              XYZ {version.coordinates.join(" / ")}
              <br />
              {version.independent} contributors before visiting
            </small>
            <Link
              className="button primary"
              href={
                "/world/" +
                active.id +
                (version.at !== active.history.at(-1)?.at
                  ? "?at=" + version.at
                  : "")
              }
            >
              Enter world →
            </Link>
            <details open={timeline}>
              <summary>Evolution · {versions.length} snapshots</summary>
              {versions.length > 1 && (
                <button onClick={() => play(!playing)}>
                  {playing ? "Pause" : "Play history"}
                </button>
              )}
              {versions.map((v, i) => (
                <button
                  className={v === version ? "active" : ""}
                  onClick={() => seek(i)}
                  key={v.at}
                >
                  {date(v.at)} · {v.count} contributors ·{" "}
                  {v.traits
                    .filter((t) => !versions[i - 1]?.traits.includes(t))
                    .join(", ") || "Count changed"}
                </button>
              ))}
            </details>
            <details>
              <summary>Feature provenance</summary>
              {Object.entries(version.provenance).map(([t, n]) => (
                <p key={t}>
                  {t} · {n} dreamers
                </p>
              ))}
            </details>
          </article>
        ) : (
          <p>No locations found.</p>
        )}
      </div>
    </section>
  );
}
