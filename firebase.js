    import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
    import { getDatabase, ref, set, get, update, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

    const firebaseConfig = {
      apiKey: "AIzaSyAlRlWokO051DzU59ElpM7F6V1QWONOIsI",
      authDomain: "sqms-b0ac0.firebaseapp.com",
      databaseURL: "https://sqms-b0ac0-default-rtdb.firebaseio.com/",
      projectId: "sqms-b0ac0",
      appId: "1:402735034603:web:1294e41debde18547a0eae"
    };

    const app = initializeApp(firebaseConfig);
    const db = getDatabase(app);

    const DEVICE_KEY = "sqms_device_id_v1";
    const SESSION_KEY = "sqms_active_session_v1";
    const GUEST_PASS_KEY = "sqms_guest_pass_v1";
    const GUEST_TTL_MS = 24 * 60 * 60 * 1000;
    const ADMIN = "elmer.buado@gmail.com";

    const signupFormEl = document.getElementById("signupForm");
    const loginFormEl = document.getElementById("loginForm");
    const loginEmailEl = document.getElementById("loginEmail");
    const loginPasswordEl = document.getElementById("loginPassword");
    const loginErrorEl = document.getElementById("loginError");
    const pressBtn = document.getElementById("pressHereBtn");
    const nextBtn = document.getElementById("nextQueueBtn");
    const prevBtn = document.getElementById("prevQueueBtn");
    const clearBtn = document.getElementById("clearQueueBtn");
    const queueListEl = document.getElementById("queueCellList");
    const servingNowEl = document.getElementById("servingNowNum");
    const servingPrevEl = document.getElementById("servingPrevNum");
    const numBigEl = document.getElementById("numBigVal");
    const placeBigEl = document.getElementById("placeBigVal");
    const authModalEl = document.getElementById("authModal");
    const signupModalEl = document.getElementById("signupModal");
    const loginModalEl = document.getElementById("loginModal");
    const profileWrapEl = document.getElementById("profileMenuWrap");
    const profileAvatarEl = document.getElementById("profileAvatarBtn");
    const guestAuthEl = document.getElementById("guestAuthActions");
    const adminControlsEl = document.getElementById("adminControls");

    let latestQueue = { lastNumber: 0, currentIndex: -1, items: [], holders: {}, actorTicket: {} };
    let isClaimingTicket = false;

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

    function guestActorId() {
      return getDeviceId();
    }

    function getCandidateActorIds() {
      const ids = [guestActorId()];
      const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
      if (email) ids.unshift(userActorId(email));
      return ids;
    }

    function pulseNumber() {
      numBigEl.classList.remove("is-pulsing");
      void numBigEl.offsetWidth;
      numBigEl.classList.add("is-pulsing");
    }

    function encodeEmail(email) {
      return email.trim().toLowerCase().replace(/\./g, ",");
    }

    function findOwnedTicket(state, candidateIds) {
      const holders = state?.holders && typeof state.holders === "object" ? state.holders : {};
      const actorTicket = state?.actorTicket && typeof state.actorTicket === "object" ? state.actorTicket : {};

      for (const id of candidateIds) {
        const mapped = actorTicket[id];
        if (mapped && holders[mapped] === id) return mapped;
      }
      for (const id of candidateIds) {
        const found = Object.keys(holders).find((t) => holders[t] === id);
        if (found) return found;
      }
      return null;
    }

    async function migrateGuestTicketToUser(email) {
      const guestId = guestActorId();
      const uId = userActorId(email);
      await runTransaction(ref(db, "queue"), (curr) => {
        if (!curr) return curr;
        const s = {
          lastNumber: curr.lastNumber || 0,
          currentIndex: typeof curr.currentIndex === "number" ? curr.currentIndex : -1,
          items: Array.isArray(curr.items) ? [...curr.items] : [],
          holders: curr.holders && typeof curr.holders === "object" ? { ...curr.holders } : {},
          actorTicket: curr.actorTicket && typeof curr.actorTicket === "object" ? { ...curr.actorTicket } : {}
        };

        const guestTicket =
          (s.actorTicket[guestId] && s.holders[s.actorTicket[guestId]] === guestId
            ? s.actorTicket[guestId]
            : null) || Object.keys(s.holders).find((t) => s.holders[t] === guestId) || null;

        if (!guestTicket) return curr;

        const existingUserTicket =
          (s.actorTicket[uId] && s.holders[s.actorTicket[uId]] === uId
            ? s.actorTicket[uId]
            : null) || Object.keys(s.holders).find((t) => holdersHasUser(s.holders, t, uId)) || null;

        if (existingUserTicket && existingUserTicket !== guestTicket) {
          const guestIdx = s.items.indexOf(guestTicket);
          if (guestIdx !== -1) {
            s.items.splice(guestIdx, 1);
            if (s.currentIndex > guestIdx) s.currentIndex -= 1;
            if (s.currentIndex >= s.items.length) s.currentIndex = s.items.length - 1;
          }
          delete s.holders[guestTicket];
          delete s.actorTicket[guestId];
          return s;
        }

        s.holders[guestTicket] = uId;
        s.actorTicket[uId] = guestTicket;
        delete s.actorTicket[guestId];
        return s;
      });
    }

    function holdersHasUser(holders, ticket, uId) {
      return holders[ticket] === uId;
    }

    function syncUIForAuth(account) {
      const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
      const guestPass = getGuestPass();

      if (account && email) {
        const fi = (account.firstName || "").charAt(0);
        const li = (account.lastName || "").charAt(0);
        profileAvatarEl.textContent = (fi + li).toUpperCase() || "?";
        profileWrapEl.classList.add("is-visible");
        guestAuthEl.classList.remove("is-visible");
        authModalEl.classList.remove("is-open");
      } else {
        profileAvatarEl.textContent = "";
        profileWrapEl.classList.remove("is-visible");
        if (guestPass) {
          authModalEl.classList.remove("is-open");
          guestAuthEl.classList.add("is-visible");
        } else {
          guestAuthEl.classList.remove("is-visible");
          authModalEl.classList.add("is-open");
        }
      }

      adminControlsEl.classList.toggle("is-visible", email === ADMIN);
    }

    function drawQueue(state) {
      latestQueue = {
        lastNumber: state?.lastNumber || 0,
        currentIndex: typeof state?.currentIndex === "number" ? state.currentIndex : -1,
        items: Array.isArray(state?.items) ? state.items : [],
        holders: state?.holders && typeof state.holders === "object" ? state.holders : {},
        actorTicket: state?.actorTicket && typeof state.actorTicket === "object" ? state.actorTicket : {}
      };

      const serving = latestQueue.currentIndex >= 0 ? latestQueue.items[latestQueue.currentIndex] : null;
      servingNowEl.textContent = serving || "---";
      servingPrevEl.textContent =
        latestQueue.currentIndex > 0 && latestQueue.items[latestQueue.currentIndex - 1]
          ? `Previous: ${latestQueue.items[latestQueue.currentIndex - 1]}`
          : "Previous: ---";

      queueListEl.innerHTML = "";
      const upcoming = latestQueue.items.slice(Math.max(0, latestQueue.currentIndex));
      if (!upcoming.length) {
        queueListEl.innerHTML = "<div>No tickets</div>";
      } else {
        upcoming.forEach((ticket) => {
          const row = document.createElement("div");
          row.style.fontSize = "18px";
          row.style.fontWeight = ticket === serving ? "800" : "500";
          row.style.color = ticket === serving ? "#2563eb" : "#0f172a";
          row.textContent = ticket;
          queueListEl.appendChild(row);
        });
      }

      const myTicket = findOwnedTicket(latestQueue, getCandidateActorIds());
      if (myTicket) {
        const idx = latestQueue.items.indexOf(myTicket);
        const base = Math.max(0, latestQueue.currentIndex);
        if (idx === -1 || idx < base) {
          numBigEl.textContent = "---";
          placeBigEl.textContent = "---";
        } else {
          numBigEl.textContent = myTicket;
          placeBigEl.textContent = `#${String(idx - base + 1).padStart(2, "0")}`;
        }
      } else {
        numBigEl.textContent = "---";
        placeBigEl.textContent = "---";
      }
    }

    ensureGuestPassOnLoad();

    onValue(ref(db, "queue"), (snap) => drawQueue(snap.val()));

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
      syncUIForAuth(record);
      drawQueue(latestQueue);
    }, true);

    loginFormEl.addEventListener("submit", async (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();

      const email = loginEmailEl.value.trim().toLowerCase();
      const password = loginPasswordEl.value;
      const snap = await get(ref(db, `users/${encodeEmail(email)}`));
      const users = JSON.parse(localStorage.getItem("sqms_users_v1") || "{}");
      const account = snap.exists() ? snap.val() : users[email];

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
      syncUIForAuth(account);
      drawQueue(latestQueue);
    }, true);

    pressBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (isClaimingTicket) return;

      const candidateIds = getCandidateActorIds();
      const existing = findOwnedTicket(latestQueue, candidateIds);
      if (existing) {
        const idx = latestQueue.items.indexOf(existing);
        const base = Math.max(0, latestQueue.currentIndex);
        if (idx !== -1 && idx >= base) {
          numBigEl.textContent = existing;
          pulseNumber();
          return;
        }
      }

      const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
      const primaryId = email ? userActorId(email) : guestActorId();

      isClaimingTicket = true;
      try {
        await runTransaction(ref(db, "queue"), (curr) => {
          const s = {
            lastNumber: curr?.lastNumber || 0,
            currentIndex: typeof curr?.currentIndex === "number" ? curr.currentIndex : -1,
            items: Array.isArray(curr?.items) ? [...curr.items] : [],
            holders: curr?.holders && typeof curr.holders === "object" ? { ...curr.holders } : {},
            actorTicket: curr?.actorTicket && typeof curr.actorTicket === "object" ? { ...curr.actorTicket } : {}
          };

          const base = Math.max(0, s.currentIndex);
          const ownedTicket = findOwnedTicket(s, candidateIds);
          if (ownedTicket) {
            const idx = s.items.indexOf(ownedTicket);
            if (idx !== -1 && idx >= base) {
              return s;
            }
          }

          if (s.lastNumber >= 999) return s;
          s.lastNumber += 1;
          const ticket = String(s.lastNumber).padStart(3, "0");
          s.items.push(ticket);
          s.holders[ticket] = primaryId;
          s.actorTicket[primaryId] = ticket;
          if (s.currentIndex === -1) s.currentIndex = 0;
          return s;
        });
      } finally {
        isClaimingTicket = false;
      }
    }, true);

    nextBtn.addEventListener("click", async (e) => {
      e.stopImmediatePropagation();
      const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
      if (email !== ADMIN) return;
      if (latestQueue.currentIndex < latestQueue.items.length - 1) {
        await update(ref(db, "queue"), { currentIndex: latestQueue.currentIndex + 1 });
      }
    }, true);

    prevBtn.addEventListener("click", async (e) => {
      e.stopImmediatePropagation();
      const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
      if (email !== ADMIN) return;
      if (latestQueue.currentIndex > 0) {
        await update(ref(db, "queue"), { currentIndex: latestQueue.currentIndex - 1 });
      }
    }, true);

    clearBtn.addEventListener("click", async (e) => {
      e.stopImmediatePropagation();
      const email = (localStorage.getItem(SESSION_KEY) || "").toLowerCase();
      if (email !== ADMIN) return;
      await set(ref(db, "queue"), { lastNumber: 0, currentIndex: -1, items: [], holders: {}, actorTicket: {} });
    }, true);
