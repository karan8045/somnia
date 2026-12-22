import Label from "./label";
import { useRef, useMemo, useState, useEffect, useLayoutEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Stars, Float, Sparkles } from "@react-three/drei";
import { useRouter } from "next/navigation";
import { api, prefs, base, Scene, snap, date, hash } from "./client";
import { Box, generate, walk, V } from "./generate";
import * as T from "three";
import Link from "next/link";
import {
  Camera,
  MessageCircle,
  Bookmark,
  Map,
  Sun,
  Footprints,
} from "lucide-react";
function Blocks({ items, light }: { items: Box[]; light: boolean }) {
  const ref = useRef<T.InstancedMesh>(null);
  const group = useMemo(
    () => items.filter((i) => i.light === light),
    [items, light],
  );
  useLayoutEffect(() => {
    const mesh = ref.current!,
      temp = new T.Object3D();
    group.forEach(({ p, size, color }, i) => {
      temp.position.set(...p);
      temp.scale.set(...size);
      temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
      mesh.setColorAt(i, new T.Color(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [group]);
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, group.length]}
      castShadow={!light}
      receiveShadow
    >
      <boxGeometry />
      {light ? (
        <meshBasicMaterial />
      ) : (
        <meshStandardMaterial roughness={0.58} metalness={0.18} />
      )}
    </instancedMesh>
  );
}
type Controls = { pos: V; yaw: number; pitch: number };
function Eye({
  ctrl,
  light,
}: {
  ctrl: React.RefObject<Controls>;
  light: boolean;
}) {
  const torch = useRef<T.PointLight>(null);
  useFrame(({ camera }) => {
    const { pos, yaw, pitch } = ctrl.current;
    camera.position.set(...pos);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    torch.current?.position
      .copy(camera.position)
      .addScaledVector(camera.getWorldDirection(new T.Vector3()), 1.6);
  });
  return (
    <pointLight
      ref={torch}
      color="#ffedcc"
      intensity={light ? 42 : 0}
      distance={14}
    />
  );
}
function Tide() {
  const shader = useRef<T.ShaderMaterial>(null),
    { reduced } = prefs();
  useFrame((_, dt) => {
    if (shader.current && !reduced) shader.current.uniforms.time.value += dt;
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]}>
      <planeGeometry args={[220, 220, 120, 120]} />
      <shaderMaterial
        ref={shader}
        uniforms={{ time: { value: 0 } }}
        vertexShader={`varying vec2 v;uniform float time;void main(){v=position.xy;vec3 p=position;p.z+=.06*sin(p.y*2.+time);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`}
        fragmentShader={`varying vec2 v;uniform float time;void main(){float a=sin(v.y*8.+time+sin(v.x*4.+time))*sin(v.y*12.-time*.5+cos(v.x*3.));float b=exp(-abs(v.x+9.+a*2.)*.25);gl_FragColor=vec4(vec3(.08,.1,.21)+vec3(.46,.43,.72)*b*(.5+.5*a),1.);}`}
      />
    </mesh>
  );
}
export default function World({
  world,
  worlds,
  data,
  refresh,
}: {
  world: Scene;
  worlds: Scene[];
  data: any;
  refresh: () => Promise<unknown>;
}) {
  const query = new URLSearchParams(location.search),
    invite = query.get("invite") || "",
    at = query.get("at");
  const w = world.history.find((s) => s.at === Number(at)) || world;
  const { flat, reduced, quality } = prefs(),
    router = useRouter();
  const items = useMemo(() => generate(w), [w]),
    keys = useRef(new Set<string>()),
    ctrl = useRef<Controls>({ pos: [0, 1.65, 9], yaw: 0, pitch: 0 });
  const [pos, move] = useState<V>(ctrl.current.pos),
    [light, torch] = useState(false),
    [chat, open] = useState(false),
    [online, status] = useState("Connecting…"),
    [peers, show] = useState<Record<string, V>>({}),
    [messages, add] = useState<any[]>([]),
    [notes, pin] = useState<any[]>([]),
    [alias, who] = useState(""),
    [pulse, setPulse] = useState(false),
    [hint, tell] = useState(""),
    [flight, fly] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const solo = !!at || !data || query.has("solo");
  const linked = worlds.filter(
    (s) => s.id !== world.id && w.traits.some((t) => s.traits.includes(t)),
  );
  const next = linked[0] || worlds.find((s) => s.id !== w.id);
  function send(data: any) {
    if (socket.current?.readyState === 1)
      socket.current.send(JSON.stringify(data));
  }
  useEffect(() => {
    if (solo) return;
    let stop = false,
      timer: number;
    function connect() {
      const ws = (socket.current = new WebSocket(
        base().replace(/^http/, "ws") +
          "/live/" +
          w.id +
          "?invite=" +
          encodeURIComponent(invite),
      ));
      ws.onopen = () => {
        status("Connected");
        show({});
        ctrl.current.pos = [0, 1.65, 9];
      };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === "welcome") {
          who(m.alias);
          pin(m.notes);
          setPulse(m.active);
        }
        if (m.type === "position") show((p) => ({ ...p, [m.alias]: m.pos }));
        if (["leave", "block"].includes(m.type))
          show((p) => {
            const o = { ...p };
            delete o[m.alias];
            return o;
          });
        if (m.type === "note") pin((p) => [...p, m]);
        if (m.type === "pulse") setPulse(m.active);
        if (["chat", "report", "block", "pulse"].includes(m.type))
          add((p) => [...p.slice(-40), m]);
      };
      ws.onclose = (e) => {
        if (stop) return;
        status(e.code === 1008 ? "Access expired" : "Reconnecting…");
        if (e.code !== 1008) timer = window.setTimeout(connect, 2200);
      };
    }
    connect();
    return () => {
      stop = true;
      clearTimeout(timer);
      socket.current?.close();
    };
  }, [solo, w.id, invite]);
  function action() {
    const [x, , z] = ctrl.current.pos;
    if (Math.hypot(x, z + 9) < 3 && !pulse) {
      tell("The door sleeps. Awaken the central beacon first.");
      return;
    }
    if (Math.hypot(x, z + 9) < 3 && next) {
      document.exitPointerLock?.();
      router.push("/world/" + next.id);
      return;
    }
    if (Math.hypot(x, z) < 3) {
      if (solo) setPulse(true);
      else send({ type: "pulse", text: "Awakened the beacon" });
      tell("The beacon shifted. Follow the light to the doorway.");
    } else tell("Approach the central orb or the luminous doorway.");
  }
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      keys.current.add(e.code);
      if (e.repeat) return;
      switch (e.code) {
        case "KeyF":
          torch((v) => !v);
          break;
        case "KeyG":
          fly((v) => !v);
          break;
        case "KeyE":
          action();
          break;
        case "KeyM":
        case "Escape":
          router.push("/universe");
          break;
      }
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.code),
      clear = () => keys.current.clear();
    function look(e: MouseEvent) {
      if (document.pointerLockElement) {
        ctrl.current.yaw -= e.movementX * 0.002;
        ctrl.current.pitch = T.MathUtils.clamp(
          ctrl.current.pitch - e.movementY * 0.002,
          -1.45,
          1.45,
        );
      }
    }
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", clear);
    addEventListener("mousemove", look);
    let frame = 0,
      last = performance.now(),
      posted = 0,
      v = 0;
    function tick(t: number) {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const c = ctrl.current,
        k = (s: string) => Number(keys.current.has(s)),
        speed = dt * (k("ShiftLeft") ? 8 : 4.5);
      c.yaw += dt * 1.6 * (k("ArrowLeft") - k("ArrowRight"));
      const a = k("KeyD") - k("KeyA"),
        b = k("KeyS") - k("KeyW") + k("ArrowDown") - k("ArrowUp"),
        cos = Math.cos(c.yaw),
        sin = Math.sin(c.yaw);
      const scale = speed / Math.max(1, Math.hypot(a, b));
      const p = walk(
        c.pos,
        (cos * a + sin * b) * scale,
        (-sin * a + cos * b) * scale,
        items,
      );
      const floor =
        items.reduce(
          (h, o) =>
            o.size[1] === 0.28 &&
            Math.abs(p[0] - o.p[0]) < 1.5 &&
            Math.abs(p[2] - o.p[2]) < 0.5
              ? Math.max(h, o.p[1] + 0.14)
              : h,
          0,
        ) + 1.65;
      if (flight) v = (k("Space") - k("ControlLeft")) * 4;
      else if (p[1] <= floor + 0.01 && k("Space")) v = 5;
      else v -= w.gravity * dt;
      p[1] = Math.max(floor, Math.min(18, p[1] + v * dt));
      if (p[1] === floor) v = 0;
      c.pos = p;
      if (t - posted > 100) {
        posted = t;
        move(p);
        send({ type: "position", pos: p });
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", clear);
      removeEventListener("mousemove", look);
    };
  }, [flight, items, solo, pulse]);
  const level = ["Low", "Medium", "High", "Cinematic"].indexOf(quality);
  const water = w.traits.includes("underwater"),
    fog = water ? "#164463" : pulse ? "#673569" : "#393564";
  const touch = useRef([0, 0]);
  return (
    <div className="game">
      <div
        className="viewport"
        onClick={(e) => {
          if (!flat && matchMedia("(pointer:fine)").matches)
            e.currentTarget
              .requestPointerLock?.()
              ?.catch(() => tell("Drag to look around."));
        }}
        onPointerDown={(e) => {
          touch.current = [e.clientX, e.clientY];
        }}
        onPointerMove={(e) => {
          if (!e.buttons || document.pointerLockElement) return;
          const c = ctrl.current;
          c.yaw -= (e.clientX - touch.current[0]) * 0.006;
          c.pitch = T.MathUtils.clamp(
            c.pitch - (e.clientY - touch.current[1]) * 0.005,
            -1.4,
            1.4,
          );
          touch.current = [e.clientX, e.clientY];
        }}
      >
        {flat ? (
          <svg viewBox="-42 -42 84 84" className="flat">
            {items.map((o, i) => (
              <rect
                key={i}
                x={o.p[0] - o.size[0] / 2}
                y={o.p[2] - o.size[2] / 2}
                width={o.size[0]}
                height={Math.max(0.3, o.size[2])}
                fill={o.color}
              />
            ))}
            {Object.values(peers).map((p, i) => (
              <circle key={i} cx={p[0]} cy={p[2]} r={0.7} fill="cyan" />
            ))}
            <path
              transform={
                "translate(" +
                pos[0] +
                " " +
                pos[2] +
                ") rotate(" +
                -ctrl.current.yaw * 57.3 +
                ")"
              }
              d="M0 -2L-1 1L1 1Z"
              fill="white"
            />
          </svg>
        ) : (
          <Canvas
            gl={{ preserveDrawingBuffer: true }}
            shadows={level >= 2}
            dpr={[0.75, [1, 1.25, 1.6, 2][level]]}
            camera={{ near: 0.05, far: 220, fov: 72 }}
          >
            <color attach="background" args={["#0d1029"]} />
            <fogExp2
              attach="fog"
              args={[fog, w.traits.includes("fog") ? 0.056 : 0.027]}
            />
            <ambientLight intensity={1.15} />
            <directionalLight
              position={[-8, 16, -9]}
              color="#e9dbff"
              intensity={2.5}
              castShadow
            />
            <Stars
              radius={75}
              fade
              factor={2}
              depth={40}
              count={600 + level * 850}
              speed={reduced ? 0 : 0.5}
            />
            <mesh position={[-14, 15, -40]}>
              <sphereGeometry
                args={[w.traits.includes("moon") ? 11 : 6, 48, 32]}
              />
              <meshBasicMaterial color="#ede7ff" fog={false} />
            </mesh>
            <Sparkles
              count={150 + level * 120}
              scale={[34, 16, 40]}
              size={3}
              color="#e5dfff"
              speed={reduced ? 0 : 0.24}
            />
            <Blocks items={items} light={false} />
            <Blocks items={items} light />
            <Tide />
            {w.traits.includes("clock") && (
              <Clock
                reverse={
                  w.traits.includes("backwards") ||
                  w.traits.includes("reversed gravity")
                }
                frozen={reduced}
              />
            )}
            <pointLight
              position={[0, 2, -7]}
              color="#ffbe7a"
              intensity={70}
              distance={10}
            />
            <Float speed={reduced ? 0 : 1.5}>
              <mesh position={[0, 1.7, 0]}>
                <octahedronGeometry args={[0.54]} />
                <meshStandardMaterial
                  color="#ebe2ff"
                  emissive={pulse ? "#ffd79d" : "#7e57dc"}
                  wireframe
                />
              </mesh>
            </Float>
            <pointLight
              position={[0, 2, 0]}
              intensity={35}
              color={pulse ? "#ffbd77" : "#936aff"}
            />
            {Object.entries(peers)
              .filter(([a]) => a !== alias)
              .map(([a, p]) => (
                <group key={a} position={p}>
                  <mesh>
                    <sphereGeometry args={[0.32]} />
                    <meshBasicMaterial color="#88ffff" />
                  </mesh>
                  <pointLight intensity={4} color="cyan" />
                  <Label text={a} offset={0.6} />
                </group>
              ))}
            {notes.map((n, i) => (
              <mesh key={i} position={n.pos}>
                <octahedronGeometry args={[0.13]} />
                <meshBasicMaterial color="#ffca83" />
              </mesh>
            ))}
            <Eye ctrl={ctrl} light={light} />
          </Canvas>
        )}
      </div>
      <div className="hud">
        <div className="spread">
          <Link href="/universe">
            <Map size={16} /> Map
          </Link>
          <small>
            {w.demo ? "Synthetic · " : ""}
            {w.name} {at && date(w.at)}
          </small>
          <div className="row">
            {data && (
              <button
                aria-label="Bookmark"
                className={data.bookmarks.includes(w.id) ? "active" : ""}
                onClick={async () => {
                  await api("/bookmark/" + w.id, {});
                  await refresh();
                }}
              >
                <Bookmark size={17} />
              </button>
            )}
            {!flat && (
              <button aria-label="Screenshot" onClick={snap}>
                <Camera size={18} />
              </button>
            )}
            <button onClick={() => open(!chat)}>
              <MessageCircle size={16} />
              {solo ? "Solo" : Object.keys(peers).length}
            </button>
          </div>
        </div>
        <details>
          <summary>Controls & sessions</summary>
          <p>
            Click to look · WASD move · Shift run · Space jump · F light · G fly
            · Ctrl descend · E interact · M map · Esc release / exit
          </p>
          <div className="row">
            <a href={"?solo=1"}>Solo</a>
            {data ? (
              <>
                <a href={"?live=1"}>Shared</a>
                <button
                  onClick={() =>
                    (location.search =
                      "?invite=" + crypto.randomUUID().replaceAll("-", ""))
                  }
                >
                  Invite room
                </button>
                {invite && (
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(location.href);
                      tell("Invite link copied");
                    }}
                  >
                    Copy invite link
                  </button>
                )}
              </>
            ) : (
              <Link href="/login">Sign in for multiplayer</Link>
            )}
          </div>
        </details>
        {chat && (
          <article className="chat">
            {solo ? (
              <p>Solo session. Sign in and choose Shared for multiplayer.</p>
            ) : (
              <>
                <small>
                  {online} · {alias}
                </small>
                {Object.keys(peers)
                  .filter((a) => a !== alias)
                  .map((a) => (
                    <div key={a}>
                      {a}{" "}
                      {["block", "report"].map((type) => (
                        <button
                          key={type}
                          onClick={() => send({ type, alias: a })}
                        >
                          {type}
                        </button>
                      ))}
                    </div>
                  ))}
                {messages.map((m, i) => (
                  <p key={i}>
                    {m.alias} · {m.text || m.type + " saved"}
                  </p>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const input = e.currentTarget.elements.namedItem(
                      "line",
                    ) as HTMLInputElement;
                    send({
                      type:
                        (
                          (e.nativeEvent as SubmitEvent)
                            .submitter as HTMLButtonElement
                        )?.value || "chat",
                      text: input.value,
                    });
                    input.value = "";
                  }}
                >
                  <input
                    name="line"
                    maxLength={240}
                    required
                    placeholder="Write anonymously…"
                  />
                  <button value="chat">Send</button>
                  <button value="note">Leave here</button>
                </form>
                <button onClick={() => send({ type: "chat", text: "✧" })}>
                  React ✧
                </button>
              </>
            )}
          </article>
        )}
      </div>
      <div className="guide">
        {notes
          .filter((n) => Math.hypot(n.pos[0] - pos[0], n.pos[2] - pos[2]) < 4)
          .map((n, i) => (
            <p key={i}>{n.text}</p>
          ))}
        <button onClick={action}>
          {Math.hypot(pos[0], pos[2] + 9) < 3 && next
            ? pulse
              ? "E · Travel to " + next.name
              : "Locked · Awaken the central beacon"
            : Math.hypot(pos[0], pos[2]) < 3
              ? pulse
                ? "Beacon lit · Approach the doorway"
                : "E · Awaken beacon"
              : hint || "Follow the lights · E to interact"}
        </button>
        <small>
          {pos.map((x) => x.toFixed(1)).join(" / ")}{" "}
          {flight ? "· Floating" : ""}
        </small>
      </div>
      <div className="pad">
        {["KeyA", "KeyW", "KeyS", "KeyD", "Space"].map((k, i) => (
          <button
            key={k}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              keys.current.add(k);
            }}
            onLostPointerCapture={() => keys.current.delete(k)}
          >
            {["←", "↑", "↓", "→", "Jump"][i]}
          </button>
        ))}
      </div>
    </div>
  );
}

