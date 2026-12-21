import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getDatabase, ref, set, get, update, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAlRlWokO051DzU59ElpM7F6V1QWONOIsI",
  authDomain: "sqms-b0ac0.firebaseapp.com",
  databaseURL: "https://sqms-b0ac0-default-rtdb.firebaseio.com/",
  projectId: "sqms-b0ac0",
  appId: "1:402735034603:web:1294e41debde18547a0eae"
};

const EMAILJS_PUBLIC_KEY = "eF9egUOUBrNnotBuT";
const EMAILJS_SERVICE_ID = "service_q09y5n7";
const EMAILJS_TEMPLATE_ID = "template_4x2xdyn";

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

const DEVICE_KEY = "sqms_device_id_v1";
const SESSION_KEY = "sqms_active_session_v1";
const GUEST_PASS_KEY = "sqms_guest_pass_v1";
const ADMIN_WINDOW_KEY = "sqms_admin_window_v1";
const GUEST_TTL_MS = 24 * 60 * 60 * 1000;
const ADMIN = "elmer.buado@gmail.com";

const signupFormEl = document.getElementById("signupForm");
const loginFormEl = document.getElementById("loginForm");
const loginEmailEl = document.getElementById("loginEmail");
const loginPasswordEl = document.getElementById("loginPassword");
const loginErrorEl = document.getElementById("loginError");
const pressBtn = document.getElementById("pressHereBtn");

const normalQueueSection = document.getElementById("normalQueueSection");
const priorityQueueSection = document.getElementById("priorityQueueSection");
const remindInlineBoxEl = document.querySelector(".remind-inline-box");

const queueListEl = document.getElementById("queueCellList");
const servingNowEl = document.getElementById("servingNowNum");
const servingPrevEl = document.getElementById("servingPrevNum");
const servingWindowEl = document.getElementById("servingWindowNum");

const priorityQueueListEl = document.getElementById("priorityQueueCellList");
const priorityServingNowEl = document.getElementById("priorityServingNowNum");
const priorityServingPrevEl = document.getElementById("priorityServingPrevNum");
const priorityServingWindowEl = document.getElementById("priorityServingWindowNum");

const nextBtn = document.getElementById("nextQueueBtn");
const prevBtn = document.getElementById("prevQueueBtn");
const nextPriorityBtn = document.getElementById("nextPriorityBtn");
const prevPriorityBtn = document.getElementById("prevPriorityBtn");
const clearBtn = document.getElementById("clearQueueBtn");
const adminWindowInputEl = document.getElementById("adminWindowInput");

const numBigEl = document.getElementById("numBigVal");
const placeBigEl = document.getElementById("placeBigVal");

const remindModalEl = document.getElementById("remindModal");
const closeRemindBtn = document.getElementById("closeRemindBtn");
const remindEmailBtn = document.getElementById("remindEmailBtn");
const remindEmailCheckbox = document.getElementById("remindEmailCheckbox");

const authModalEl = document.getElementById("authModal");
const signupModalEl = document.getElementById("signupModal");
const loginModalEl = document.getElementById("loginModal");
const profileWrapEl = document.getElementById("profileMenuWrap");
const profileAvatarEl = document.getElementById("profileAvatarBtn");
const guestAuthEl = document.getElementById("guestAuthActions");
const adminControlsEl = document.getElementById("adminControls");

let latestQueue = {
  lastNumber: 0,
  normal: { items: [], currentIndex: -1, windowNum: "" },
  priority: { items: [], currentIndex: -1, windowNum: "" },
  holders: {},
  actorTicket: {},
  reminders: {}
};
let isClaimingTicket = false;
let pendingReminderChoice = false;

function getDeviceId() {
  let d = localStorage.getItem(DEVICE_KEY);
  if (!d) {
    d = "g_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(DEVICE_KEY, d);
  }
  return d;
}

