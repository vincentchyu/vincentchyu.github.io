(function () {
  const MOBILE_BREAKPOINT = 768;

  const navItems = [
    { id: "portfolio", label: "Portfolio", href: "web/photography/" },
    { id: "footprint", label: "Footprint", href: "web/tracks/" },
    { id: "sonic", label: "Sonic Lens", href: "web/sonic-lens/" },
    { id: "media", label: "Media", href: "web/media/" },
    { id: "tools", label: "Tools", href: "web/tools/" },
    { id: "about", label: "About", href: "web/photography/dist/about_me.html" },
  ];

  function joinRoot(root, href) {
    if (/^https?:\/\//.test(href) || href.startsWith("/")) {
      return href;
    }
    const cleanRoot = root || "/";
    return cleanRoot.endsWith("/") ? cleanRoot + href : cleanRoot + "/" + href;
  }

  function navHref(root, item) {
    return joinRoot(root, item.href).replace(/#.*$/, "");
  }

  function pageAnchor() {
    return (
      document.getElementById("site-page-anchor") ||
      document.querySelector("[data-site-page-anchor]") ||
      document.querySelector("main h1") ||
      document.querySelector(".container h1") ||
      document.querySelector("section h1") ||
      document.querySelector("h1")
    );
  }

  function pageAnchorTop() {
    const anchor = pageAnchor();
    if (!anchor) return 0;
    return anchor.getBoundingClientRect().top + window.scrollY;
  }

  function scrollToPageAnchor() {
    return false;
  }

  function schedulePageAnchorScroll() {
    // 兼容旧接口：已废弃跨页强行滚屏劫持，保留空签名以防外部调用报错。
  }

  function renderShell(target) {
    const root = target.dataset.siteRoot || "/";
    const active = target.dataset.siteActive || "";
    const theme = target.dataset.siteShellTheme || "";

    target.classList.add("site-shell-header");
    if (theme) {
      target.setAttribute("data-site-shell-theme", theme);
    }

    const list = navItems
      .map((item) => {
        const isActive = item.id === active;
        const current = isActive ? ' aria-current="page"' : "";
        const cls = isActive ? ' class="is-active"' : "";
        return `<li><a href="${navHref(root, item)}" data-site-nav-id="${item.id}"${cls}${current}>${item.label}</a></li>`;
      })
      .join("");

    const menuId = "site-shell-menu-" + Math.random().toString(36).slice(2, 7);

    target.innerHTML = `
      <nav class="site-shell-inner" aria-label="Primary">
        <div class="site-shell-brand-group site-header-music-container" data-music-player>
          <a class="site-shell-brand" href="${joinRoot(root, "index.html")}"${active === "home" ? ' aria-current="page"' : ""}>Vincent Chyu</a>
          <button class="site-shell-music-btn" type="button" aria-label="打开或收起音乐空间" aria-expanded="false" title="音乐空间">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 18V5l12-2v13"></path>
              <circle cx="6" cy="18" r="3"></circle>
              <circle cx="18" cy="16" r="3"></circle>
            </svg>
          </button>
        </div>
        <button class="site-shell-toggle" type="button" aria-label="切换主导航菜单" aria-expanded="false" aria-controls="${menuId}">
          <span class="site-shell-toggle-line" aria-hidden="true"></span>
          <span class="site-shell-toggle-line" aria-hidden="true"></span>
          <span class="site-shell-toggle-line" aria-hidden="true"></span>
        </button>
        <div class="site-shell-menu" id="${menuId}">
          <ul>${list}</ul>
        </div>
      </nav>
    `;

    const button = target.querySelector(".site-shell-toggle");
    const closeMenu = (restoreFocus = false) => {
      if (!target.classList.contains("is-open")) return;
      target.classList.remove("is-open");
      button.setAttribute("aria-expanded", "false");
      if (restoreFocus) button.focus();
    };

    target.querySelectorAll("[data-site-nav-id]").forEach((link) => {
      link.addEventListener("click", () => {
        closeMenu(false);
      });
    });

    button.addEventListener("click", () => {
      const isOpen = target.classList.toggle("is-open");
      button.setAttribute("aria-expanded", String(isOpen));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && target.classList.contains("is-open")) {
        closeMenu(true);
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > MOBILE_BREAKPOINT) {
        closeMenu(false);
      }
    });
  }

  /* --- System-level Music Player Component --- */
  let cplayerLoaded = false;

  function loadCplayer(callback) {
    if (window.cplayer) {
      if (callback) callback();
      return;
    }
    if (cplayerLoaded) {
      const checkInterval = setInterval(() => {
        if (window.cplayer) {
          clearInterval(checkInterval);
          if (callback) callback();
        }
      }, 50);
      return;
    }
    cplayerLoaded = true;

    const script = document.createElement("script");
    script.src = "/web/photography/dist/cplayer.min.js";
    script.onload = function () {
      if (callback) callback();
    };
    script.onerror = function () {
      console.error("Failed to load cplayer.min.js");
      document.querySelectorAll(".audio-loading").forEach((el) => {
        el.innerHTML = '<span style="color: var(--site-shell-muted);">音乐播放器加载失败</span>';
      });
    };
    document.body.appendChild(script);
  }

  function initMusicPlayerInContainer(container) {
    if (!container) return;
    const tooltip = container.querySelector(".music-player-tooltip");
    if (!tooltip) return;
    const playerTarget = tooltip.querySelector(".app2-music-player") || tooltip.querySelector("#app2");
    if (!playerTarget) return;

    loadCplayer(() => {
      if (playerTarget.dataset.initialized) return;
      playerTarget.dataset.initialized = "true";

      try {
        const player = new window.cplayer({
          element: playerTarget,
          playlist: [
            {
              src: "/web/photography/src/music/music-02.m4a",
              poster: "/web/photography/src/music/cover-02.jpg",
              name: "Welcome Home, Son",
              artist: "Radical Face",
              lyric: "",
              sublyric: "",
            },
            {
              src: "/web/photography/src/music/music-01.m4a",
              poster: "/web/photography/src/music/cover-01.jpg",
              name: "旅途愉快",
              artist: "寸铁",
              lyric: "",
              sublyric: "",
            },
          ],
        });
        player.mode = "listloop";
        const loading = tooltip.querySelector(".audio-loading");
        if (loading) loading.style.display = "none";
      } catch (err) {
        console.error("Error initializing cplayer:", err);
      }
    });
  }

  function attachMusicPlayerToContainer(container) {
    if (!container || container.dataset.musicPlayerAttached) return;
    container.dataset.musicPlayerAttached = "true";
    if (
      !container.classList.contains("site-header-music-container") &&
      !container.classList.contains("portfolio-header-container")
    ) {
      container.classList.add("site-header-music-container");
    }

    let tooltip = container.querySelector(".music-player-tooltip");
    if (!tooltip) {
      tooltip = document.createElement("div");
      tooltip.className = "music-player-tooltip";
      tooltip.innerHTML = `
        <div class="audio-loading">
          <span class="dot"></span>
          <span class="dot"></span>
          <span class="dot"></span>
          <span style="margin-left: 0.5rem;">音乐加载中...</span>
        </div>
        <div class="app2-music-player"></div>
      `;
      container.appendChild(tooltip);
    }

    // Hover Event (Desktop)
    container.addEventListener("mouseenter", () => {
      initMusicPlayerInContainer(container);
    });

    // Click Event on dedicated music button (Desktop & Mobile)
    const musicBtn = container.querySelector(".site-shell-music-btn");
    let isOpen = false;
    const setPlayerOpen = (open) => {
      isOpen = open;
      tooltip.classList.toggle("is-open", open);
      tooltip.classList.toggle("mobile-show", open);
      if (musicBtn) musicBtn.setAttribute("aria-expanded", String(open));
      if (open) initMusicPlayerInContainer(container);
    };

    if (musicBtn) {
      musicBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        setPlayerOpen(!isOpen);
      });
    } else {
      container.addEventListener("click", (e) => {
        if (window.innerWidth <= MOBILE_BREAKPOINT) {
          if (
            e.target.closest(".app2-music-player") ||
            e.target.closest("#app2") ||
            e.target.closest(".audio-loading")
          ) {
            return;
          }
          setPlayerOpen(!isOpen);
        }
      });
    }

    document.addEventListener("click", (e) => {
      if (isOpen && !container.contains(e.target)) {
        setPlayerOpen(false);
      }
    });
  }

  function autoAttachHeaderMusicPlayer() {
    const explicitContainers = document.querySelectorAll(
      ".site-shell-brand-group, [data-music-player]"
    );
    explicitContainers.forEach(attachMusicPlayerToContainer);
  }

  window.SiteShell = {
    pageAnchor,
    pageAnchorTop,
    schedulePageAnchorScroll,
    scrollToPageAnchor,
    attachHeaderMusicPlayer: attachMusicPlayerToContainer,
    autoAttachHeaderMusicPlayer,
  };

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-site-shell]").forEach(renderShell);
    autoAttachHeaderMusicPlayer();
  });

  document.addEventListener("site-shell:content-ready", () => {
    autoAttachHeaderMusicPlayer();
  });
})();
