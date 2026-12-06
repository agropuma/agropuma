import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type Json = Record<string, unknown>;

type Holder = { cache: Json | null; chain: Promise<void> };

// Next dev menyusun tiap route sebagai bundel terpisah, jadi variabel modul
// bisa lahir lebih dari sekali. Simpan keadaan di globalThis agar semua route
// membaca data dan antrean tulis yang sama.
const HOLDER_KEY = "__agropumaLocalStore";
const store = globalThis as unknown as Record<string, Holder | undefined>;
const holder: Holder = store[HOLDER_KEY] ?? { cache: null, chain: Promise.resolve() };
store[HOLDER_KEY] = holder;

// Data lokal untuk mode tanpa Firebase. Satu berkas JSON di folder proyek,
// supaya heartbeat dan jadwal tetap hidup setelah server dev restart.
// Di Vercel folder proyek hanya bisa dibaca, jadi pakai /tmp yang bisa ditulis.
const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "agropuma")
  : path.join(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "agropuma.json");

async function load(): Promise<Json> {
  if (holder.cache) return holder.cache;
  try {
    holder.cache = JSON.parse(await readFile(FILE, "utf8")) as Json;
  } catch {
    holder.cache = {};
  }
  return holder.cache;
}

function walk(tree: Json, parts: string[]): unknown {
  let node: unknown = tree;
  for (const part of parts) {
    if (!node || typeof node !== "object") return null;
    node = (node as Json)[part];
  }
  return node ?? null;
}

function walkCreate(tree: Json, parts: string[]): Json {
  let node = tree;
  for (const part of parts) {
    const next = node[part];
    if (!next || typeof next !== "object") node[part] = {};
    node = node[part] as Json;
  }
  return node;
}

// Penulisan diantrekan agar dua permintaan tidak saling menimpa.
function write(mutate: (tree: Json) => void) {
  holder.chain = holder.chain
    .then(async () => {
      const tree = await load();
      mutate(tree);
      await mkdir(path.dirname(FILE), { recursive: true });
      await writeFile(FILE, JSON.stringify(tree, null, 2), "utf8");
    })
    .catch((error) => {
      console.error("[localStore] gagal menulis", error);
    });
  return holder.chain;
}

export async function readLocal<T>(parts: string[]): Promise<T | null> {
  return walk(await load(), parts) as T | null;
}

export function mergeLocal(parts: string[], patch: Json) {
  return write((tree) => {
    Object.assign(walkCreate(tree, parts), patch);
  });
}

export function setLocal(parts: string[], value: Json) {
  return write((tree) => {
    const parent = walkCreate(tree, parts.slice(0, -1));
    parent[parts[parts.length - 1]] = value;
  });
}