function getGuestPass() {
  try {
    const raw = JSON.parse(localStorage.getItem(GUEST_PASS_KEY) || "null");
    if (!raw || !raw.expiresAt) return null;
    if (Date.now() > raw.expiresAt) {
      localStorage.removeItem(GUEST_PASS_KEY);
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

function ensureGuestPassOnLoad() {
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  const existingPass = getGuestPass();
  if (existingPass) return existingPass;
  if (!email) return null;
  const token = "gp_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  const record = { token, deviceId: getDeviceId(), expiresAt: Date.now() + GUEST_TTL_MS };
  localStorage.setItem(GUEST_PASS_KEY, JSON.stringify(record));
  return record;
}

function userActorId(email) {
  return "u_" + btoa(email.trim().toLowerCase()).replace(/=/g, "");
}

function getCandidateActorIds() {
  const ids = [getDeviceId()];
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  if (email) ids.unshift(userActorId(email));
  return ids;
}

function getActiveAccount() {
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  if (!email) return null;
  const users = JSON.parse(localStorage.getItem("sqms_users_v1") || "{}");
  return users[email] || null;
}

function calculateAge(dobStr) {
  if (!dobStr) return 0;
  const dob = new Date(dobStr);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  return age;
}

function isPriorityUser(account) {
  if (!account) return false;
  const hasDisabilityProof = Boolean(account.disabilityProof);
  const isSenior = calculateAge(account.dob) >= 60;
  return hasDisabilityProof && isSenior;
}

function pulseNumber() {
  numBigEl.classList.remove("is-pulsing");
  void numBigEl.offsetWidth;
  numBigEl.classList.add("is-pulsing");
}

function encodeEmail(email) {
  return email.trim().toLowerCase().replace(/\./g, ",");
}

function normalizeState(raw) {
  return {
    lastNumber: raw?.lastNumber || 0,
    normal: {
      items: Array.isArray(raw?.normal?.items) ? [...raw.normal.items] : [],
      currentIndex: typeof raw?.normal?.currentIndex === "number" ? raw.normal.currentIndex : -1,
      windowNum: raw?.normal?.windowNum || ""
    },
    priority: {
      items: Array.isArray(raw?.priority?.items) ? [...raw.priority.items] : [],
      currentIndex: typeof raw?.priority?.currentIndex === "number" ? raw.priority.currentIndex : -1,
      windowNum: raw?.priority?.windowNum || ""
    },
    holders: raw?.holders && typeof raw.holders === "object" ? { ...raw.holders } : {},
    actorTicket: raw?.actorTicket && typeof raw.actorTicket === "object" ? { ...raw.actorTicket } : {},
    reminders: raw?.reminders && typeof raw.reminders === "object" ? { ...raw.reminders } : {}
  };
}

function findTicketInfo(state, candidateIds) {
  for (const id of candidateIds) {
    const mapped = state.actorTicket[id];
    if (mapped && state.holders[mapped] === id) {
      if (state.priority.items.includes(mapped)) return { ticket: mapped, lane: "priority" };
      if (state.normal.items.includes(mapped)) return { ticket: mapped, lane: "normal" };
    }
  }
  for (const id of candidateIds) {
    const found = Object.keys(state.holders).find((t) => state.holders[t] === id);
    if (found) {
      if (state.priority.items.includes(found)) return { ticket: found, lane: "priority" };
      if (state.normal.items.includes(found)) return { ticket: found, lane: "normal" };
    }
  }
  return null;
}

async function migrateGuestTicketToUser(email) {
  const guestId = getDeviceId();
  const uId = userActorId(email);
  await runTransaction(ref(db, "queue"), (curr) => {
    if (!curr) return curr;
    const s = normalizeState(curr);

    const guestTicket =
      (s.actorTicket[guestId] && s.holders[s.actorTicket[guestId]] === guestId
        ? s.actorTicket[guestId]
        : null) || Object.keys(s.holders).find((t) => s.holders[t] === guestId) || null;

    if (!guestTicket) return curr;

    const existingUserTicket =
      (s.actorTicket[uId] && s.holders[s.actorTicket[uId]] === uId
        ? s.actorTicket[uId]
        : null) || Object.keys(s.holders).find((t) => s.holders[t] === uId) || null;

    if (existingUserTicket && existingUserTicket !== guestTicket) {
      const nIdx = s.normal.items.indexOf(guestTicket);
      if (nIdx !== -1) {
        s.normal.items.splice(nIdx, 1);
        if (s.normal.currentIndex > nIdx) s.normal.currentIndex -= 1;
        if (s.normal.currentIndex >= s.normal.items.length) s.normal.currentIndex = s.normal.items.length - 1;
      }
      const pIdx = s.priority.items.indexOf(guestTicket);
      if (pIdx !== -1) {
        s.priority.items.splice(pIdx, 1);
        if (s.priority.currentIndex > pIdx) s.priority.currentIndex -= 1;
        if (s.priority.currentIndex >= s.priority.items.length) s.priority.currentIndex = s.priority.items.length - 1;
      }
      delete s.holders[guestTicket];
      delete s.actorTicket[guestId];
      delete s.reminders[guestTicket];
      return s;
    }

    s.holders[guestTicket] = uId;
    s.actorTicket[uId] = guestTicket;
    delete s.actorTicket[guestId];
    return s;
  });
}

function renderLane(laneState, listEl, servingEl, prevEl, windowEl) {
  const serving = laneState.currentIndex >= 0 ? laneState.items[laneState.currentIndex] : null;
  servingEl.textContent = serving || "---";
  prevEl.textContent =
    laneState.currentIndex > 0 && laneState.items[laneState.currentIndex - 1]
      ? `Previous: ${laneState.items[laneState.currentIndex - 1]}`
      : "Previous: ---";
  windowEl.textContent = laneState.windowNum ? `Window ${laneState.windowNum}` : "---";

  listEl.innerHTML = "";
  const upcoming = laneState.items.slice(Math.max(0, laneState.currentIndex));
  if (!upcoming.length) {
    listEl.innerHTML = "<div>No tickets</div>";
    return;
  }
  upcoming.forEach((ticket) => {
    const row = document.createElement("div");
    row.style.fontSize = "18px";
    row.style.fontWeight = ticket === serving ? "800" : "500";
    row.style.color = ticket === serving ? "#2563eb" : "#0f172a";
    row.textContent = ticket;
    listEl.appendChild(row);
  });
}

function syncVisibility() {
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  const isAdmin = email === ADMIN;
  const isPriority = !isAdmin && isPriorityUser(getActiveAccount());

  if (isAdmin) {
    normalQueueSection.style.display = "block";
    priorityQueueSection.classList.add("is-visible");
    remindInlineBoxEl?.classList.add("is-hidden");
  } else if (isPriority) {
    normalQueueSection.style.display = "none";
    priorityQueueSection.classList.add("is-visible");
    remindInlineBoxEl?.classList.remove("is-hidden");
  } else {
    normalQueueSection.style.display = "block";
    priorityQueueSection.classList.remove("is-visible");
    remindInlineBoxEl?.classList.remove("is-hidden");
  }

  adminControlsEl.classList.toggle("is-visible", isAdmin);
}

function drawQueue(raw) {
  latestQueue = normalizeState(raw);
  syncVisibility();

  renderLane(latestQueue.normal, queueListEl, servingNowEl, servingPrevEl, servingWindowEl);
  renderLane(latestQueue.priority, priorityQueueListEl, priorityServingNowEl, priorityServingPrevEl, priorityServingWindowEl);

  const info = findTicketInfo(latestQueue, getCandidateActorIds());
  if (info) {
    const laneState = latestQueue[info.lane];
    const idx = laneState.items.indexOf(info.ticket);
    const base = Math.max(0, laneState.currentIndex);
    if (idx === -1 || idx < base) {
      numBigEl.textContent = "---";
      placeBigEl.textContent = "---";
      remindEmailCheckbox.checked = false;
    } else {
      numBigEl.textContent = info.ticket;
      placeBigEl.textContent = `#${String(idx - base + 1).padStart(2, "0")}`;
      remindEmailCheckbox.checked = Boolean(latestQueue.reminders[info.ticket]);
    }
  } else {
    numBigEl.textContent = "---";
    placeBigEl.textContent = "---";
    remindEmailCheckbox.checked = false;
  }
}

async function sendTurnEmailNotification(toEmail, ticket, windowNum) {
  if (!toEmail || !EMAILJS_PUBLIC_KEY || EMAILJS_PUBLIC_KEY === "YOUR_EMAILJS_PUBLIC_KEY") return;

  let userName = toEmail.split("@")[0];
  try {
    const snap = await get(ref(db, `users/${encodeEmail(toEmail)}`));
    if (snap.exists()) {
      const u = snap.val();
      userName = u.firstName || u.username || userName;
    }
  } catch {}

  try {
    await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        template_params: {
          email: toEmail,
          to_email: toEmail,
          name: userName,
          number: ticket,
          window: windowNum || "TBA"
        }
      })
    });
  } catch (err) {
    console.error("Email send failed:", err);
  }
}

