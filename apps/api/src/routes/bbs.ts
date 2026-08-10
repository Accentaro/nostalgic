import { Hono } from "hono";

type Bindings = {
  DB: D1Database;
};

type GuestbookEntry = {
  id: string;
  author: string;
  message: string;
  selects: string | null;
  created_at: string;
};

const app = new Hono<{ Bindings: Bindings }>();

const GUESTBOOK_ID = "benjiisworld";
const SERVICE_ID = `bbs:${GUESTBOOK_ID}`;
const MESSAGE_SERVICE_ID = `${SERVICE_ID}:messages`;
const GUESTBOOK_URL = "https://benjiisworld.com/guestbook";
const ENTRIES_PER_PAGE = 20;

async function visitorHash(request: Request) {
  const ip =
    request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "unknown";
  const userAgent = request.headers.get("User-Agent") || "unknown";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${ip}:${userAgent}`)
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function ensureGuestbook(db: D1Database) {
  await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO services (id, type, url, metadata, created_at) VALUES (?, ?, ?, ?, datetime('now'))"
      )
      .bind(SERVICE_ID, "bbs", GUESTBOOK_URL, JSON.stringify({ title: "Benjii's guestbook" })),
    db
      .prepare("INSERT OR IGNORE INTO url_mappings (type, url, service_id) VALUES (?, ?, ?)")
      .bind("bbs", GUESTBOOK_URL, GUESTBOOK_ID),
  ]);
}

function websiteFrom(selects: string | null) {
  if (!selects) return null;

  try {
    const value = JSON.parse(selects) as { website?: unknown };
    return typeof value.website === "string" ? value.website : null;
  } catch {
    return null;
  }
}

function normaliseWebsite(value: unknown) {
  if (typeof value !== "string" || value.trim() === "") return null;

  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

app.get("/", async (c) => {
  const db = c.env.DB;
  await ensureGuestbook(db);

  const requestedPage = Number(c.req.query("page") || "1");
  const page = Number.isFinite(requestedPage) ? Math.max(1, Math.floor(requestedPage)) : 1;
  const offset = (page - 1) * ENTRIES_PER_PAGE;
  const userHash = await visitorHash(c.req.raw);

  const [count, ownEntry, entries] = await Promise.all([
    db
      .prepare("SELECT COUNT(*) AS count FROM bbs_messages WHERE service_id = ?")
      .bind(MESSAGE_SERVICE_ID)
      .first<{ count: number }>(),
    db
      .prepare("SELECT id FROM bbs_messages WHERE service_id = ? AND user_hash = ? LIMIT 1")
      .bind(MESSAGE_SERVICE_ID, userHash)
      .first(),
    db
      .prepare(
        "SELECT id, author, message, selects, created_at FROM bbs_messages WHERE service_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
      )
      .bind(MESSAGE_SERVICE_ID, ENTRIES_PER_PAGE, offset)
      .all<GuestbookEntry>(),
  ]);

  const total = count?.count || 0;
  return c.json({
    success: true,
    data: {
      entries: entries.results.map((entry) => ({ ...entry, website: websiteFrom(entry.selects) })),
      page,
      total,
      totalPages: Math.max(1, Math.ceil(total / ENTRIES_PER_PAGE)),
      canPost: !ownEntry,
    },
  });
});

app.post("/", async (c) => {
  const db = c.env.DB;
  await ensureGuestbook(db);

  const body = await c.req
    .json<{ author?: unknown; website?: unknown; message?: unknown }>()
    .catch(() => ({}) as { author?: unknown; website?: unknown; message?: unknown });
  const author =
    typeof body.author === "string" && body.author.trim()
      ? body.author.trim().slice(0, 40)
      : "Anonymous";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const website = normaliseWebsite(body.website);

  if (!message) return c.json({ error: "Please write a message first." }, 400);
  if (message.length > 600) return c.json({ error: "Messages can be up to 600 characters." }, 400);
  if (website === undefined)
    return c.json({ error: "Please use a full http:// or https:// website address." }, 400);

  const userHash = await visitorHash(c.req.raw);
  const existingEntry = await db
    .prepare("SELECT id FROM bbs_messages WHERE service_id = ? AND user_hash = ? LIMIT 1")
    .bind(MESSAGE_SERVICE_ID, userHash)
    .first();

  if (existingEntry) return c.json({ error: "You've already signed this guestbook." }, 409);

  await db
    .prepare(
      "INSERT INTO bbs_messages (id, service_id, author, message, selects, user_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))"
    )
    .bind(
      crypto.randomUUID(),
      MESSAGE_SERVICE_ID,
      author,
      message,
      website ? JSON.stringify({ website }) : null,
      userHash
    )
    .run();

  return c.json({ success: true });
});

export default app;
