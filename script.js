/* =========================================
   REALSHIFT AI ADMIN — APPLICATION LOGIC
   ========================================= */

(() => {
  "use strict";

  let supabaseClient = null;
  let profiles = [];

  const $ = (id) => document.getElementById(id);

  function showMessage(message, isError = false) {
    const element = $("loginMessage");
    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#f06475" : "#24c78a";
  }

  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.remove("hidden");

    setTimeout(() => toast.classList.add("hidden"), 3500);
  }

  function loadSupabaseLibrary() {
    return new Promise((resolve, reject) => {
      if (window.supabase?.createClient) {
        resolve();
        return;
      }

      const script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.onload = resolve;
      script.onerror = () =>
        reject(new Error("Could not load the Supabase library."));

      document.head.appendChild(script);
    });
  }

  async function initializeSupabase() {
    await loadSupabaseLibrary();

    const config = window.REALSHIFT_CONFIG;

    if (!config?.supabaseUrl || !config?.supabasePublishableKey) {
      throw new Error("Supabase configuration is missing.");
    }

    supabaseClient = window.supabase.createClient(
      config.supabaseUrl,
      config.supabasePublishableKey,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );
  }

  async function checkAdminAccess(user) {
    const { data, error } = await supabaseClient
      .from("admin_users")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      throw new Error(
        "Administrator verification failed: " + error.message
      );
    }

    if (!data) {
      throw new Error(
        "This account is not authorized to access the admin dashboard."
      );
    }

    return data.role;
  }

  function showDashboard(user, role) {
    $("authScreen")?.classList.add("hidden");
    $("adminApp")?.classList.remove("hidden");

    const displayName = $("adminDisplayName");

    if (displayName) {
      displayName.textContent =
        user.email || "Administrator";
    }

    const avatar = document.querySelector(".avatar");

    if (avatar) {
      avatar.textContent =
        (user.email || "A").charAt(0).toUpperCase();
    }

    const securityStatus = $("securityStatus");

    if (securityStatus) {
      securityStatus.textContent =
        "Administrator access verified. Role: " + role;
    }

    loadDashboard();
  }

  function showLogin() {
    $("adminApp")?.classList.add("hidden");
    $("authScreen")?.classList.remove("hidden");
  }

  async function signOut() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      showToast("Could not sign out: " + error.message);
      return;
    }

    showLogin();
    showToast("You have signed out.");
  }

  async function handleLogin(event) {
    event.preventDefault();

    const email = $("adminEmail")?.value.trim();
    const password = $("adminPassword")?.value;

    if (!email || !password) {
      showMessage("Enter your email and password.", true);
      return;
    }

    const button = document.querySelector(
      "#adminLoginForm button[type='submit']"
    );

    if (button) {
      button.disabled = true;
      button.textContent = "Verifying...";
    }

    try {
      showMessage("Checking your account...");

      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      const role = await checkAdminAccess(data.user);

      showMessage("Administrator verified.");

      showDashboard(data.user, role);

      $("adminLoginForm")?.reset();

    } catch (error) {
      await supabaseClient.auth.signOut();

      showLogin();
      showMessage(error.message, true);

    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "Sign In Securely";
      }
    }
  }

  function createCell(value) {
    const cell = document.createElement("td");
    cell.textContent = value ?? "—";
    return cell;
  }

  async function loadUsers() {
    const body = $("usersTableBody");
    if (!body) return;

    body.innerHTML = "";

    const { data, error } = await supabaseClient
      .from("profiles")
      .select("id, display_name, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      body.innerHTML =
        "<tr><td colspan='4'>Could not load user profiles.</td></tr>";
      console.error("Profiles error:", error);
      return;
    }

    profiles = data || [];

    if (profiles.length === 0) {
      body.innerHTML =
        "<tr><td colspan='4'>No registered profiles found.</td></tr>";
      $("totalUsers").textContent = "0";
      return;
    }

    $("totalUsers").textContent = profiles.length;

    profiles.forEach((profile) => {
      const row = document.createElement("tr");

      const date = profile.created_at
        ? new Date(profile.created_at).toLocaleDateString()
        : "—";

      row.appendChild(
        createCell(profile.display_name || "Unnamed user")
      );

      // Customer emails are not exposed by the profiles table.
      row.appendChild(createCell("Protected"));

      row.appendChild(createCell(date));
      row.appendChild(createCell("Registered"));

      body.appendChild(row);
    });
  }

  async function loadDashboard() {
    await loadUsers();

    // These sections will be connected after their database
    // tables and payment integrations have been configured.

    if ($("activeSubscriptions")) {
      $("activeSubscriptions").textContent = "—";
    }

    if ($("totalPayments")) {
      $("totalPayments").textContent = "—";
    }

    if ($("activeServices")) {
      $("activeServices").textContent = "—";
    }
  }

  function setupNavigation() {
    document.querySelectorAll(".nav-link").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();

        const page = link.dataset.page;

        if (!page) return;

        document.querySelectorAll(".admin-page").forEach((section) => {
          section.classList.add("hidden");
        });

        const selectedPage = $(page);

        if (selectedPage) {
          selectedPage.classList.remove("hidden");
        }

        document.querySelectorAll(".nav-link").forEach((item) => {
          item.classList.remove("active");
        });

        link.classList.add("active");
      });
    });
  }

  function setupUserSearch() {
    const search = $("userSearch");

    if (!search) return;

    search.addEventListener("input", () => {
      const query = search.value.toLowerCase();

      const rows = $("usersTableBody")?.querySelectorAll("tr");

      rows?.forEach((row) => {
        row.style.display =
          row.textContent.toLowerCase().includes(query)
            ? ""
            : "none";
      });
    });
  }

  async function restoreSession() {
    const { data, error } =
      await supabaseClient.auth.getSession();

    if (error) throw error;

    const user = data.session?.user;

    if (!user) {
      showLogin();
      return;
    }

    try {
      const role = await checkAdminAccess(user);
      showDashboard(user, role);
    } catch (error) {
      await supabaseClient.auth.signOut();
      showLogin();
      showMessage(error.message, true);
    }
  }

  async function startApp() {
    try {
      await initializeSupabase();

      $("adminLoginForm")?.addEventListener(
        "submit",
        handleLogin
      );

      $("logoutButton")?.addEventListener(
        "click",
        signOut
      );

      setupNavigation();
      setupUserSearch();

      await restoreSession();

      supabaseClient.auth.onAuthStateChange(
        async (event, session) => {
          if (event === "SIGNED_OUT" || !session) {
            showLogin();
          }
        }
      );

    } catch (error) {
      console.error(error);
      showLogin();
      showMessage(error.message, true);
    }
  }

  startApp();

})();