async function claimTicket(withEmailReminder) {
  if (isClaimingTicket) return;
  const candidateIds = getCandidateActorIds();
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  const primaryId = email ? userActorId(email) : getDeviceId();
  const lane = email !== ADMIN && isPriorityUser(getActiveAccount()) ? "priority" : "normal";

  isClaimingTicket = true;
  try {
    await runTransaction(ref(db, "queue"), (curr) => {
      const s = normalizeState(curr);
      const existing = findTicketInfo(s, candidateIds);
      if (existing) {
        const laneState = s[existing.lane];
        const idx = laneState.items.indexOf(existing.ticket);
        const base = Math.max(0, laneState.currentIndex);
        if (idx !== -1 && idx >= base) {
          if (withEmailReminder && email) s.reminders[existing.ticket] = email;
          return s;
        }
      }

      if (s.lastNumber >= 999) return s;
      s.lastNumber += 1;
      const ticket = String(s.lastNumber).padStart(3, "0");

      s[lane].items.push(ticket);
      if (s[lane].currentIndex === -1) s[lane].currentIndex = 0;

      s.holders[ticket] = primaryId;
      s.actorTicket[primaryId] = ticket;
      if (withEmailReminder && email) s.reminders[ticket] = email;
      return s;
    });
  } finally {
    isClaimingTicket = false;
  }
}

