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
const profileModalEl = document.getElementById("profileModal");
const profileFormEl = document.getElementById("profileForm");
const profilePhotoInputEl = document.getElementById("profilePhotoInput");
const profileAvatarPreviewEl = document.getElementById("profileAvatarPreview");
const profileLockedNameEl = document.getElementById("profileLockedName");
const profileLockedDobEl = document.getElementById("profileLockedDob");
const profileUsernameEl = document.getElementById("profileUsername");
const profileMobileEl = document.getElementById("profileMobile");
const profileAddressEl = document.getElementById("profileAddress");

const profileWrapEl = document.getElementById("profileMenuWrap");
const profileAvatarEl = document.getElementById("profileAvatarBtn");
const guestAuthEl = document.getElementById("guestAuthActions");
const adminControlsEl = document.getElementById("adminControls");
const signOutOptionEl = document.getElementById("signOutOption");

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
let draftAvatarUrl = null;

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

function userActorId(email) {
  return "u_" + btoa(email.trim().toLowerCase()).replace(/=/g, "");
}

function getActiveEmail() {
  return (localStorage.getItem(SESSION_KEY) || "").trim().toLowerCase();
}

function getActiveAccount() {
  const email = getActiveEmail();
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
  return hasDisabilityProof || isSenior;
}

function renderAvatarButton(account) {
  if (!account) {
    profileAvatarEl.innerHTML = "";
    return;
  }
  if (account.avatarUrl) {
    profileAvatarEl.innerHTML = `<img src="${account.avatarUrl}" alt="Profile" />`;
    return;
  }
  const fi = (account.firstName || "").charAt(0);
  const li = (account.lastName || "").charAt(0);
  profileAvatarEl.textContent = (fi + li).toUpperCase() || "?";
}

