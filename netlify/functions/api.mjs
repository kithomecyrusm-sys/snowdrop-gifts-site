import { connectLambda, getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const maxBodyBytes = 16 * 1024;
const allowedTypes = new Set(["gift", "letter", "kiss", "hug", "snow"]);
const supportedActions = new Set(["rooms/enter", "gifts/list", "gifts", "gifts/open"]);

function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(body)
  };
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

function parseBody(event) {
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || "", "base64").toString("utf8")
    : event.body || "";
  if (Buffer.byteLength(rawBody) > maxBodyBytes) {
    return { error: response(413, { error: "Request is too large" }) };
  }

  try {
    const body = JSON.parse(rawBody);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return { error: response(400, { error: "Invalid request" }) };
    }
    return { body };
  } catch {
    return { error: response(400, { error: "Invalid request" }) };
  }
}

function authenticatedRoom(body, rooms) {
  const name = roomName(body.room);
  const password = body.password;
  if (!name || typeof password !== "string" || password.length < 8 || password.length > 128) {
    return { error: response(400, { error: "Enter a valid room name and password (8–128 characters)." }) };
  }

  const room = rooms[name];
  if (!room?.salt || !room.passwordHash ||
      !verifyPassword(password, room.salt, room.passwordHash)) {
    return { error: response(401, { error: "That room name or password is not correct." }) };
  }
  return { name, room };
}

export const handler = async event => {
  if (event.httpMethod !== "POST") {
    return response(405, { error: "Method not allowed" });
  }

  const { body, error } = parseBody(event);
  if (error) return error;

  try {
    const action = event.queryStringParameters?.action;
    if (!supportedActions.has(action)) return response(404, { error: "Not found" });

    connectLambda(event);
    const store = getStore("snowdrop-gifts");
    if (action === "rooms/enter") {
      const name = roomName(body.room);
      const password = body.password;
      if (!name || typeof password !== "string" || password.length < 8 || password.length > 128) {
        return response(400, {
          error: "Room names may use letters, numbers, and hyphens. Passwords must be 8–128 characters."
        });
      }

      const room = await store.get(name, { type: "json" });
      if (room?.salt && room?.passwordHash &&
          !verifyPassword(password, room.salt, room.passwordHash)) {
        return response(401, { error: "That room name or password is not correct." });
      }

      const created = !room;
      const nextRoom = room || {
        salt: crypto.randomBytes(16).toString("hex"),
        passwordHash: "",
        gifts: []
      };
      if (created) {
        nextRoom.passwordHash = passwordHash(password, nextRoom.salt);
      } else if (!nextRoom.salt || !nextRoom.passwordHash) {
        nextRoom.salt = crypto.randomBytes(16).toString("hex");
        nextRoom.passwordHash = passwordHash(password, nextRoom.salt);
      }
      if (!Array.isArray(nextRoom.gifts)) nextRoom.gifts = [];
      await store.setJSON(name, nextRoom);
      return response(200, { room: name, created, gifts: nextRoom.gifts });
    }

    if (action === "gifts/list" || action === "gifts" || action === "gifts/open") {
      const name = roomName(body.room);
      const rooms = name ? { [name]: await store.get(name, { type: "json" }) } : {};
      const authenticated = authenticatedRoom(body, rooms);
      if (authenticated.error) return authenticated.error;

      if (action === "gifts/list") {
        return response(200, authenticated.room.gifts);
      }

      if (action === "gifts") {
        if (typeof body.from !== "string" || !body.from.trim() ||
            typeof body.to !== "string" || !body.to.trim() ||
            !allowedTypes.has(body.type)) {
          return response(400, { error: "Add both names and choose a valid gift." });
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
        await store.setJSON(authenticated.name, authenticated.room);
        return response(201, gift);
      }

      const gift = authenticated.room.gifts.find(item => item.id === body.id);
      if (!gift) return response(404, { error: "Gift not found" });
      gift.opened = true;
      if (typeof body.reaction === "string") gift.reaction = body.reaction.slice(0, 8);
      await store.setJSON(authenticated.name, authenticated.room);
      return response(200, gift);
    }

    return response(404, { error: "Not found" });
  } catch (error) {
    console.error(error);
    return response(500, { error: "Server error" });
  }
};