async function advanceLane(lane, delta) {
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  if (email !== ADMIN) return;

  const laneState = latestQueue[lane];
  const targetIdx = laneState.currentIndex + delta;
  if (targetIdx < 0 || targetIdx >= laneState.items.length) return;

  const winVal = (adminWindowInputEl?.value || localStorage.getItem(ADMIN_WINDOW_KEY) || "").trim();
  const updates = {};
  updates[`${lane}/currentIndex`] = targetIdx;
  if (delta > 0 && winVal) {
    updates[`${lane}/windowNum`] = winVal;
  }

  await update(ref(db, "queue"), updates);

  if (delta > 0) {
    const calledTicket = laneState.items[targetIdx];
    const remindEmail = latestQueue.reminders[calledTicket];
    if (remindEmail) {
      await sendTurnEmailNotification(remindEmail, calledTicket, winVal);
    }
  }
}

ensureGuestPassOnLoad();
syncVisibility();

onValue(ref(db, "queue"), (snap) => drawQueue(snap.val()));

pressBtn.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();

  const existing = findTicketInfo(latestQueue, getCandidateActorIds());
  if (existing) {
    const laneState = latestQueue[existing.lane];
    const idx = laneState.items.indexOf(existing.ticket);
    const base = Math.max(0, laneState.currentIndex);
    if (idx !== -1 && idx >= base) {
      numBigEl.textContent = existing.ticket;
      pulseNumber();
      return;
    }
  }

  remindModalEl.classList.add("is-open");
}, true);

closeRemindBtn.addEventListener("click", async () => {
  remindModalEl.classList.remove("is-open");
  await claimTicket(false);
});

remindEmailBtn.addEventListener("click", async () => {
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  remindModalEl.classList.remove("is-open");

  if (!email) {
    pendingReminderChoice = true;
    signupModalEl.classList.add("is-open");
    return;
  }

  await claimTicket(true);
});

remindEmailCheckbox.addEventListener("change", async () => {
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  if (!email) {
    remindEmailCheckbox.checked = false;
    pendingReminderChoice = true;
    signupModalEl.classList.add("is-open");
    return;
  }

  const info = findTicketInfo(latestQueue, getCandidateActorIds());
  if (!info) return;

  if (remindEmailCheckbox.checked) {
    await update(ref(db, "queue/reminders"), { [info.ticket]: email });
  } else {
    await update(ref(db, "queue/reminders"), { [info.ticket]: null });
  }
});

nextBtn.addEventListener("click", (e) => {
  e.stopImmediatePropagation();
  advanceLane("normal", 1);
}, true);

