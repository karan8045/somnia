"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import {
  Menu,
  X,
  AudioLines,
  ArrowRight,
  Orbit,
  UserRound,
  Settings2,
} from "lucide-react";
import { api, prefs, base, Scene } from "../client";
import { Entrance } from "../entrance";
import { Journal, Recorder, Matches, Forgotten } from "../journal";
const Space = dynamic(() => import("../space"), {
  ssr: false,
  loading: () => <h2>Mapping the sky…</h2>,
});
const World = dynamic(() => import("../world"), { ssr: false });
const routes = [
  "Dashboard",
  "Record",
  "Journal",
  "Matches",
  "Universe",
  "Constellation",
  "Timeline",
  "Fingerprint",
  "Forgotten",
  "Experiment",
  "Profile",
  "Settings",
  "Research",
  "Onboarding",
];
function Sound({ seed }: { seed: number }) {
  const { sound } = prefs();
  useEffect(() => {
    if (!sound) return;
    const c = new AudioContext(),
      g = c.createGain(),
      pan = c.createStereoPanner();
    pan.pan.value = 0.32 * Math.sin(seed);
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(0.035, c.currentTime + 2);
    g.connect(pan).connect(c.destination);
    for (const ratio of [1, 1.502, 2, 2.996, 4.005]) {
      const osc = c.createOscillator();
      osc.frequency.value = (55 + (seed % 27)) * ratio;
      osc.connect(g);
      osc.start();
    }
    return () => {
      void c.close();
    };
  }, [sound, seed]);
  return (
    <button
      className={"sound " + (sound ? "active" : "")}
      aria-pressed={sound}
      onClick={() => prefs.setState({ sound: !sound })}
    >
      <AudioLines size={20} />
      Sound {sound ? "on" : "off"}
    </button>
  );
}
function Login({ target }: { target: string }) {
  const [register, toggle] = useState(target !== "login"),
    [err, fail] = useState("");
  return (
    <form
      className="panel auth"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("/auth", {
            ...Object.fromEntries(new FormData(e.currentTarget)),
            register,
          });
          location.replace(
            target === "login"
              ? "/dashboard"
              : location.pathname + location.search,
          );
        } catch (e) {
          fail((e as Error).message);
        }
      }}
    >
      <div className="label">Personal journal</div>
      <h2>{register ? "Create an account" : "Welcome back"}</h2>
      <label>
        Alias
        <input
          name="name"
          required
          pattern="[A-Za-z0-9_]{3,30}"
          title="3–30 letters, numbers or underscores"
          autoComplete="username"
        />
      </label>
      <label>
        Password
        <input
          required
          name="password"
          type="password"
          minLength={10}
          maxLength={128}
          placeholder="At least 10 characters"
          autoComplete={register ? "new-password" : "current-password"}
        />
      </label>
      <p role="alert">{err}</p>
      <button className="primary">
        {register ? "Create account" : "Sign in"} <ArrowRight size={16} />
      </button>
      <button type="button" onClick={() => toggle(!register)}>
        {register ? "Already registered? Sign in" : "Create an account"}
      </button>
      <Link href="/universe">Explore as a guest</Link>
    </form>
  );
}
function Settings({ profile, name }: { profile: boolean; name: string }) {
  const state = prefs();
  function update(data: Partial<typeof state>) {
    prefs.setState(data);
    localStorage.setItem(
      "prefs",
      JSON.stringify({ ...prefs.getState(), sound: false }),
    );
  }
  return (
    <section className="panel">
      <h2>{profile ? name : "Preferences"}</h2>
      <label>
        Graphics quality
        <select
          value={state.quality}
          onChange={(e) => update({ quality: e.target.value })}
        >
          {["Low", "Medium", "High", "Cinematic"].map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
      </label>
      {(["reduced", "filter", "flat"] as const).map((k, i) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={state[k]}
            onChange={(e) => update({ [k]: e.target.checked })}
          />
          {
            [
              "Reduce motion",
              "Hide nightmare entries in the journal",
              "Use 2D exploration",
            ][i]
          }
        </label>
      ))}
      <p>
        New dreams are private. Change sharing or withdraw consent from each
        dream in your journal.
      </p>
      {name && (
        <div className="row">
          <a
            className="button"
            download="somnia.json"
            href={base() + "/export"}
          >
            Export data
          </a>
          <button
            onClick={async () => {
              await api("/logout", {});
              sessionStorage.clear();
              location.replace("/");
            }}
          >
            Sign out
          </button>
          <button
            className="danger"
            onClick={async () => {
              if (
                confirm(
                  "Permanently delete your journal, responses and account?",
                )
              ) {
                await api("/account", undefined, "DELETE");
                sessionStorage.clear();
                location.replace("/");
              }
            }}
          >
            Delete account
          </button>
        </div>
      )}
    </section>
  );
}
function Info({ research }: { research: boolean }) {
  const [stats, set] = useState<any>();
  useEffect(() => {
    if (research)
      api("/research")
        .then(set)
        .catch(() => set(null));
  }, [research]);
  return (
    <section className="panel">
      <div className="label">{research ? "Research" : "An introduction"}</div>
      <h2>{research ? "Patterns across dreams" : "How it works"}</h2>
      {stats && (
        <p>
          {stats.contributions} opted-in entries · {stats.locations} shared
          locations · {stats.synthetic} synthetic examples counted separately
        </p>
      )}
      <h3>Remember a fragment</h3>
      <p>
        Write down whatever stayed with you. Your journal starts private. The
        local extractor looks for supported words and phrases. You can correct
        its findings.
      </p>
      <h3>Choose what to share</h3>
      <p>
        Opt in to compare features with other people. Similarity combines
        language, setting, architecture, objects, feelings, unusual physics and
        events. Missing categories are skipped. Scores describe algorithmic
        overlap only. They offer no evidence of shared consciousness.
      </p>
      <h3>Walk through a shared place</h3>
      <p>
        Two independent accounts must contribute a detail before it shapes a
        shared location. The scenery is an artistic interpretation. Synthetic
        examples have a separate universe.
      </p>
      <Link className="button primary" href="/record">
        Record a dream <ArrowRight size={16} />
      </Link>
    </section>
  );
}
export default function App() {
  const path = usePathname(),
    [, route, id] = path.split("/"),
    router = useRouter();
  const [menu, toggle] = useState(false),
    [journal, set] = useState<any>(),
    [worlds, load] = useState<Scene[]>([]),
    [err, fail] = useState("");
  const { reduced } = prefs();
  const world = worlds.find((w) => w.id === id);
  function refresh() {
    return Promise.all([
      api("/session")
        .then(set)
        .catch(() => set(null)),
      api("/worlds").then(load),
    ]).catch(() =>
      fail("The service is unavailable. Check your connection and try again."),
    );
  }
  useEffect(() => {
    prefs.setState({
      reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      ...JSON.parse(localStorage.getItem("prefs") || "{}"),
    });
    if (!document.createElement("canvas").getContext("webgl2"))
      prefs.setState({ flat: true });
  }, []);
  useEffect(() => {
    toggle(false);
    fail("");
    void refresh();
  }, [path]);
  useEffect(() => {
    function error(e: PromiseRejectionEvent) {
      fail(e.reason?.message || "Action failed");
    }
    addEventListener("unhandledrejection", error);
    return () => removeEventListener("unhandledrejection", error);
  }, []);
  const locked = [
    "dashboard",
    "journal",
    "record",
    "dream",
    "matches",
    "experiment",
    "forgotten",
    "profile",
    "fingerprint",
  ].includes(route);
  function content() {
    if (journal === undefined) return <p>Opening the archive…</p>;
    if (!journal && (locked || route === "login"))
      return <Login target={route} />;
    if (["login", "profile", "settings"].includes(route))
      return <Settings profile={route !== "settings"} name={journal?.name} />;
    if (route === "onboarding" || route === "research")
      return <Info research={route === "research"} />;
    if (route === "record")
      return (
        <Recorder
          whisper={journal.whisper}
          name={journal.name}
          refresh={refresh}
        />
      );
    if (["journal", "dashboard", "dream"].includes(route))
      return (
        <Journal
          data={journal}
          id={id}
          dashboard={route === "dashboard"}
          worlds={worlds}
          refresh={refresh}
        />
      );
    if (["matches", "experiment"].includes(route))
      return (
        <Matches
          data={journal}
          blind={route === "experiment"}
          refresh={refresh}
        />
      );
    if (route === "forgotten")
      return <Forgotten data={journal} refresh={refresh} />;
    if (
      ["universe", "timeline", "constellation", "fingerprint"].includes(route)
    )
      return <Space route={route} worlds={worlds} data={journal} />;
    if (route === "world" && world)
      return (
        <World
          key={id}
          world={world}
          worlds={worlds}
          data={journal}
          refresh={refresh}
        />
      );
    return (
      <section className="panel">
        <h2>Place unavailable</h2>
        <Link href="/universe">Return to the universe</Link>
      </section>
    );
  }
  return (
    <div
      className={
        (!route ? "home " : "") +
        (route === "world" ? "playing " : "") +
        (reduced ? "still" : "")
      }
    >
      {route !== "world" && (
        <header>
          <Link className="brand" href="/">
            <img src="/icon.svg" alt="" />
            SOMNIA
          </Link>
          <nav>
            {["Universe", "Journal", "Research"].map((n) => (
              <Link
                key={n}
                className={route === n.toLowerCase() ? "current" : ""}
                href={"/" + n.toLowerCase()}
              >
                {n}
              </Link>
            ))}
          </nav>
          <div className="row">
            <Link
              className="button signin"
              href={journal ? "/dashboard" : "/login"}
            >
              <UserRound size={15} />
              {journal?.name || "Sign in"}
            </Link>
            <button
              className="menu"
              aria-label="Menu"
              onClick={() => toggle(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
      )}
      {menu && (
        <aside>
          {routes.map((n) => (
            <Link
              key={n}
              onClick={() => toggle(false)}
              href={"/" + n.toLowerCase()}
            >
              {n === "Forgotten"
                ? "Forgotten Room"
                : n === "Onboarding"
                  ? "How it works"
                  : n}
            </Link>
          ))}
        </aside>
      )}
      {!route ? (
        <Entrance />
      ) : (
        <motion.main
          key={path}
          initial={{ opacity: reduced ? 1 : 0 }}
          animate={{ opacity: 1 }}
        >
          {content()}
        </motion.main>
      )}
      <Sound seed={world?.seed || 0} />
      {err && route && (
        <button
          className="error"
          role="alert"
          onClick={() => {
            fail("");
            void refresh();
          }}
        >
          {err} · Retry
        </button>
      )}
    </div>
  );
}