function pulseNumber() {
  if (numBigEl.classList.contains("is-serving")) return;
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

function getActorTicket(state, actorId) {
  const mapped = state.actorTicket?.[actorId];
  if (mapped && state.holders?.[mapped] === actorId) {
    if (state.priority.items.includes(mapped)) return { ticket: mapped, lane: "priority" };
    if (state.normal.items.includes(mapped)) return { ticket: mapped, lane: "normal" };
  }
  const found = Object.keys(state.holders || {}).find((t) => state.holders[t] === actorId);
  if (found) {
    if (state.priority.items.includes(found)) return { ticket: found, lane: "priority" };
    if (state.normal.items.includes(found)) return { ticket: found, lane: "normal" };
  }
  return null;
}

function isTicketActive(state, info) {
  if (!info) return false;
  const laneState = state[info.lane];
  const idx = laneState.items.indexOf(info.ticket);
  return idx !== -1 && idx >= laneState.currentIndex;
}

function removeTicketFromState(state, ticket) {
  ["normal", "priority"].forEach((lane) => {
    const idx = state[lane].items.indexOf(ticket);
    if (idx !== -1) {
      state[lane].items.splice(idx, 1);
      if (state[lane].currentIndex >= idx) state[lane].currentIndex -= 1;
    }
  });
  delete state.holders[ticket];
  delete state.reminders[ticket];
  Object.keys(state.actorTicket).forEach((k) => {
    if (state.actorTicket[k] === ticket) delete state.actorTicket[k];
  });
}

async function migrateGuestTicketOnSignup(email, account) {
  const guestId = getDeviceId();
  const uId = userActorId(email);
  const targetLane = email !== ADMIN && isPriorityUser(account) ? "priority" : "normal";

  await runTransaction(ref(db, "queue"), (curr) => {
    if (!curr) return curr;
    const s = normalizeState(curr);
    const guestInfo = getActorTicket(s, guestId);
    if (!guestInfo) return curr;

    removeTicketFromState(s, guestInfo.ticket);
    s[targetLane].items.push(guestInfo.ticket);
    s.holders[guestInfo.ticket] = uId;
    s.actorTicket[uId] = guestInfo.ticket;
    if (s.reminders[guestInfo.ticket] === undefined && email) {
      s.reminders[guestInfo.ticket] = email;
    }
    return s;
  });
}

async function migrateGuestTicketOnLogin(email, account) {
  const guestId = getDeviceId();
  const uId = userActorId(email);
  const targetLane = email !== ADMIN && isPriorityUser(account) ? "priority" : "normal";

  await runTransaction(ref(db, "queue"), (curr) => {
    if (!curr) return curr;
    const s = normalizeState(curr);
    const guestInfo = getActorTicket(s, guestId);
    const userInfo = getActorTicket(s, uId);

    if (userInfo && isTicketActive(s, userInfo)) {
      if (guestInfo) removeTicketFromState(s, guestInfo.ticket);
      return s;
    }

    if (guestInfo) {
      if (userInfo) removeTicketFromState(s, userInfo.ticket);
      removeTicketFromState(s, guestInfo.ticket);
      s[targetLane].items.push(guestInfo.ticket);
      s.holders[guestInfo.ticket] = uId;
      s.actorTicket[uId] = guestInfo.ticket;
      return s;
    }

    return curr;
  });
}

function renderLane(laneState, listEl, servingEl, prevEl, windowEl) {
  const serving = laneState.currentIndex >= 0 ? laneState.items[laneState.currentIndex] : null;
  servingEl.textContent = serving || "000";
  prevEl.textContent =
    laneState.currentIndex > 0 && laneState.items[laneState.currentIndex - 1]
      ? `Previous: ${laneState.items[laneState.currentIndex - 1]}`
      : "Previous: 000";
  windowEl.textContent = laneState.windowNum ? `Window ${laneState.windowNum}` : "---";

  listEl.innerHTML = "";
  const upcoming = laneState.currentIndex >= 0 ? laneState.items.slice(laneState.currentIndex) : laneState.items;
  if (!upcoming.length) {
    listEl.innerHTML = "<div>No tickets</div>";
    return;
  }
  upcoming.forEach((ticket) => {
    const row = document.createElement("div");
    row.style.fontSize = "18px";
    row.style.fontWeight = ticket === serving ? "800" : "500";
    row.style.color = ticket === serving ? "#2563eb" : "inherit";
    row.textContent = ticket;
    listEl.appendChild(row);
  });
}

function syncVisibility() {
  const email = getActiveEmail();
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

  const email = getActiveEmail();
  const activeId = email ? userActorId(email) : (getGuestPass() ? getDeviceId() : null);
  const info = activeId ? getActorTicket(latestQueue, activeId) : null;

  if (info && isTicketActive(latestQueue, info)) {
    const laneState = latestQueue[info.lane];
    const idx = laneState.items.indexOf(info.ticket);
    const base = Math.max(0, laneState.currentIndex);
    const isBeingServed = laneState.currentIndex >= 0 && idx === laneState.currentIndex;

    numBigEl.textContent = info.ticket;
    if (isBeingServed) {
      numBigEl.classList.remove("is-pulsing");
      numBigEl.classList.add("is-serving");
    } else {
      numBigEl.classList.remove("is-serving");
    }
    placeBigEl.textContent = isBeingServed
      ? "NOW"
      : `#${String(idx - base).padStart(2, "0")}`;
    remindEmailCheckbox.checked = Boolean(latestQueue.reminders[info.ticket]);
  } else {
    numBigEl.textContent = "---";
    numBigEl.classList.remove("is-serving", "is-pulsing");
    placeBigEl.textContent = "---";
    remindEmailCheckbox.checked = false;
  }
}

async function sendTurnEmailNotification(toEmail, ticket, windowNum) {
  if (!toEmail || !EMAILJS_PUBLIC_KEY || !EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID) return;

  let userName = toEmail.split("@")[0];
  try {
    const snap = await get(ref(db, `users/${encodeEmail(toEmail)}`));
    if (snap.exists()) {
      const u = snap.val();
      userName = u.firstName || u.username || userName;
    }
  } catch {}

  try {
    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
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
    if (!res.ok) {
      console.error("EmailJS error:", await res.text());
    }
  } catch (err) {
    console.error("Email send failed:", err);
  }
}

async function claimTicket(withEmailReminder) {
  if (isClaimingTicket) return;
  const email = getActiveEmail();
  const primaryId = email ? userActorId(email) : getDeviceId();
  const lane = email !== ADMIN && isPriorityUser(getActiveAccount()) ? "priority" : "normal";

  isClaimingTicket = true;
  try {
    await runTransaction(ref(db, "queue"), (curr) => {
      const s = normalizeState(curr);
      const existing = getActorTicket(s, primaryId);
      if (existing && isTicketActive(s, existing)) {
        if (withEmailReminder && email) s.reminders[existing.ticket] = email;
        return s;
      }
      if (s.lastNumber >= 999) return s;
      s.lastNumber += 1;
      const ticket = String(s.lastNumber).padStart(3, "0");
      s[lane].items.push(ticket);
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
  const email = getActiveEmail();
  if (email !== ADMIN) return;

  const laneState = latestQueue[lane];
  const targetIdx = laneState.currentIndex + delta;
  if (targetIdx < -1 || targetIdx >= laneState.items.length) return;

  const winVal = (adminWindowInputEl?.value || localStorage.getItem(ADMIN_WINDOW_KEY) || laneState.windowNum || "").trim();
  const updates = {};
  updates[`${lane}/currentIndex`] = targetIdx;
  if (delta > 0 && winVal) updates[`${lane}/windowNum`] = winVal;

  await update(ref(db, "queue"), updates);

  if (delta > 0 && targetIdx >= 0) {
    const calledTicket = laneState.items[targetIdx];
    const remindEmail = latestQueue.reminders[calledTicket];
    if (remindEmail) {
      await sendTurnEmailNotification(remindEmail, calledTicket, winVal);
    }
  }
}

onValue(ref(db, "queue"), (snap) => drawQueue(snap.val()));

window.addEventListener("sqms:open-profile", () => {
  const account = getActiveAccount();
  if (!account) return;
  draftAvatarUrl = account.avatarUrl || null;
  profileLockedNameEl.value = `${account.firstName || ""} ${account.lastName || ""}`.trim();
  profileLockedDobEl.value = account.dob || "";
  profileUsernameEl.value = account.username || "";
  profileMobileEl.value = account.mobileNumber || "";
  profileAddressEl.value = account.address || "";
  if (draftAvatarUrl) {
    profileAvatarPreviewEl.innerHTML = `<img src="${draftAvatarUrl}" alt="Avatar" />`;
  } else {
    profileAvatarPreviewEl.textContent = `${(account.firstName || "").charAt(0)}${(account.lastName || "").charAt(0)}`.toUpperCase() || "?";
  }
});

profilePhotoInputEl?.addEventListener("change", () => {
  const file = profilePhotoInputEl.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    draftAvatarUrl = reader.result;
    profileAvatarPreviewEl.innerHTML = `<img src="${draftAvatarUrl}" alt="Avatar" />`;
  };
  reader.readAsDataURL(file);
});

profileFormEl?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = getActiveEmail();
  const users = JSON.parse(localStorage.getItem("sqms_users_v1") || "{}");
  const account = users[email];
  if (!email || !account) return;

  account.username = profileUsernameEl.value.trim();
  account.mobileNumber = profileMobileEl.value.trim();
  account.address = profileAddressEl.value.trim() || null;
  if (draftAvatarUrl) account.avatarUrl = draftAvatarUrl;

  users[email] = account;
  localStorage.setItem("sqms_users_v1", JSON.stringify(users));
  await update(ref(db, `users/${encodeEmail(email)}`), {
    username: account.username,
    mobileNumber: account.mobileNumber,
    address: account.address,
    avatarUrl: account.avatarUrl || null
  });

  renderAvatarButton(account);
  profileModalEl.classList.remove("is-open");
});

signOutOptionEl?.addEventListener("click", () => {
  localStorage.removeItem(SESSION_KEY);
  numBigEl.textContent = "---";
  numBigEl.classList.remove("is-serving", "is-pulsing");
  placeBigEl.textContent = "---";
  syncVisibility();
  drawQueue(latestQueue);
}, true);

pressBtn.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopImmediatePropagation();

  const email = getActiveEmail();
  const activeId = email ? userActorId(email) : getDeviceId();
  const existing = getActorTicket(latestQueue, activeId);
  if (existing && isTicketActive(latestQueue, existing)) {
    numBigEl.textContent = existing.ticket;
    pulseNumber();
    return;
  }

  remindModalEl.classList.add("is-open");
}, true);

