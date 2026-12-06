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

// =====================================================
// SUPABASE - dipakai bila dua variabel ini diisi
// =====================================================
// /tmp di Vercel hanya berlaku untuk satu instance, jadi status alat dan jadwal
// bisa hilang. Untuk mode cloud, data disimpan di satu tabel kunci-nilai.
// Kunci layanan hanya hidup di server, tidak pernah sampai ke browser.
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const useSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

function supabaseHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    "Content-Type": "application/json",
    // Supabase menolak kunci rahasia bila permintaan terlihat berasal dari
    // browser. Tandai jelas sebagai server supaya tidak salah dideteksi.
    "User-Agent": "agropuma-server/1.0",
  };
}

function keyOf(parts: string[]) {
  return parts.join("/");
}

async function supabaseRead(key: string): Promise<unknown | null> {
  const filter = `(path.eq.${encodeURIComponent(key)},path.like.${encodeURIComponent(`${key}/`)}*)`;
  const url = `${SUPABASE_URL}/rest/v1/agropuma_store?select=path,value&or=${filter}`;
  const response = await fetch(url, { headers: supabaseHeaders(), cache: "no-store" });
  if (!response.ok) throw new Error(`baca Supabase gagal (${response.status})`);

  const rows = (await response.json()) as { path: string; value: unknown }[];
  if (rows.length === 0) return null;

  const exact = rows.find((row) => row.path === key);
  if (exact) return exact.value ?? null;

  // Tidak ada nilai persis, jadi baris di bawah kunci ini disusun jadi objek.
  const tree: Json = {};
  for (const row of rows) {
    const parts = row.path.slice(key.length + 1).split("/");
    let node = tree;
    for (const part of parts.slice(0, -1)) {
      if (!node[part] || typeof node[part] !== "object") node[part] = {};
      node = node[part] as Json;
    }
    node[parts[parts.length - 1]] = row.value;
  }
  return tree;
}

async function supabaseWrite(key: string, value: unknown) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/agropuma_store`, {
    method: "POST",
    headers: {
      ...supabaseHeaders(),
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([{ path: key, value, updated_at: new Date().toISOString() }]),
  });
  if (!response.ok) throw new Error(`tulis Supabase gagal (${response.status})`);
}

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
  if (useSupabase) {
    try {
      return (await supabaseRead(keyOf(parts))) as T | null;
    } catch (error) {
      console.error("[localStore] gagal membaca Supabase", error);
      return null;
    }
  }
  return walk(await load(), parts) as T | null;
}

export function mergeLocal(parts: string[], patch: Json) {
  if (useSupabase) {
    const key = keyOf(parts);
    return supabaseRead(key)
      .then((current) => {
        const base = current && typeof current === "object" ? (current as Json) : {};
        return supabaseWrite(key, { ...base, ...patch });
      })
      .catch((error) => {
        console.error("[localStore] gagal menulis Supabase", error);
      });
  }

  return write((tree) => {
    Object.assign(walkCreate(tree, parts), patch);
  });
}

export function setLocal(parts: string[], value: Json) {
  if (useSupabase) {
    return supabaseWrite(keyOf(parts), value).catch((error) => {
      console.error("[localStore] gagal menulis Supabase", error);
    });
  }

  return write((tree) => {
    const parent = walkCreate(tree, parts.slice(0, -1));
    parent[parts[parts.length - 1]] = value;
  });
}