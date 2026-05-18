const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const rootDir = __dirname;
const dataDir = path.join(rootDir, "data");
const dbPath = path.join(dataDir, "db.json");
const port = Number(process.env.PORT || 4174);
const adminToken = process.env.ADMIN_TOKEN || "wedding-admin";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

async function readDb() {
  const raw = await fs.readFile(dbPath, "utf8");
  return JSON.parse(raw);
}

async function writeDb(db) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(dbPath, JSON.stringify(db, null, 2), "utf8");
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendText(res, status, message) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(message);
}

async function parseBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  const raw = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error("Invalid JSON body");
    error.status = 400;
    throw error;
  }
}

function requireAdmin(req) {
  return req.headers["x-admin-token"] === adminToken;
}

function cleanText(value, maxLength) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

async function handleApi(req, res, url) {
  if (url.pathname === "/api/health") {
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (url.pathname === "/api/config" && req.method === "GET") {
    const db = await readDb();
    sendJson(res, 200, db.config);
    return true;
  }

  if (url.pathname === "/api/config" && req.method === "PUT") {
    if (!requireAdmin(req)) {
      sendJson(res, 401, { error: "Missing or invalid admin token" });
      return true;
    }

    const body = await parseBody(req);
    const db = await readDb();
    db.config = {
      ...db.config,
      brideName: cleanText(body.brideName, 60) || db.config.brideName,
      groomName: cleanText(body.groomName, 60) || db.config.groomName,
      weddingDate: cleanText(body.weddingDate, 80) || db.config.weddingDate,
      displayDate: cleanText(body.displayDate, 80) || db.config.displayDate,
      displayTime: cleanText(body.displayTime, 80) || db.config.displayTime,
      venue: cleanText(body.venue, 140) || db.config.venue,
      mapQuery: cleanText(body.mapQuery, 140) || db.config.mapQuery,
      upiId: cleanText(body.upiId, 80) || db.config.upiId,
      liveUrl: cleanText(body.liveUrl, 300) || db.config.liveUrl,
      story: cleanText(body.story, 700) || db.config.story
    };
    await writeDb(db);
    sendJson(res, 200, db.config);
    return true;
  }

  if (url.pathname === "/api/blessings" && req.method === "GET") {
    const db = await readDb();
    sendJson(res, 200, db.blessings.slice(-25).reverse());
    return true;
  }

  if (url.pathname === "/api/blessings" && req.method === "POST") {
    const body = await parseBody(req);
    const name = cleanText(body.name || "Guest", 60) || "Guest";
    const message = cleanText(body.message, 160);
    if (!message) {
      sendJson(res, 400, { error: "Blessing message is required" });
      return true;
    }

    const db = await readDb();
    const blessing = {
      id: crypto.randomUUID(),
      name,
      message,
      createdAt: new Date().toISOString()
    };
    db.blessings.push(blessing);
    await writeDb(db);
    sendJson(res, 201, blessing);
    return true;
  }

  if (url.pathname.startsWith("/api/blessings/") && req.method === "DELETE") {
    if (!requireAdmin(req)) {
      sendJson(res, 401, { error: "Missing or invalid admin token" });
      return true;
    }

    const id = decodeURIComponent(url.pathname.replace("/api/blessings/", ""));
    const db = await readDb();
    db.blessings = db.blessings.filter((blessing) => blessing.id !== id);
    await writeDb(db);
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}

async function serveStatic(req, res, url) {
  const requestedPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(rootDir, requestedPath));

  if (!filePath.startsWith(rootDir)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    const file = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(file);
  } catch {
    sendText(res, 404, "Not found");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      const handled = await handleApi(req, res, url);
      if (!handled) sendJson(res, 404, { error: "API route not found" });
      return;
    }
    await serveStatic(req, res, url);
  } catch (error) {
    sendJson(res, error.status || 500, { error: error.message || "Server error" });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Wedding invitation full-stack app running at http://127.0.0.1:${port}`);
  console.log(`Admin page: http://127.0.0.1:${port}/admin.html`);
  console.log(`Admin token: ${adminToken}`);
});
