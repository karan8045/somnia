import { create } from "zustand";
export const base = () =>
  process.env.NEXT_PUBLIC_API || "http://" + location.hostname + ":8000";
export async function api(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
) {
  const r = await fetch(base() + path, {
    credentials: "include",
    method,
    headers: { "content-type": "application/json", "X-Somnia": "1" },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await r.json();
  if (!r.ok)
    throw Error(
      typeof result.detail === "string"
        ? result.detail
        : result.detail?.[0]?.msg || "Please check your input.",
    );
  return result;
}
export type Scene = {
  id: string;
  name: string;
  biome: string;
  seed: number;
  traits: string[];
  count: number;
  coordinates: number[];
  emotions: string[];
  description: string;
  demo: boolean;
  history: Scene[];
  at: number;
  provenance: Record<string, number>;
  gravity: number;
  independent: number;
  stars: { id: string; traits: string[]; at: number }[];
};
export const prefs = create<{
  quality: string;
  reduced: boolean;
  filter: boolean;
  flat: boolean;
  sound: boolean;
}>()(() => ({
  quality: "High",
  reduced: false,
  filter: true,
  flat: false,
  sound: false,
}));
export function snap() {
  const canvas = document.querySelector("canvas");
  if (!canvas) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL();
  a.download = "somnia.png";
  a.click();
}
export const date = (s: number) =>
  new Date(s * 1000).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export function hash(t: string) {
  return [...t].reduce(
    (n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0,
    2166136261,
  );
}
export function rng(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