prevBtn.addEventListener("click", (e) => {
  e.stopImmediatePropagation();
  advanceLane("normal", -1);
}, true);

nextPriorityBtn?.addEventListener("click", (e) => {
  e.stopImmediatePropagation();
  advanceLane("priority", 1);
}, true);

prevPriorityBtn?.addEventListener("click", (e) => {
  e.stopImmediatePropagation();
  advanceLane("priority", -1);
}, true);

clearBtn.addEventListener("click", async (e) => {
  e.stopImmediatePropagation();
  const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
  if (email !== ADMIN) return;
  await set(ref(db, "queue"), {
    lastNumber: 0,
    normal: { items: [], currentIndex: -1, windowNum: "" },
    priority: { items: [], currentIndex: -1, windowNum: "" },
    holders: {},
    actorTicket: {},
    reminders: {}
  });
}, true);

signupFormEl.addEventListener("submit", async (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();
  if (!signupFormEl.reportValidity()) return;

  const email = document.getElementById("email").value.trim().toLowerCase();
  const disabilityFile = document.getElementById("disabilityProof")?.files?.[0];
  let disabilityProof = null;
  if (disabilityFile && disabilityFile.size > 0) {
    disabilityProof = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: disabilityFile.name, type: disabilityFile.type, dataUrl: reader.result });
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(disabilityFile);
    });
  }

  const record = {
    username: document.getElementById("username").value.trim(),
    password: document.getElementById("password").value,
    email,
    firstName: document.getElementById("firstName").value.trim(),
    lastName: document.getElementById("lastName").value.trim(),
    mobileNumber: document.getElementById("mobileNumber").value.trim(),
    dob: document.getElementById("dob").value,
    address: document.getElementById("address").value.trim() || null,
    disabilityProof
  };

  const users = JSON.parse(localStorage.getItem("sqms_users_v1") || "{}");
  users[email] = record;
  localStorage.setItem("sqms_users_v1", JSON.stringify(users));
  localStorage.setItem(SESSION_KEY, email);

  await set(ref(db, `users/${encodeEmail(email)}`), record);
  await migrateGuestTicketToUser(email);

  signupFormEl.reset();
  signupModalEl.classList.remove("is-open");
  authModalEl.classList.remove("is-open");
  profileWrapEl.classList.add("is-visible");
  guestAuthEl.classList.remove("is-visible");
  const fi = (record.firstName || "").charAt(0);
  const li = (record.lastName || "").charAt(0);
  profileAvatarEl.textContent = (fi + li).toUpperCase() || "?";

  if (pendingReminderChoice) {
    pendingReminderChoice = false;
    await claimTicket(true);
  }

  syncVisibility();
  drawQueue(latestQueue);
}, true);

loginFormEl.addEventListener("submit", async (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();

  const email = loginEmailEl.value.trim().toLowerCase();
  const password = loginPasswordEl.value;
  let account = null;

  try {
    const snap = await get(ref(db, `users/${encodeEmail(email)}`));
    if (snap.exists()) account = snap.val();
  } catch {}

  const users = JSON.parse(localStorage.getItem("sqms_users_v1") || "{}");
  if (!account) account = users[email] || null;

  if (!account) {
    loginEmailEl.classList.add("is-error");
    loginPasswordEl.classList.add("is-error");
    loginErrorEl.textContent = "Email is not recognized.";
    return;
  }
  if (account.password !== password) {
    loginPasswordEl.classList.add("is-error");
    loginErrorEl.textContent = "Incorrect password.";
    return;
  }

  users[email] = account;
  localStorage.setItem("sqms_users_v1", JSON.stringify(users));
  localStorage.setItem(SESSION_KEY, email);

  await migrateGuestTicketToUser(email);

  loginModalEl.classList.remove("is-open");
  authModalEl.classList.remove("is-open");
  profileWrapEl.classList.add("is-visible");
  guestAuthEl.classList.remove("is-visible");
  const fi = (account.firstName || "").charAt(0);
  const li = (account.lastName || "").charAt(0);
  profileAvatarEl.textContent = (fi + li).toUpperCase() || "?";

  syncVisibility();
  drawQueue(latestQueue);
}, true);
