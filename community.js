(function () {
  "use strict";

  const cfg = window.PIXELPORT_SUPABASE_CONFIG || {};
  const hasSdk = !!(window.supabase && typeof window.supabase.createClient === "function");
  const hasConfig = !!(cfg.url && cfg.anonKey &&
    !cfg.url.includes("YOUR-PROJECT") &&
    !cfg.anonKey.includes("YOUR_SUPABASE"));

  let client = null;
  let user = null;
  let authSubscription = null;
  let deepLinkHandled = false;
  let activePlayRequest = 0;

  const $ = (selector, root = document) => root.querySelector(selector);
  const MAX_FILE_SIZE = 2 * 1024 * 1024;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

  function status(message, isError = false) {
    const node = $("#pp-status");
    if (!node) return;
    node.textContent = message;
    node.style.color = isError ? "#ff9b9b" : "#79e9c5";
  }

  function setUser(nextUser) {
    user = nextUser || null;
    const app = $("#pp-community");
    if (!app) return;

    const displayName = user?.user_metadata?.display_name || user?.email || "Player account";
    $("#pp-auth-title", app).textContent = displayName;
    $("#pp-auth-info", app).textContent = user
      ? "Signed in — you can publish HTML games."
      : "Sign in or create an account to publish games.";
    $("#pp-auth-form", app).classList.toggle("pp-hidden", !!user);
    $("#pp-signout", app).classList.toggle("pp-hidden", !user);
    $("#pp-upload-panel", app).classList.toggle("pp-hidden", !user);
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.textContent = label || "Please wait…";
    } else {
      button.textContent = button.dataset.originalText || button.textContent;
      delete button.dataset.originalText;
    }
    button.disabled = busy;
  }

  function makeInterface() {
    const launch = document.createElement("button");
    launch.id = "pp-community-launch";
    launch.type = "button";
    launch.textContent = "🎮 COMMUNITY";
    launch.setAttribute("aria-label", "Open PixelPort Community Arcade");

    const app = document.createElement("section");
    app.id = "pp-community";
    app.setAttribute("aria-label", "PixelPort Community Arcade");
    app.innerHTML = `
      <div class="pp-wrap">
        <div class="pp-top">
          <div>
            <div class="pp-muted">PIXELPORT ARCADE NETWORK</div>
            <h1>Community Arcade</h1>
          </div>
          <div class="pp-row" style="flex:0 0 auto">
            <button id="pp-refresh" type="button">↻ Refresh</button>
            <button class="pp-close" id="pp-close" type="button" aria-label="Close">×</button>
          </div>
        </div>

        <div class="pp-panel">
          <div class="pp-row">
            <div>
              <strong id="pp-auth-title">Player account</strong>
              <div class="pp-muted" id="pp-auth-info">Sign in or create an account to publish games.</div>
            </div>
            <button id="pp-signout" class="pp-hidden" type="button">Sign out</button>
          </div>
          <div id="pp-auth-form">
            <div class="pp-row">
              <label>Display name
                <input id="pp-name" maxlength="32" autocomplete="nickname" placeholder="Arcade nickname">
              </label>
              <label>Email
                <input id="pp-email" type="email" autocomplete="email" placeholder="you@example.com">
              </label>
              <label>Password
                <input id="pp-password" type="password" minlength="6" autocomplete="current-password" placeholder="At least 6 characters">
              </label>
            </div>
            <div class="pp-row">
              <button class="primary" id="pp-signin" type="button">Sign in</button>
              <button id="pp-signup" type="button">Create account</button>
            </div>
          </div>
          <div class="pp-status" id="pp-status" role="status" aria-live="polite"></div>
        </div>

        <div class="pp-panel pp-hidden" id="pp-upload-panel">
          <h2>Publish an HTML game</h2>
          <div class="pp-muted">Your game becomes public as soon as its upload succeeds. HTML files up to 2 MB are supported.</div>
          <div class="pp-row">
            <label>Game title
              <input id="pp-title" maxlength="60" placeholder="My arcade game">
            </label>
            <label>Category
              <select id="pp-category">
                <option value="arcade">Arcade</option>
                <option value="action">Action</option>
                <option value="puzzle">Puzzle</option>
                <option value="strategy">Strategy</option>
                <option value="casual">Casual</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>
          <label>Description
            <textarea id="pp-description" maxlength="280" placeholder="Tell players about your game"></textarea>
          </label>
          <label>HTML file
            <input id="pp-file" type="file" accept=".html,text/html">
          </label>
          <label class="pp-catalogue-choice"><input id="pp-show-in-arcade" type="checkbox" checked> Also show this game in the main PixelPort arcade and make it searchable</label>
          <button class="primary" id="pp-upload" type="button">Upload and publish</button>
        </div>

        <h2>Published games</h2>
        <div id="pp-games" class="pp-grid" aria-live="polite">
          <div class="pp-panel">Loading games…</div>
        </div>

        <div class="pp-panel pp-hidden" id="pp-player">
          <div class="pp-top">
            <h2 id="pp-player-title">Game</h2>
            <div class="pp-row" style="flex:0 0 auto">
              <button id="pp-player-fullscreen" type="button">⛶ Fullscreen</button>
              <button id="pp-player-close" type="button">Close game</button>
            </div>
          </div>
          <iframe id="pp-frame" title="Community game" sandbox="allow-scripts allow-forms allow-pointer-lock" allow="fullscreen; autoplay; gamepad; pointer-lock" referrerpolicy="no-referrer"></iframe>
        </div>

        <p class="pp-muted">Community uploads are untrusted HTML and run in an isolated sandbox. Only upload games you have permission to share. Never upload passwords, keys, or private information.</p>
      </div>`;

    document.body.append(launch, app);

    launch.addEventListener("click", () => {
      app.classList.add("open");
      loadGames();
    });
    $("#pp-close", app).addEventListener("click", () => app.classList.remove("open"));
    $("#pp-refresh", app).addEventListener("click", loadGames);
    $("#pp-player-close", app).addEventListener("click", () => {
      activePlayRequest++;
      const frame = $("#pp-frame", app);
      frame.srcdoc = "";
      frame.src = "about:blank";
      $("#pp-player", app).classList.add("pp-hidden");
    });
    $("#pp-player-fullscreen", app).addEventListener("click", async () => {
      const frame = $("#pp-frame", app);
      try {
        if (frame.requestFullscreen) await frame.requestFullscreen();
        else status("Fullscreen is not supported by this browser.", true);
      } catch (error) {
        status(error?.message || "Could not enter fullscreen.", true);
      }
    });
    $("#pp-signin", app).addEventListener("click", signIn);
    $("#pp-signup", app).addEventListener("click", signUp);
    $("#pp-signout", app).addEventListener("click", signOut);
    $("#pp-upload", app).addEventListener("click", upload);

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && app.classList.contains("open")) {
        app.classList.remove("open");
      }
    });
  }

  async function signUp() {
    if (!client) return status("The community service is unavailable. Refresh the page and try again.", true);

    const emailInput = $("#pp-email");
    const password = $("#pp-password").value;
    const name = ($("#pp-name").value.trim() || "PixelPort Player").slice(0, 32);
    const email = emailInput.value.trim();

    if (!email || !emailInput.checkValidity()) return status("Enter a valid email address.", true);
    if (password.length < 6) return status("Use a password with at least 6 characters.", true);

    const button = $("#pp-signup");
    setBusy(button, true, "Creating account…");
    status("Creating your account…");
    try {
      const redirectUrl = new URL("./", window.location.href).href;
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: name },
          emailRedirectTo: redirectUrl
        }
      });
      if (error) throw error;

      if (data?.session) {
        status("Account created and signed in. Welcome to PixelPort!");
        setUser(data.user);
        await loadGames();
      } else {
        status("Account created. Check your email for the confirmation link, then return here and sign in.");
      }
    } catch (error) {
      status(error?.message || "Account creation failed. Please try again.", true);
    } finally {
      setBusy(button, false);
    }
  }

  async function signIn() {
    if (!client) return status("The community service is unavailable. Refresh the page and try again.", true);

    const emailInput = $("#pp-email");
    const email = emailInput.value.trim();
    const password = $("#pp-password").value;
    if (!email || !emailInput.checkValidity()) return status("Enter a valid email address.", true);
    if (!password) return status("Enter your password.", true);

    const button = $("#pp-signin");
    setBusy(button, true, "Signing in…");
    status("Signing in…");
    try {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      setUser(data.user);
      status("Signed in successfully.");
      await loadGames();
    } catch (error) {
      status(error?.message || "Sign-in failed. Check your details and try again.", true);
    } finally {
      setBusy(button, false);
    }
  }

  async function signOut() {
    if (!client) return;
    const button = $("#pp-signout");
    setBusy(button, true, "Signing out…");
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      setUser(null);
      status("Signed out.");
      await loadGames();
    } catch (error) {
      status(error?.message || "Sign-out failed. Please try again.", true);
    } finally {
      setBusy(button, false);
    }
  }

  async function loadGames() {
    const box = $("#pp-games");
    if (!box || !client) return;

    box.innerHTML = '<div class="pp-panel">Loading games…</div>';
    try {
      const { data, error } = await client
        .from("community_games")
        .select("id,creator_id,creator_name,title,description,category,storage_path,file_size,created_at,show_in_arcade")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;

      box.replaceChildren();
      window.dispatchEvent(new CustomEvent("pixelport:community-games", { detail: { games: data || [] } }));
      if (!data?.length) {
        box.innerHTML = '<div class="pp-panel">No community games yet. Be the first to publish one!</div>';
        await maybeOpenSharedGame([]);
        return;
      }

      for (const game of data) {
        const card = document.createElement("article");
        card.className = "pp-game";

        const title = document.createElement("h3");
        title.textContent = game.title;
        const description = document.createElement("p");
        description.textContent = game.description || "No description provided.";
        const meta = document.createElement("div");
        meta.className = "pp-muted";
        meta.textContent = `${game.category || "game"} · by ${game.creator_name || "Player"} · ${new Date(game.created_at).toLocaleDateString()}`;

        const actions = document.createElement("div");
        actions.className = "pp-row";
        const play = document.createElement("button");
        play.className = "primary";
        play.type = "button";
        play.textContent = "▶ Play";
        play.addEventListener("click", () => playGame(game));
        actions.append(play);

        const share = document.createElement("button");
        share.type = "button";
        share.textContent = "↗ Share";
        share.addEventListener("click", () => shareGame(game));
        actions.append(share);

        if (user && user.id === game.creator_id) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.textContent = "Delete";
          remove.addEventListener("click", () => deleteGame(game, remove));
          actions.append(remove);
        }

        card.append(title, description, meta, actions);
        box.append(card);
      }
      await maybeOpenSharedGame(data);
    } catch (error) {
      box.innerHTML = '<div class="pp-panel">The community gallery could not load. Check your connection and refresh.</div>';
      status(error?.message || "Unable to load community games.", true);
    }
  }

  function escapeAttribute(value) {
    return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  async function maybeOpenSharedGame(games) {
    const sharedId = new URLSearchParams(window.location.search).get("communityGame");
    if (!sharedId || deepLinkHandled) return;
    deepLinkHandled = true;

    let game = games.find(item => item.id === sharedId);
    if (!game) {
      const { data, error } = await client
        .from("community_games")
        .select("id,creator_id,creator_name,title,description,category,storage_path,file_size,created_at,show_in_arcade")
        .eq("id", sharedId)
        .maybeSingle();
      if (error) throw error;
      game = data;
    }

    if (!game) {
      status("This shared game is unavailable or has been removed.", true);
      return;
    }

    $("#pp-community").classList.add("open");
    await playGame(game);
  }

  async function playGame(game) {
    const frame = $("#pp-frame");
    const player = $("#pp-player");
    const requestId = ++activePlayRequest;
    const { data: publicData, error: publicError } = client.storage
      .from("pixelport-games")
      .getPublicUrl(game.storage_path);

    if (publicError || !publicData?.publicUrl) {
      status(publicError?.message || "Could not find the public game file.", true);
      return;
    }

    player.classList.remove("pp-hidden");
    $("#pp-player-title").textContent = game.title;
    frame.src = "about:blank";
    frame.srcdoc = "<!doctype html><html><body style='font:16px system-ui;padding:24px'>Loading game…</body></html>";
    player.scrollIntoView({ behavior: "smooth", block: "start" });
    status("Downloading " + game.title + "…");

    try {
      // Supabase intentionally serves HTML Storage objects as text/plain.
      // Download the raw bytes, then let the browser parse them using srcdoc.
      const { data: fileBlob, error: downloadError } = await client.storage
        .from("pixelport-games")
        .download(game.storage_path);
      if (downloadError) throw downloadError;
      if (!fileBlob) throw new Error("The game file was empty or could not be downloaded.");

      let source = await fileBlob.text();
      source = source.replace(/^\uFEFF/, "").trim();

      // People sometimes save a copied HTML code block including Markdown fences.
      source = source.replace(/^\s*`{3}(?:html)?\s*/i, "").replace(/\s*`{3}\s*$/, "").trim();

      // Some editors save HTML source as escaped text. Decode only when the
      // document's opening tags are visibly HTML-escaped.
      if (/&lt;\s*(?:!doctype|html)\b/i.test(source)) {
        source = source
          .replace(/&lt;/gi, "<")
          .replace(/&gt;/gi, ">")
          .replace(/&quot;/gi, '"')
          .replace(/&#39;|&apos;/gi, "'");
      }

      if (!source) throw new Error("This game file is empty.");
      if (!/<(?:!doctype\s+html|html|head|body|canvas|script|style|main|div|section|svg|button)\b/i.test(source)) {
        throw new Error("This upload is not a playable HTML page. Please upload the actual .html file, not a JavaScript snippet or a screenshot of code.");
      }

      const folderUrl = new URL("./", publicData.publicUrl).href;
      const baseTag = '<base href="' + escapeAttribute(folderUrl) + '">';
      let documentHtml = source;
      if (/<head\b[^>]*>/i.test(documentHtml)) {
        documentHtml = documentHtml.replace(/<head\b[^>]*>/i, match => match + '<meta charset="utf-8">' + baseTag);
      } else if (/<html\b[^>]*>/i.test(documentHtml)) {
        documentHtml = documentHtml.replace(/<html\b[^>]*>/i, match => match + '<head><meta charset="utf-8">' + baseTag + '</head>');
      } else {
        documentHtml = '<!doctype html><html><head><meta charset="utf-8">' + baseTag + '</head><body>' + documentHtml + '</body></html>';
      }

      if (requestId !== activePlayRequest) return;
      frame.srcdoc = documentHtml;
      status("Playing " + game.title + ". The uploaded HTML is now running inside the game player.");
    } catch (error) {
      if (requestId !== activePlayRequest) return;
      frame.srcdoc = "";
      status(error?.message || "Could not load this game. Please try again.", true);
    }
  }

  async function shareGame(game) {
    const link = new URL(window.location.href);
    link.searchParams.set("communityGame", game.id);
    link.hash = "community";
    try {
      await navigator.clipboard.writeText(link.href);
      status("Public game link copied. Anyone with the link can open this game in PixelPort.");
    } catch (_) {
      window.prompt("Copy this public game link:", link.href);
    }
  }

  async function upload() {
    if (!user) return status("Sign in before publishing a game.", true);

    const file = $("#pp-file").files[0];
    const title = $("#pp-title").value.trim();
    const description = $("#pp-description").value.trim();
    const category = $("#pp-category").value;
    const showInArcade = $("#pp-show-in-arcade")?.checked !== false;

    if (title.length < 2 || title.length > 60) return status("Game titles must be between 2 and 60 characters.", true);
    if (!file) return status("Choose an HTML file to upload.", true);
    if (!file.name.toLowerCase().endsWith(".html")) return status("Choose a file ending in .html.", true);
    if (file.size < 1 || file.size > MAX_FILE_SIZE) return status("The HTML file must be between 1 byte and 2 MB.", true);

    const htmlSource = await file.text();
    if (!/<(?:!doctype|html|head|body|canvas|script|style|main|div|section|svg|button)\b/i.test(htmlSource)) {
      return status("That file does not look like a complete HTML game. Upload an .html page with HTML markup and its game code inside it.", true);
    }

    const button = $("#pp-upload");
    setBusy(button, true, "Uploading…");
    status("Uploading your game…");

    const path = user.id + "/" + crypto.randomUUID() + ".html";
    let uploaded = false;

    try {
      const { error: uploadError } = await client.storage
        .from("pixelport-games")
        .upload(path, file, { contentType: "text/html", upsert: false });
      if (uploadError) throw uploadError;
      uploaded = true;

      const { error: insertError } = await client.from("community_games").insert({
        creator_id: user.id,
        creator_name: (user.user_metadata?.display_name || "PixelPort Player").slice(0, 32),
        title,
        description,
        category,
        storage_path: path,
        file_size: file.size,
        show_in_arcade: showInArcade
      });
      if (insertError) throw insertError;

      $("#pp-title").value = "";
      $("#pp-description").value = "";
      $("#pp-file").value = "";
      if ($("#pp-show-in-arcade")) $("#pp-show-in-arcade").checked = true;
      status(showInArcade ? "Published to the Community Arcade and main searchable catalogue!" : "Published to the Community Arcade. It is not listed in the main catalogue.");
      await loadGames();
    } catch (error) {
      if (uploaded) {
        const { error: cleanupError } = await client.storage.from("pixelport-games").remove([path]);
        if (cleanupError) {
          status("The game record failed and the uploaded file could not be cleaned up: " + (cleanupError.message || "storage error"), true);
          return;
        }
      }
      status(error?.message || "Upload failed. Please try again.", true);
    } finally {
      setBusy(button, false);
    }
  }

  async function deleteGame(game, button) {
    if (!user || user.id !== game.creator_id) return;
    if (!window.confirm(`Delete "${game.title}"? This cannot be undone.`)) return;

    setBusy(button, true, "Deleting…");
    try {
      const { error: fileError } = await client.storage
        .from("pixelport-games")
        .remove([game.storage_path]);
      if (fileError) throw fileError;

      const { error: rowError } = await client
        .from("community_games")
        .delete()
        .eq("id", game.id)
        .eq("creator_id", user.id);
      if (rowError) throw rowError;

      status("Game deleted.");
      await loadGames();
    } catch (error) {
      status(error?.message || "Could not delete that game.", true);
    } finally {
      setBusy(button, false);
    }
  }

  window.PixelPortCommunityPlay = async function (communityGameId) {
    if (!client) return status("The community service is unavailable. Refresh and try again.", true);
    const { data, error } = await client.from("community_games")
      .select("id,creator_id,creator_name,title,description,category,storage_path,file_size,created_at,show_in_arcade")
      .eq("id", communityGameId)
      .maybeSingle();
    if (error) return status(error.message || "Could not load this community game.", true);
    if (!data || !data.show_in_arcade) return status("This game is no longer listed in the main arcade.", true);
    $("#pp-community").classList.add("open");
    await playGame(data);
  };

  function start() {
    makeInterface();
    if (new URLSearchParams(window.location.search).has("communityGame")) {
      $("#pp-community").classList.add("open");
    }

    if (!hasSdk || !hasConfig) {
      const message = !hasSdk
        ? "The account library did not load. Check your connection and refresh this page."
        : "The community backend is not configured. Please contact the PixelPort administrator.";
      status(message, true);
      $("#pp-signin").disabled = true;
      $("#pp-signup").disabled = true;
      $("#pp-upload-panel").classList.add("pp-hidden");
      $("#pp-games").innerHTML = '<div class="pp-panel">Community accounts are temporarily unavailable. The arcade games are still playable.</div>';
      return;
    }

    client = window.supabase.createClient(cfg.url, cfg.anonKey);
    authSubscription = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });

    client.auth.getSession().then(({ data, error }) => {
      if (error) status(error.message, true);
      setUser(data?.session?.user || null);
      loadGames();
    }).catch(error => {
      status(error?.message || "Could not restore your sign-in session.", true);
      loadGames();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }

  window.addEventListener("beforeunload", () => {
    authSubscription?.data?.subscription?.unsubscribe?.();
  });
})();