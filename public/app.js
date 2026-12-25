const giftIcons = {
  gift: "🎁",
  letter: "💌",
  kiss: "💋",
  hug: "🧸",
  snow: "❄️"
};

// Gifts sent before the full palette existed store a colour name.
const namedRibbons = { red: "#bc3835", green: "#315a49", gold: "#d3a43b" };

function ribbonColour(value) {
  return colour.isHex(value) ? value : namedRibbons[value] || namedRibbons.red;
}

let room = sessionStorage.getItem("snowdrop-room") || "";
let password = sessionStorage.getItem("snowdrop-password") || "";
let gifts = [];
let activeGift = null;

const roomName = document.querySelector("#roomName");
const giftGrid = document.querySelector("#giftGrid");
const giftCount = document.querySelector("#giftCount");
const sendDialog = document.querySelector("#sendDialog");
const openDialog = document.querySelector("#openDialog");
const roomDialog = document.querySelector("#roomDialog");
const giftReveal = document.querySelector("#giftReveal");
const toast = document.querySelector("#toast");

function apiUrl(action) {
  const hostname = window.location.hostname;
  const isLocal = ["localhost", "127.0.0.1"].includes(hostname);
  const isRender = hostname.endsWith(".onrender.com");
  return isLocal || isRender
    ? `/api/${action}`
    : `/.netlify/functions/api?action=${encodeURIComponent(action)}`;
}

roomName.textContent = room || "choose a room";
document.querySelector("#roomInput").value = room;
document.querySelector("#fromName").value = localStorage.getItem("snowdrop-name") || "";

async function loadGifts() {
  if (!room || !password) return;
  try {
    const response = await fetch(apiUrl("gifts/list"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room, password })
    });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Could not load gifts");
    }
    gifts = await response.json();
    renderGifts();
  } catch (error) {
    showToast(error.message);
  }
}

function renderGifts() {
  giftCount.textContent = gifts.length;

  if (!gifts.length) {
    giftGrid.innerHTML = `
      <div class="empty-state">
        <div><span style="font-size:34px">🕯️</span><br /><br />No gifts here yet.<br />Send the first one to start the magic.</div>
      </div>`;
    return;
  }

  giftGrid.innerHTML = [...gifts].reverse().map(gift => `
    <article class="gift-card" data-id="${gift.id}" data-opened="${gift.opened}" tabindex="0" aria-label="Open gift from ${escapeHtml(gift.from)}">
      <div class="mini-box" style="--ribbon:${ribbonColour(gift.color)}"><span>${gift.reaction || giftIcons[gift.type] || "🎁"}</span></div>
      <div class="gift-meta">
        <span class="from">From ${escapeHtml(gift.from)}</span>
        <h3>${gift.opened ? `For ${escapeHtml(gift.to)}` : "A surprise awaits"}</h3>
        <p>${escapeHtml(gift.message || "Something lovely is inside...")}</p>
        <span class="gift-state">${gift.opened ? "Opened" : "Ready to open"}${gift.reaction ? ` · ${gift.reaction}` : ""}</span>
      </div>
    </article>
  `).join("");
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

document.querySelector("#sendGiftButton").addEventListener("click", () => sendDialog.showModal());
document.querySelector("#roomButton").addEventListener("click", () => roomDialog.showModal());
document.querySelector("#refreshButton").addEventListener("click", loadGifts);

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => document.querySelector(`#${button.dataset.close}`).close());
});

document.querySelector("#giftForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const name = data.get("from").trim();
  localStorage.setItem("snowdrop-name", name);

  try {
    const response = await fetch(apiUrl("gifts"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room,
        password,
        from: name,
        to: data.get("to"),
        type: data.get("type"),
        message: data.get("message"),
        color: data.get("color")
      })
    });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Could not send gift");
    }
    sendDialog.close();
    form.reset();
    document.querySelector("#fromName").value = name;
    showToast("Your gift is wrapped and sent!");
    await loadGifts();
  } catch (error) {
    showToast(error.message);
  }
});

giftGrid.addEventListener("click", event => {
  const card = event.target.closest(".gift-card");
  if (card) openGift(card.dataset.id);
});
giftGrid.addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  const card = event.target.closest(".gift-card");
  if (card) openGift(card.dataset.id);
});