closeRemindBtn.addEventListener("click", async () => {
  remindModalEl.classList.remove("is-open");
  await claimTicket(false);
});

remindEmailBtn.addEventListener("click", async () => {
  const email = getActiveEmail();
  remindModalEl.classList.remove("is-open");
  if (!email) {
    pendingReminderChoice = true;
    signupModalEl.classList.add("is-open");
    return;
  }
  await claimTicket(true);
});

remindEmailCheckbox.addEventListener("change", async () => {
  const email = getActiveEmail();
  if (!email) {
    remindEmailCheckbox.checked = false;
    pendingReminderChoice = true;
    signupModalEl.classList.add("is-open");
    return;
  }
  const info = getActorTicket(latestQueue, userActorId(email));
  if (!info) return;
  await update(ref(db, "queue/reminders"), { [info.ticket]: remindEmailCheckbox.checked ? email : null });
});

nextBtn.addEventListener("click", (e) => { e.stopImmediatePropagation(); advanceLane("normal", 1); }, true);
prevBtn.addEventListener("click", (e) => { e.stopImmediatePropagation(); advanceLane("normal", -1); }, true);
nextPriorityBtn?.addEventListener("click", (e) => { e.stopImmediatePropagation(); advanceLane("priority", 1); }, true);
prevPriorityBtn?.addEventListener("click", (e) => { e.stopImmediatePropagation(); advanceLane("priority", -1); }, true);

clearBtn.addEventListener("click", async (e) => {
  e.stopImmediatePropagation();
  if (getActiveEmail() !== ADMIN) return;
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
    disabilityProof,
    avatarUrl: null
  };

  const users = JSON.parse(localStorage.getItem("sqms_users_v1") || "{}");
  users[email] = record;
  localStorage.setItem("sqms_users_v1", JSON.stringify(users));
  localStorage.setItem(SESSION_KEY, email);

  await set(ref(db, `users/${encodeEmail(email)}`), record);
  await migrateGuestTicketOnSignup(email, record);

  signupFormEl.reset();
  signupModalEl.classList.remove("is-open");
  authModalEl.classList.remove("is-open");
  profileWrapEl.classList.add("is-visible");
  guestAuthEl.classList.remove("is-visible");
  renderAvatarButton(record);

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

  await migrateGuestTicketOnLogin(email, account);

  loginModalEl.classList.remove("is-open");
  authModalEl.classList.remove("is-open");
  profileWrapEl.classList.add("is-visible");
  guestAuthEl.classList.remove("is-visible");
  renderAvatarButton(account);

  syncVisibility();
  drawQueue(latestQueue);
}, true);
