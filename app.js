    const USERS_STORAGE_KEY = "sqms_users_v1";
    const SESSION_STORAGE_KEY = "sqms_active_session_v1";
    const GUEST_PASS_KEY = "sqms_guest_pass_v1";
    const DEVICE_STORAGE_KEY = "sqms_device_id_v1";
    const GUEST_TTL_MS = 24 * 60 * 60 * 1000;
    const ADMIN_EMAIL = "elmer.buado@gmail.com";

    const authModal = document.getElementById("authModal");
    const guestBtn = document.getElementById("guestBtn");
    const signupBtn = document.getElementById("signupBtn");
    const loginBtn = document.getElementById("loginBtn");

    const signupModal = document.getElementById("signupModal");
    const signupForm = document.getElementById("signupForm");
    const backToAuthBtn = document.getElementById("backToAuthBtn");

    const loginModal = document.getElementById("loginModal");
    const loginForm = document.getElementById("loginForm");
    const loginEmailInput = document.getElementById("loginEmail");
    const loginPasswordInput = document.getElementById("loginPassword");
    const loginError = document.getElementById("loginError");
    const backFromLoginBtn = document.getElementById("backFromLoginBtn");

    const guestAuthActions = document.getElementById("guestAuthActions");
    const headerLoginBtn = document.getElementById("headerLoginBtn");
    const headerSignupBtn = document.getElementById("headerSignupBtn");

    const profileMenuWrap = document.getElementById("profileMenuWrap");
    const profileAvatarBtn = document.getElementById("profileAvatarBtn");
    const profileDropdown = document.getElementById("profileDropdown");
    const signOutOption = document.getElementById("signOutOption");
    const adminControls = document.getElementById("adminControls");

    const THEME_KEY = "sqms_theme_v1";
    const themeSelect = document.getElementById("themeSelect");
    const profileModal = document.getElementById("profileModal");
    const settingsModal = document.getElementById("settingsModal");
    const profileOption = document.getElementById("profileOption");
    const settingsOption = document.getElementById("settingsOption");
    const closeProfileBtn = document.getElementById("closeProfileBtn");
    const closeSettingsBtn = document.getElementById("closeSettingsBtn");
    
    function applyTheme(theme) {
      const value = theme || "default";
      document.body.setAttribute("data-theme", value);
      localStorage.setItem(THEME_KEY, value);
      if (themeSelect) themeSelect.value = value;
    }
    
    applyTheme(localStorage.getItem(THEME_KEY) || "default");
    
    themeSelect?.addEventListener("change", () => {
      applyTheme(themeSelect.value);
    });
    
    profileOption?.addEventListener("click", () => {
      profileDropdown.classList.remove("is-open");
      profileAvatarBtn.setAttribute("aria-expanded", "false");
      window.dispatchEvent(new Event("sqms:open-profile"));
      profileModal?.classList.add("is-open");
    });
    
    settingsOption?.addEventListener("click", () => {
      profileDropdown.classList.remove("is-open");
      profileAvatarBtn.setAttribute("aria-expanded", "false");
      applyTheme(localStorage.getItem(THEME_KEY) || "default");
      settingsModal?.classList.add("is-open");
    });
    
    closeProfileBtn?.addEventListener("click", () => profileModal?.classList.remove("is-open"));
    closeSettingsBtn?.addEventListener("click", () => settingsModal?.classList.remove("is-open"));

    function getUsers() {
      try {
        return JSON.parse(localStorage.getItem(USERS_STORAGE_KEY)) || {};
      } catch {
        return {};
      }
    }

    function saveUsers(users) {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    }

    function getOrCreateDeviceId() {
      let d = localStorage.getItem(DEVICE_STORAGE_KEY);
      if (!d) {
        d = "g_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem(DEVICE_STORAGE_KEY, d);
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

    function grantGuestPass() {
      const token = "gp_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const record = {
        token,
        deviceId: getOrCreateDeviceId(),
        expiresAt: Date.now() + GUEST_TTL_MS
      };
      localStorage.setItem(GUEST_PASS_KEY, JSON.stringify(record));
      return record;
    }

    function clearLoginErrors() {
      loginEmailInput.classList.remove("is-error");
      loginPasswordInput.classList.remove("is-error");
      loginError.textContent = "";
    }

    function readFileAsDataUrl(file) {
      return new Promise((resolve) => {
        if (!file || file.size === 0) {
          resolve(null);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve({ name: file.name, type: file.type, dataUrl: reader.result });
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
    }

    function syncHeaderAuthState(email) {
      const users = getUsers();
      const account = email ? users[email] : null;
      const guestPass = getGuestPass();

      if (account) {
        const firstInitial = (account.firstName || "").charAt(0);
        const lastInitial = (account.lastName || "").charAt(0);
        profileAvatarBtn.textContent = (firstInitial + lastInitial).toUpperCase() || "?";
        profileMenuWrap.classList.add("is-visible");
        guestAuthActions.classList.remove("is-visible");
      } else {
        profileAvatarBtn.textContent = "";
        profileMenuWrap.classList.remove("is-visible");
        guestAuthActions.classList.toggle("is-visible", Boolean(guestPass) && !authModal.classList.contains("is-open"));
      }

      adminControls.classList.toggle(
        "is-visible",
        Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase())
      );
    }

    function applyAuthGate() {
      const activeEmail = (localStorage.getItem(SESSION_STORAGE_KEY) || "").toLowerCase();
      const users = getUsers();
      const guestPass = getGuestPass();

      if (activeEmail && users[activeEmail]) {
        authModal.classList.remove("is-open");
        syncHeaderAuthState(activeEmail);
      } else if (guestPass) {
        authModal.classList.remove("is-open");
        syncHeaderAuthState(null);
      } else {
        authModal.classList.add("is-open");
        syncHeaderAuthState(null);
      }
    }

    guestBtn.addEventListener("click", () => {
      grantGuestPass();
      authModal.classList.remove("is-open");
      syncHeaderAuthState(null);
    });

    signupBtn.addEventListener("click", () => {
      authModal.classList.remove("is-open");
      signupModal.classList.add("is-open");
    });

    backToAuthBtn.addEventListener("click", () => {
      signupModal.classList.remove("is-open");
      applyAuthGate();
    });

    loginBtn.addEventListener("click", () => {
      clearLoginErrors();
      loginForm.reset();
      authModal.classList.remove("is-open");
      loginModal.classList.add("is-open");
    });

    backFromLoginBtn.addEventListener("click", () => {
      clearLoginErrors();
      loginModal.classList.remove("is-open");
      applyAuthGate();
    });

    [loginEmailInput, loginPasswordInput].forEach((input) => {
      input.addEventListener("input", clearLoginErrors);
    });

    headerLoginBtn.addEventListener("click", () => {
      clearLoginErrors();
      loginForm.reset();
      loginModal.classList.add("is-open");
    });

    headerSignupBtn.addEventListener("click", () => {
      signupForm.reset();
      signupModal.classList.add("is-open");
    });

    profileAvatarBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = profileDropdown.classList.toggle("is-open");
      profileAvatarBtn.setAttribute("aria-expanded", String(isOpen));
    });

    document.addEventListener("click", (e) => {
      if (!profileMenuWrap.contains(e.target)) {
        profileDropdown.classList.remove("is-open");
        profileAvatarBtn.setAttribute("aria-expanded", "false");
      }
    });

    signOutOption.addEventListener("click", () => {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      profileDropdown.classList.remove("is-open");
      profileAvatarBtn.setAttribute("aria-expanded", "false");
      applyAuthGate();
    });

    window.addEventListener("DOMContentLoaded", () => {
      applyAuthGate();
    });

    const header = document.getElementById("siteHeader");
    let lastScrollY = window.scrollY;
    let ticking = false;
    const threshold = 10;

    function updateHeader() {
      const currentY = window.scrollY;

      if (currentY <= header.offsetHeight) {
        header.classList.remove("is-hidden");
      } else if (Math.abs(currentY - lastScrollY) >= threshold) {
        if (currentY > lastScrollY) {
          header.classList.add("is-hidden");
        } else {
          header.classList.remove("is-hidden");
        }
        lastScrollY = currentY;
      }

      ticking = false;
    }

    window.addEventListener("scroll", () => {
      if (!ticking) {
        window.requestAnimationFrame(updateHeader);
        ticking = true;
      }
    }, { passive: true });
    const closeSignupBtn = document.getElementById("closeSignupBtn");
    if (closeSignupBtn) {
      closeSignupBtn.addEventListener("click", () => {
        signupModal.classList.remove("is-open");
        applyAuthGate();
      });
    }
    
    const ADMIN_WINDOW_KEY = "sqms_admin_window_v1";
    const adminWindowInput = document.getElementById("adminWindowInput");
    if (adminWindowInput) {
      adminWindowInput.value = localStorage.getItem(ADMIN_WINDOW_KEY) || "";
      adminWindowInput.addEventListener("input", () => {
        localStorage.setItem(ADMIN_WINDOW_KEY, adminWindowInput.value.trim());
      });
    }