function Clock({ reverse, frozen }: { reverse: boolean; frozen: boolean }) {
  const hand = useRef<T.Group>(null);
  useFrame((_, dt) => {
    if (!frozen && hand.current)
      hand.current.rotation.z += (reverse ? 1 : -1) * dt * 0.65;
  });
  return (
    <group position={[0, 4.57, -4]}>
      <mesh>
        <circleGeometry args={[0.87, 64]} />
        <meshBasicMaterial color="#ffebc5" />
      </mesh>
      {Array.from({ length: 13 }, (_, i) => (
        <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 13]}>
          <mesh position={[0, 0.72, 0.02]}>
            <boxGeometry args={[0.04, 0.13, 0.02]} />
            <meshBasicMaterial color="#252030" />
          </mesh>
        </group>
      ))}
      <group ref={hand}>
        <mesh position={[0, 0.31, 0.04]}>
          <boxGeometry args={[0.04, 0.66, 0.02]} />
          <meshBasicMaterial color="#282031" />
        </mesh>
      </group>
      <mesh position={[0.2, 0, 0.03]}>
        <boxGeometry args={[0.44, 0.06, 0.02]} />
        <meshBasicMaterial color="#242133" />
      </mesh>
    </group>
  );
}

function Dolly({ phase, variant }: { phase: number; variant: number }) {
  useFrame(({ camera }) => {
    const x = Math.sin(phase * Math.PI * 2 + variant) * 1.9;
    camera.position.set(
      x,
      1.8 + Math.sin(phase * Math.PI) * 1.6,
      11 - 18 * phase,
    );
    camera.lookAt(0, 2, -9);
  });
  return null;
}
export function Replay({
  features,
}: {
  features: {
    environment: { type: string | null };
    confidence: Record<string, number>;
  };
}) {
  const { reduced } = prefs();
  const [variant, choose] = useState(0),
    [phase, seek] = useState(0),
    [running, run] = useState(!reduced);
  const boxes = useMemo(
    () =>
      generate({
        biome: features.environment.type || "city",
        traits: Object.keys(features.confidence),
        seed: hash(JSON.stringify(features) + variant),
      }),
    [features, variant],
  );
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => seek((p) => Math.min(1, p + 0.002)), 32);
    return () => clearInterval(interval);
  }, [running]);
  useEffect(() => {
    if (phase >= 1) run(false);
  }, [phase]);
  return (
    <div>
      <div className="sky" style={{ height: 320 }}>
        <Canvas gl={{ preserveDrawingBuffer: true }}>
          <color attach="background" args={["#141325"]} />
          <fogExp2
            attach="fog"
            args={[["#645484", "#2e606f", "#884654"][variant], 0.034]}
          />
          <ambientLight intensity={1} />
          <directionalLight position={[-5, 8, 2]} intensity={2.2} />
          <Stars fade factor={2} count={1200} />
          <Tide />
          <Blocks items={boxes} light={false} />
          <Blocks items={boxes} light />
          <pointLight position={[0, 2, -7]} color="#ffcd92" intensity={64} />
          <Dolly phase={phase} variant={variant} />
        </Canvas>
      </div>
      <div className="row">
        <button
          onClick={() => {
            if (phase >= 1) seek(0);
            run(!running);
          }}
        >
          {running ? "Pause" : "Play"}
        </button>
        <input
          aria-label="Replay position"
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={phase}
          onChange={(e) => {
            run(false);
            seek(+e.target.value);
          }}
        />
        {[0, 1, 2].map((i) => (
          <button
            key={i}
            className={variant === i ? "active" : ""}
            onClick={() => choose(i)}
          >
            Variation {i + 1}
          </button>
        ))}
      </div>
      <small>
        Private artistic replay. The scenery and camera path are invented.
      </small>
    </div>
  );
}
