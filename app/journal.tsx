import dynamic from "next/dynamic";
const Replay = dynamic(() => import("./world").then((m) => m.Replay), {
  ssr: false,
});
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import {
  ArrowUpRight,
  Mic,
  PenLine,
  LockKeyhole,
  ChevronRight,
} from "lucide-react";
import { api, prefs, date, Scene, base } from "./client";
type Props = { data: any; refresh: () => Promise<unknown> };
const prompts = [
  "Where were you?",
  "What did the sky look like?",
  "Were you alone?",
  "Did you recognize anyone?",
  "What felt unusual?",
  "What emotion did you experience?",
  "Did the laws of physics behave normally?",
  "Have you visited this place before?",
];
function Privacy({ value, set }: { value: string; set: (v: string) => void }) {
  return (
    <div>
      <label>
        <LockKeyhole size={15} /> Visibility
        <select value={value} onChange={(e) => set(e.target.value)}>
          <option value="private">Private</option>
          <option value="anonymous">Anonymous matching</option>
          <option value="public">Public contribution</option>
        </select>
      </label>
      <small>
        {value === "private"
          ? "Only you can read this entry. Excluded from matching."
          : value === "anonymous"
            ? "Allow anonymous feature comparison and shared landscapes for participants. Your text stays private."
            : "Allow matching and public landscapes, including contribution dates and shared features. Your text stays private."}
      </small>
    </div>
  );
}
export function Recorder({
  whisper,
  name,
  refresh,
  entry,
  close,
}: {
  whisper?: boolean;
  name: string;
  refresh: Props["refresh"];
  entry?: any;
  close?: () => void;
}) {
  const key = "draft:" + name + ":" + (entry?.id || "new");
  const [draft, change] = useState<any>(
    () =>
      JSON.parse(sessionStorage.getItem(key) || "null") || {
        text: entry?.text || "",
        meta: entry?.meta || { date: new Date().toLocaleDateString("sv-SE") },
        visibility: entry?.visibility || "private",
        omit: entry?.omit || [],
      },
  );
  const [busy, wait] = useState(false),
    [prompt, next] = useState(0),
    [listening, listen] = useState(false);
  const speech = useRef<any>(null),
    router = useRouter();
  const { text, meta, visibility } = draft;
  function update(p: any) {
    change((d: any) => ({ ...d, ...p }));
  }
  function detail(p: any) {
    update({ meta: { ...meta, ...p } });
  }
  useEffect(() => {
    sessionStorage.setItem(key, JSON.stringify(draft));
  }, [draft, key]);
  useEffect(() => () => speech.current?.abort(), []);
  async function dictate() {
    if (listening) return speech.current?.stop();
    if (whisper) {
      if (
        !confirm(
          "Record up to 90 seconds and send audio to this Somnia server for local transcription?",
        )
      )
        return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream),
        chunks: Blob[] = [];
      const timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 90000);
      function release() {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
      }
      speech.current = {
        stop: () => recorder.stop(),
        abort: () => {
          recorder.onstop = null;
          release();
        },
      };
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        release();
        listen(false);
        wait(true);
        try {
          const r = await fetch(base() + "/transcribe", {
            method: "POST",
            credentials: "include",
            headers: { "X-Somnia": "1" },
            body: new Blob(chunks, { type: recorder.mimeType }),
          });
          if (!r.ok) throw Error("Audio transcription failed");
          const transcript = await r.json();
          change((d: any) => ({
            ...d,
            text: (d.text + " " + transcript).trim(),
          }));
        } finally {
          wait(false);
        }
      };
      recorder.start();
      listen(true);
      return;
    }
    const Speech =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!Speech)
      return alert(
        "Voice recognition is unavailable in this browser. You can use keyboard dictation.",
      );
    if (
      !confirm(
        "Your browser may send audio to its speech provider. Continue with dictation?",
      )
    )
      return;
    const mic = (speech.current = new Speech());
    mic.lang = navigator.language;
    mic.continuous = true;
    mic.onresult = (e: any) =>
      change((d: any) => ({
        ...d,
        text: (d.text + " " + e.results[e.resultIndex][0].transcript).trim(),
      }));
    mic.onend = () => listen(false);
    mic.onerror = (e: any) => {
      if (e.error !== "aborted") alert(e.error);
    };
    mic.start();
    listen(true);
  }
  async function save() {
    wait(true);
    try {
      const d = await api(
        entry ? "/dreams/" + entry.id : "/dreams",
        draft,
        entry ? "PATCH" : "POST",
      );
      sessionStorage.removeItem(key);
      await refresh();
      close?.();
      router.push("/dream/" + d.id);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel">
      <span className="label">Dream journal</span>
      <h2>What do you remember?</h2>
      <textarea
        aria-label="Dream"
        autoFocus
        rows={6}
        maxLength={6000}
        placeholder="A place, a feeling, a single detail…"
        value={text}
        onChange={(e) => update({ text: e.target.value, omit: [] })}
      />
      <div className="spread">
        <button onClick={() => next((prompt + 1) % prompts.length)}>
          {prompts[prompt]} <ChevronRight size={14} />
        </button>
        <button onClick={dictate}>
          <Mic size={16} />
          {listening ? "Stop" : whisper ? "Record voice" : "Dictate"}
        </button>
      </div>
      <details>
        <summary>Details & remembered layout</summary>
        <div className="fields">
          <label>
            Dream date
            <input
              type="date"
              value={meta.date}
              onChange={(e) => detail({ date: e.target.value })}
            />
          </label>
          {["lucidity", "intensity", "clarity"].map((k) => (
            <label key={k}>
              {k} · {meta[k] ?? 3}
              <input
                type="range"
                min={0}
                max={5}
                value={meta[k] ?? 3}
                onChange={(e) => detail({ [k]: +e.target.value })}
              />
            </label>
          ))}
          <label>
            Minutes
            <input
              type="number"
              min="0"
              max="1440"
              value={meta.minutes || ""}
              onChange={(e) => detail({ minutes: +e.target.value })}
            />
          </label>
          <label>
            Perspective
            <select
              value={meta.perspective || "unknown"}
              onChange={(e) => detail({ perspective: e.target.value })}
            >
              {["unknown", "first", "third"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {["recurring", "nightmare"].map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={!!meta[k]}
                onChange={(e) => detail({ [k]: e.target.checked })}
              />
              {k}
            </label>
          ))}
        </div>
        <p>Sketch the floor plan by marking occupied squares.</p>
        <div className="gridmap">
          {Array.from({ length: 100 }, (_, i) => {
            const layout = meta.layout || [];
            return (
              <button
                key={i}
                aria-label={"Tile " + i}
                aria-pressed={layout.includes(i)}
                onClick={() =>
                  detail({
                    layout: layout.includes(i)
                      ? layout.filter((n: number) => n !== i)
                      : [...layout, i],
                  })
                }
              />
            );
          })}
        </div>
      </details>
      <Privacy
        value={visibility}
        set={(visibility) => update({ visibility })}
      />
      {entry && (
        <details>
          <summary>Exclude extracted labels</summary>
          {Object.keys(entry.features.confidence).map((t) => (
            <label key={t}>
              <input
                type="checkbox"
                checked={draft.omit.includes(t)}
                onChange={(e) =>
                  update({
                    omit: e.target.checked
                      ? [...draft.omit, t]
                      : draft.omit.filter((x: string) => x !== t),
                  })
                }
              />
              {t}
            </label>
          ))}
        </details>
      )}
      <div className="spread">
        <small>Draft saved in this tab</small>
        <button
          className="primary"
          disabled={!text.trim() || busy || listening}
          onClick={save}
        >
          {busy ? "Analyzing…" : entry ? "Save changes" : "Save dream"}{" "}
          <ArrowUpRight size={16} />
        </button>
      </div>
      {entry && (
        <button
          onClick={() => {
            sessionStorage.removeItem(key);
            close?.();
          }}
        >
          Discard changes
        </button>
      )}
    </section>
  );
}
export function Journal({
  data,
  id,
  dashboard,
  refresh,
  worlds,
}: Props & { id?: string; dashboard: boolean; worlds: Scene[] }) {
  const router = useRouter(),
    [edit, toggle] = useState(false),
    [replay, showReplay] = useState(false),
    [search, find] = useState(""),
    { filter } = prefs();
  const ds = data.dreams,
    d = ds.find((a: any) => a.id === id);
  const counts: Record<string, number> = {};
  for (const a of ds)
    for (const k of Object.keys(a.features.confidence))
      counts[k] = (counts[k] || 0) + 1;
  if (id && !d) return <Link href="/journal">Entry unavailable · Return</Link>;
  if (d && edit)
    return (
      <Recorder
        name={data.name}
        entry={d}
        whisper={data.whisper}
        refresh={refresh}
        close={() => toggle(false)}
      />
    );
  if (d)
    return (
      <section className="panel">
        <Link href="/journal">← Journal</Link>
        <div className="label">
          {date(d.created)} · {d.visibility}
        </div>
        <h2>Dream analysis</h2>
        <p className="story">{d.text}</p>
        <div className="row">
          <button className="primary" onClick={() => toggle(true)}>
            Edit dream & sharing
          </button>
          <Link className="button" href="/matches">
            Matches
          </Link>
        </div>
        {!prefs.getState().flat && (
          <button onClick={() => showReplay(!replay)}>
            {replay ? "Close replay" : "Replay this dream"}
          </button>
        )}
        {replay && <Replay features={d.features} />}
        <h3>Extracted details</h3>
        <small>
          Word matches can miss context. Confidence is a heuristic. Correct the
          text or exclude labels in Edit.
        </small>
        {Object.entries(d.features)
          .filter(
            ([k]) =>
              !["model", "confidence", "extraction", "recurrence"].includes(k),
          )
          .map(([k, v]: any) => (
            <div className="line" key={k}>
              <b>{k.replaceAll("_", " ")}</b>
              <span>
                {(Array.isArray(v) ? v : Object.values(v).filter(Boolean))
                  .map(
                    (x: string) =>
                      x +
                      " · " +
                      Math.round(d.features.confidence[x] * 100) +
                      "%",
                  )
                  .join(", ") || "Unknown"}
              </span>
            </div>
          ))}
        <small>
          {d.features.model} · {d.features.extraction}
        </small>
        <button
          className="danger"
          onClick={async () => {
            if (confirm("Delete this dream and remove its contribution?")) {
              await api("/dreams/" + id, undefined, "DELETE");
              sessionStorage.removeItem("draft:" + data.name + ":" + id);
              await refresh();
              router.push("/journal");
            }
          }}
        >
          Delete dream
        </button>
      </section>
    );
  return (
    <section className="panel">
      <div className="label">
        {data.name} · {ds.length} entries
      </div>
      <h2>{dashboard ? "Your dream archive" : "Dream journal"}</h2>
      <div className="row">
        <Link className="button primary" href="/record">
          <PenLine size={16} />
          Record a dream
        </Link>
        <Link href="/matches">{data.matches.length} matches</Link>
        <Link href="/fingerprint">Fingerprint</Link>
        <Link href="/forgotten">Forgotten Room</Link>
      </div>
      {dashboard && (
        <>
          <p>
            Recurring details ·{" "}
            {Object.keys(counts)
              .filter((t) => counts[t] > 1)
              .join(", ") || "None yet"}
          </p>
          {worlds
            .filter((w) => data.bookmarks.includes(w.id))
            .map((w) => (
              <Link key={w.id} href={"/world/" + w.id}>
                ★ {w.name}
              </Link>
            ))}
        </>
      )}
      <input
        type="search"
        placeholder="Search your journal"
        value={search}
        onChange={(e) => find(e.target.value)}
      />
      {!ds.length && <p>Your first entry can be as short as a single image.</p>}
      {filter && ds.some((d: any) => d.meta.nightmare) && (
        <Link href="/settings">Nightmares hidden · Change settings</Link>
      )}
      {ds
        .filter(
          (a: any) =>
            (!filter || !a.meta.nightmare) &&
            a.text.toLowerCase().includes(search.toLowerCase()),
        )
        .map((a: any) => (
          <Link className="entry" key={a.id} href={"/dream/" + a.id}>
            <small>
              {a.meta.date || date(a.created)} · {a.visibility}
            </small>
            <h3>
              {a.text.slice(0, 105)}
              {a.text.length > 105 ? "…" : ""}
            </h3>
          </Link>
        ))}
    </section>
  );
}
export function Matches({ data, blind, refresh }: Props & { blind: boolean }) {
  const list = data.matches.filter((m: any) => !blind || m.score >= 65);
  return (
    <section className="panel">
      <div className="label">Shared features</div>
      <h2>{blind ? "Blind reconstruction" : "Dream matches"}</h2>
      <Link href={blind ? "/matches" : "/experiment"}>
        {blind ? "All matches" : "Blind reconstruction"} →
      </Link>
      <p>
        {blind
          ? "At 65% overlap or higher, answer independently. Leave blanks for details you don’t remember. Only both locked submissions unlock comparison."
          : "These scores measure algorithmic similarity. They cannot establish a supernatural connection."}
      </p>
      {!list.length && (
        <p>
          No eligible pair yet.{" "}
          <Link href="/journal">Review sharing in your journal</Link>
        </p>
      )}
      {list.map((m: any) => (
        <article key={m.id}>
          <h3>
            {m.score}% similarity · {m.evidence} evidence
          </h3>
          <Link href={"/dream/" + m.dream}>
            {data.dreams.find((d: any) => d.id === m.dream)?.text.slice(0, 80)}{" "}
            ↗
          </Link>
          <p>Recorded overlap · {m.shared.join(", ")}</p>
          {m.different && (
            <p>Differences · {m.different.join(", ") || "None detected"}</p>
          )}
          {m.date && <small>Submitted {date(m.date)}</small>}
          {blind ? (
            !m.locked ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  await api("/experiment/" + m.id, {
                    answers: form.getAll("answer"),
                    consent: true,
                  });
                  await refresh();
                }}
              >
                {m.questions.map((q: string) => (
                  <label key={q}>
                    {q}
                    <input
                      name="answer"
                      maxLength={240}
                      placeholder="I don’t remember"
                    />
                  </label>
                ))}
                <label>
                  <input type="checkbox" required />
                  Share my locked answers with this participant once both agree.
                </label>
                <button className="primary">Lock answers</button>
              </form>
            ) : m.other ? (
              <>
                <h3>New recollections</h3>
                {m.questions.map((q: string, i: number) => {
                  const a = m.locked.answers[i],
                    b = m.other.answers[i];
                  return (
                    <p key={q}>
                      {q}
                      <br />
                      {a} / {b} ·{" "}
                      {[a, b].includes("Unknown")
                        ? "Unknown"
                        : a.toLowerCase() === b.toLowerCase()
                          ? "Match"
                          : "Different wording"}
                    </p>
                  );
                })}
              </>
            ) : (
              <p>Locked · Waiting for the other dreamer</p>
            )
          ) : (
            <>
              <details>
                <summary>How this score works</summary>
                <p>
                  Cosine similarity and rarity-weighted feature overlap,
                  averaged by available weights. Less common shared labels
                  include {m.rare.join(", ") || "none"}.
                </p>
                {Object.entries(m.breakdown).map(([k, [v, w]]: any) => (
                  <div className="line" key={k}>
                    {k}{" "}
                    <span>
                      {Math.round(v * 100)}% · weight {w}
                    </span>
                  </div>
                ))}
              </details>
              <Link href={"/world/" + m.world}>Enter shared world →</Link>
            </>
          )}
        </article>
      ))}
    </section>
  );
}
export function Forgotten({ data, refresh }: Props) {
  const [text, type] = useState(""),
    [ideas, set] = useState<string[]>([]);
  return (
    <section className="panel">
      <h2>The Forgotten Room</h2>
      <p>
        These alternatives are speculative. Invented details are stored
        separately from your memories.
      </p>
      <input
        placeholder="A red door…"
        value={text}
        maxLength={400}
        onChange={(e) => {
          type(e.target.value);
          set([]);
        }}
      />
      <button
        className="primary"
        disabled={!text.trim()}
        onClick={async () => set(await api("/fragments", { text }))}
      >
        Reconstruct
      </button>
      {ideas.map((s, i) => (
        <button
          key={s}
          onClick={async () => {
            await api("/fragments", { text, choice: i });
            set([]);
            await refresh();
          }}
        >
          {s} · Save
        </button>
      ))}
      {data.fragments.map((f: any, i: number) => (
        <article key={i}>
          {f.fragment}
          <p>Speculation · {f.reconstruction}</p>
        </article>
      ))}
    </section>
  );
}