async function openGift(id) {
  activeGift = gifts.find(gift => gift.id === id);
  if (!activeGift) return;

  giftReveal.innerHTML = `
    <div class="reveal-icon" style="--ribbon:${ribbonColour(activeGift.color)}">${giftIcons[activeGift.type] || "🎁"}</div>
    <p class="eyebrow">A GIFT FOR ${escapeHtml(activeGift.to).toUpperCase()}</p>
    <h2>With love, ${escapeHtml(activeGift.from)}</h2>
    <p class="reveal-message">${escapeHtml(activeGift.message || "A little bit of Christmas magic, just for you.")}</p>
    <div class="reactions" aria-label="React to this gift">
      <button type="button" data-reaction="❤️" aria-label="Love">❤️</button>
      <button type="button" data-reaction="🥹" aria-label="Touched">🥹</button>
      <button type="button" data-reaction="✨" aria-label="Magical">✨</button>
    </div>
  `;
  openDialog.showModal();

  try {
    const response = await fetch(apiUrl("gifts/open"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room, password, id })
    });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Could not open gift");
    }
    await loadGifts();
  } catch (error) {
    showToast(error.message);
  }
}

giftReveal.addEventListener("click", async event => {
  const button = event.target.closest("[data-reaction]");
  if (!button || !activeGift) return;

  const response = await fetch(apiUrl("gifts/open"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room, password, id: activeGift.id, reaction: button.dataset.reaction })
  });
  if (!response.ok) {
    const result = await response.json();
    showToast(result.error || "Could not send your reaction");
    return;
  }
  showToast("Your reaction was sent");
  await loadGifts();
});

document.querySelector("#roomForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = document.querySelector("#roomSubmit");
  const nextRoom = document.querySelector("#roomInput").value.trim().toLowerCase();
  const nextPassword = document.querySelector("#roomPassword").value;
  button.disabled = true;
  try {
    const response = await fetch(apiUrl("rooms/enter"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room: nextRoom, password: nextPassword })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not join room");
    room = result.room;
    password = nextPassword;
    sessionStorage.setItem("snowdrop-room", room);
    sessionStorage.setItem("snowdrop-password", password);
    roomName.textContent = room;
    roomDialog.close();
    document.querySelector("#roomPassword").value = "";
    showToast(result.created ? "Your room is ready—share its name and password!" : `Joined room: ${room}`);
    gifts = result.gifts;
    renderGifts();
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
  }
});

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function setUpColourPanel() {
  const panel = document.querySelector("#colourPanel");
  const button = document.querySelector("#colourButton");
  const swatches = document.querySelector("#colourSwatches");
  const hue = document.querySelector("#hueSlider");
  const shade = document.querySelector("#shadeSlider");
  const exact = document.querySelector("#exactColour");
  const code = document.querySelector("#colourCode");
  // Kept separately from the hex value so hue survives a trip through black, white or grey.
  let hsl = colour.toHsl(currentColour);

  swatches.innerHTML = COLOURS.map(([name, hex]) =>
    `<button type="button" class="colour-swatch" data-colour="${hex}" style="--swatch:${hex}" aria-label="${name}" title="${name}"></button>`
  ).join("");

  function show() {
    hue.value = Math.round(hsl.h);
    shade.value = Math.round(hsl.l);
    shade.style.setProperty("--mid", colour.fromHsl({ ...hsl, l: 50 }));
    exact.value = currentColour;
    code.textContent = currentColour;
    swatches.querySelectorAll("button").forEach(swatch => {
      swatch.setAttribute("aria-pressed", swatch.dataset.colour === currentColour);
    });
  }

  function setColour(hex, nextHsl = colour.toHsl(hex)) {
    currentColour = hex.toLowerCase();
    hsl = nextHsl;
    colour.apply(currentColour);
    localStorage.setItem("snow-lii-colour", currentColour);
    show();
  }

  swatches.addEventListener("click", event => {
    const swatch = event.target.closest("[data-colour]");
    if (swatch) setColour(swatch.dataset.colour);
  });
  hue.addEventListener("input", () => {
    const next = {
      h: Number(hue.value),
      s: hsl.s < 15 ? 90 : hsl.s,
      l: hsl.l < 12 || hsl.l > 90 ? 55 : hsl.l
    };
    setColour(colour.fromHsl(next), next);
  });
  shade.addEventListener("input", () => {
    const next = { ...hsl, l: Number(shade.value) };
    setColour(colour.fromHsl(next), next);
  });
  exact.addEventListener("input", () => setColour(exact.value));
  document.querySelector("#colourReset").addEventListener("click", () => setColour(DEFAULT_COLOUR));

  panel.addEventListener("beforetoggle", event => {
    if (event.newState !== "open") return;
    const box = button.getBoundingClientRect();
    panel.style.top = `${Math.max(12, box.bottom + 10)}px`;
    // Line up with the button, but never run off the left edge on a phone.
    const width = document.documentElement.clientWidth;
    const panelWidth = Math.min(372, width - 28);
    panel.style.right = `${Math.max(14, Math.min(width - box.right, width - panelWidth - 14))}px`;
  });
  show();
}

