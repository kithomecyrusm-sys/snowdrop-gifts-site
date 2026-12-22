const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const port = Number(process.env.PORT || 3000);
const publicDir = path.join(__dirname, "public");
const dataFile = process.env.DATA_FILE || path.join(__dirname, "gifts.json");
const maxBodyBytes = 16 * 1024;
const allowedTypes = new Set(["gift", "letter", "kiss", "hug", "snow"]);

function readRooms() {
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    if (data.rooms && typeof data.rooms === "object") return data.rooms;
    return Object.fromEntries(
      Object.entries(data).map(([name, gifts]) => [
        name,
        { salt: null, passwordHash: null, gifts: Array.isArray(gifts) ? gifts : [] }
      ])
    );
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

function writeRooms(rooms) {
  fs.writeFileSync(dataFile, JSON.stringify({ rooms }, null, 2), { mode: 0o600 });
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(body));
}

function readJson(req, res, callback) {
  let body = "";
  let tooLarge = false;
  req.on("data", chunk => {
    if (tooLarge) return;
    if (Buffer.byteLength(body) + chunk.length > maxBodyBytes) {
      tooLarge = true;
      return;
    }
    body += chunk;
  });
  req.on("end", () => {
    if (tooLarge) {
      sendJson(res, 413, { error: "Request is too large" });
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch {
      sendJson(res, 400, { error: "Invalid request" });
      return;
    }
    try {
      callback(parsed);
    } catch (error) {
      console.error(error);
      if (!res.headersSent) sendJson(res, 500, { error: "Server error" });
    }
  });
}

function roomName(value) {
  if (typeof value !== "string") return null;
  const name = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,29}$/.test(name) ? name : null;
}

function ribbonColor(value) {
  if (["red", "green", "gold"].includes(value)) return value;
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "red";
}

function passwordHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(passwordHash(password, salt), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function getRoomForRequest(body, res, rooms) {
  const name = roomName(body.room);
  const password = body.password;
  if (!name || typeof password !== "string" || password.length < 8 || password.length > 128) {
    sendJson(res, 400, { error: "Enter a valid room name and password (8–128 characters)." });
    return null;
  }

  const room = rooms[name];
  if (!room || !room.salt || !room.passwordHash ||
      !verifyPassword(password, room.salt, room.passwordHash)) {
    sendJson(res, 401, { error: "That room name or password is not correct." });
    return null;
  }
  return { name, room };
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const type = {
      ".html": "text/html",
      ".css": "text/css",
      ".js": "application/javascript",
      ".json": "application/json",
      ".png": "image/png",
      ".svg": "image/svg+xml",
      ".woff2": "font/woff2"
    }[path.extname(filePath)] || "application/octet-stream";

    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/api/rooms/enter" && req.method === "POST") {
    readJson(req, res, body => {
      const name = roomName(body.room);
      const password = body.password;
      if (!name || typeof password !== "string" || password.length < 8 || password.length > 128) {
        sendJson(res, 400, { error: "Room names may use letters, numbers, and hyphens. Passwords must be 8–128 characters." });
        return;
      }

      const rooms = readRooms();
      let room = rooms[name];
      let created = false;
      if (!room) {
        const salt = crypto.randomBytes(16).toString("hex");
        room = { salt, passwordHash: passwordHash(password, salt), gifts: [] };
        rooms[name] = room;
        created = true;
      } else if (!room.salt || !room.passwordHash) {
        const salt = crypto.randomBytes(16).toString("hex");
        room.salt = salt;
        room.passwordHash = passwordHash(password, salt);
      } else if (!verifyPassword(password, room.salt, room.passwordHash)) {
        sendJson(res, 401, { error: "That room name or password is not correct." });
        return;
      }

      writeRooms(rooms);
      sendJson(res, 200, { room: name, created, gifts: room.gifts });
    });
    return;
  }

  if (url.pathname === "/api/gifts/list" && req.method === "POST") {
    readJson(req, res, body => {
      const rooms = readRooms();
      const authenticated = getRoomForRequest(body, res, rooms);
      if (!authenticated) return;
      sendJson(res, 200, authenticated.room.gifts);
    });
    return;
  }

  if (url.pathname === "/api/gifts" && req.method === "POST") {
    readJson(req, res, body => {
      const rooms = readRooms();
      const authenticated = getRoomForRequest(body, res, rooms);
      if (!authenticated) return;

      if (typeof body.from !== "string" || !body.from.trim() ||
          typeof body.to !== "string" || !body.to.trim() ||
          !allowedTypes.has(body.type)) {
        sendJson(res, 400, { error: "Add both names and choose a valid gift." });
        return;
      }

      const gift = {
        id: crypto.randomUUID(),
        from: body.from.trim().slice(0, 40),
        to: body.to.trim().slice(0, 40),
        type: body.type,
        message: typeof body.message === "string" ? body.message.trim().slice(0, 220) : "",
        color: ribbonColor(body.color),
        opened: false,
        reaction: "",
        createdAt: new Date().toISOString()
      };
      authenticated.room.gifts.push(gift);
      writeRooms(rooms);
      sendJson(res, 201, gift);
    });
    return;
  }

  if (url.pathname === "/api/gifts/open" && req.method === "POST") {
    readJson(req, res, body => {
      const rooms = readRooms();
      const authenticated = getRoomForRequest(body, res, rooms);
      if (!authenticated) return;

      const gift = authenticated.room.gifts.find(item => item.id === body.id);
      if (!gift) {
        sendJson(res, 404, { error: "Gift not found" });
        return;
      }
      gift.opened = true;
      if (typeof body.reaction === "string") gift.reaction = body.reaction.slice(0, 8);
      writeRooms(rooms);
      sendJson(res, 200, gift);
    });
    return;
  }

  if (url.pathname.startsWith("/api/")) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }

  const requestPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(publicDir, requestPath));
  if (!filePath.startsWith(publicDir + path.sep) && filePath !== publicDir) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  serveFile(res, filePath);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`snow lii running at http://localhost:${port}`);
});