function setUpRibbons() {
  const options = document.querySelector("#ribbonOptions");
  options.innerHTML = COLOURS.map(([name, hex], index) => `
    <label title="${name}"><input type="radio" name="color" value="${hex}" aria-label="${name}"${index ? "" : " checked"} /><span class="swatch" style="--swatch:${hex}"></span></label>`
  ).join("") + `
    <div class="any-ribbon">
      <input id="ribbonRadio" type="radio" name="color" value="#ff8ad8" aria-label="Your own colour" />
      <label><input id="ribbonPicker" type="color" value="#ff8ad8" /><span>Any colour</span></label>
    </div>`;

  const radio = options.querySelector("#ribbonRadio");
  const picker = options.querySelector("#ribbonPicker");
  const pick = () => {
    radio.value = picker.value;
    radio.checked = true;
  };
  picker.addEventListener("click", pick);
  picker.addEventListener("input", pick);
}

function startSnow() {
  const canvas = document.querySelector("#snow");
  const context = canvas.getContext("2d");
  const snowColours = ["#ff4d5e", "#ff9a3d", "#ffe14d", "#6df07a", "#4de8ff", "#5c8bff", "#b26bff", "#ff6bd0", "#ffffff"];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let flakes = [];
  let frame = 0;

  function resize() {
    canvas.width = window.innerWidth * devicePixelRatio;
    canvas.height = window.innerHeight * devicePixelRatio;
    context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    if (still.matches) paint();
  }

  function resetFlake(flake) {
    flake.x = Math.random() * window.innerWidth;
    flake.y = -16;
    flake.crystal = Math.random() < 0.28;
    flake.r = flake.crystal ? Math.random() * 6 + 5 : Math.random() * 2.6 + 1.2;
    flake.speed = Math.random() * 0.8 + 0.3;
    flake.drift = Math.random() * 0.5 - 0.25;
    flake.angle = Math.random() * Math.PI;
    flake.spin = Math.random() * 0.02 - 0.01;
    flake.colour = snowColours[Math.floor(Math.random() * snowColours.length)];
  }

  function drawCrystal({ x, y, r, angle }) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.lineWidth = Math.max(1.2, r / 6);
    context.beginPath();
    for (let arm = 0; arm < 6; arm += 1) {
      context.moveTo(0, 0);
      context.lineTo(0, -r);
      context.moveTo(-r * 0.28, -r * 0.88);
      context.lineTo(0, -r * 0.58);
      context.lineTo(r * 0.28, -r * 0.88);
      context.rotate(Math.PI / 3);
    }
    context.stroke();
    context.restore();
  }

  function paint() {
    context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    context.lineCap = "round";
    for (const flake of flakes) {
      context.fillStyle = context.strokeStyle = flake.colour;
      if (flake.crystal) {
        drawCrystal(flake);
      } else {
        context.beginPath();
        context.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function draw() {
    paint();
    for (const flake of flakes) {
      flake.y += flake.speed;
      flake.x += flake.drift;
      flake.angle += flake.spin;
      if (flake.y > window.innerHeight + 16) resetFlake(flake);
    }
    frame = requestAnimationFrame(draw);
  }

  function start() {
    cancelAnimationFrame(frame);
    if (still.matches) paint();
    else draw();
  }

  flakes = Array.from({ length: window.innerWidth < 620 ? 60 : 120 }, () => {
    const flake = {};
    resetFlake(flake);
    flake.y = Math.random() * window.innerHeight;
    return flake;
  });
  resize();
  window.addEventListener("resize", resize);
  still.addEventListener("change", start);
  start();
}

setUpColourPanel();
setUpRibbons();
if (room && password) {
  loadGifts();
} else {
  roomDialog.showModal();
}
startSnow();
