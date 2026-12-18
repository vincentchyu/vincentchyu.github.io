(function () {
  const DEFAULT_LANDSCAPE_FRAME = {
    filename: "DSC_2026-05-17_6306_edit_ps.jpg",
    time: "2026-05-17",
    thumbnail: "pages/thumbnails/DSC_2026-05-17_6306_edit_ps.webp",
    original: "pages/originals/DSC_2026-05-17_6306_edit_ps.jpg",
    camera: "NIKON Z6_3",
    lens: "NIKKOR Z 24-120mm f/4 S",
    focal: "35mm",
    aperture: "f/7.1",
    shutter: "1/500s",
    iso: "ISO 100",
    altZh: "尼康 Z6_3 高原风光作品（35mm, f/7.1, 1/500s, ISO 100）",
    altEn: "Nikon Z6_3 alpine landscape (35mm, f/7.1, 1/500s, ISO 100)",
  };

  const DEFAULT_PORTRAIT_FRAME = {
    filename: "DSC_2026-09-12_0991_edit_ps.jpg",
    time: "2026-09-12",
    thumbnail: "pages/thumbnails/DSC_2026-09-12_0991_edit_ps.webp",
    original: "pages/originals/DSC_2026-09-12_0991_edit_ps.jpg",
    camera: "NIKON Z6_3",
    lens: "NIKKOR Z 24-120mm f/4 S",
    focal: "90mm",
    aperture: "f/4",
    shutter: "1/800s",
    iso: "ISO 100",
    altZh: "尼康 Z6_3 竖构图远摄作品（90mm, f/4, 1/800s, ISO 100）",
    altEn: "Nikon Z6_3 portrait telephoto frame (90mm, f/4, 1/800s, ISO 100)",
  };

  const FALLBACK_LANDSCAPE_EXTRA = [
    {
      filename: "DSC_2026-09-29_2423_edit_ps.jpg",
      time: "2026-09-29",
      thumbnail: "pages/thumbnails/DSC_2026-09-29_2423_edit_ps.webp",
      original: "pages/originals/DSC_2026-09-29_2423_edit_ps.jpg",
      camera: "NIKON Z6_3",
      lens: "NIKKOR Z 24-120mm f/4 S",
      focal: "34mm",
      aperture: "f/18",
      shutter: "3s",
      iso: "ISO 100",
      altZh: "尼康 Z6_3 慢门风光照（34mm, f/18, 3s, ISO 100）",
      altEn: "Nikon Z6_3 long-exposure landscape (34mm, f/18, 3s, ISO 100)",
    },
    {
      filename: "DSC_2026-10-08_2693_edit_ps.jpg",
      time: "2026-10-08",
      thumbnail: "pages/thumbnails/DSC_2026-10-08_2693_edit_ps.webp",
      original: "pages/originals/DSC_2026-10-08_2693_edit_ps.jpg",
      camera: "NIKON Z6_3",
      lens: "NIKKOR Z 24-120mm f/4 S",
      focal: "120mm",
      aperture: "f/4.5",
      shutter: "1/125s",
      iso: "ISO 2000",
      altZh: "尼康 Z6_3 长焦暗夜作品（120mm, f/4.5, 1/125s, ISO 2000）",
      altEn: "Nikon Z6_3 telephoto night frame (120mm, f/4.5, 1/125s, ISO 2000)",
    },
  ];

  const FRAME_COUNT = 3;
  const AUTO_ADVANCE_INTERVAL_MS = 12000;

  let activeFrames = [];
  let currentIndex = 0;
  let activeRenderId = 0;
  let autoAdvanceTimer = null;
  let userInteracted = false;

  function isPortraitViewport() {
    return window.innerHeight > window.innerWidth;
  }

  function getDefaultFrame(isPortrait) {
    return isPortrait ? DEFAULT_PORTRAIT_FRAME : DEFAULT_LANDSCAPE_FRAME;
  }

  function shouldUpgradeHighRes() {
    if (isPortraitViewport()) return false;
    if (window.matchMedia && window.matchMedia("(max-width: 768px), (pointer: coarse)").matches) {
      return false;
    }
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn) {
      if (conn.saveData) return false;
      if (conn.effectiveType === "slow-2g" || conn.effectiveType === "2g") return false;
    }
    return true;
  }

  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function padIndex(num) {
    return String(num + 1).padStart(2, "0");
  }

  function pickWeightedUnique(items, count, weightFn) {
    const pool = items.slice();
    const picked = [];
    while (pool.length > 0 && picked.length < count) {
      let totalWeight = 0;
      const weights = pool.map((item) => {
        const w = Math.max(0.01, Number(weightFn(item)) || 1);
        totalWeight += w;
        return w;
      });
      let threshold = Math.random() * totalWeight;
      let chosenIdx = pool.length - 1;
      for (let i = 0; i < pool.length; i++) {
        threshold -= weights[i];
        if (threshold <= 0) {
          chosenIdx = i;
          break;
        }
      }
      picked.push(pool[chosenIdx]);
      pool.splice(chosenIdx, 1);
    }
    return picked;
  }

  function formatFocal(raw) {
    if (!raw) return "";
    const str = String(raw).trim();
    const num = parseFloat(str);
    if (!Number.isNaN(num)) {
      return `${Number.isInteger(num) ? num : num.toFixed(1).replace(/\.0$/, "")}mm`;
    }
    return str.replace(/\s+/g, "");
  }

  function formatAperture(raw) {
    if (raw === undefined || raw === null || raw === "") return "";
    const str = String(raw).trim();
    if (/^f\//i.test(str)) return str.replace(/^F/, "f");
    return `f/${str}`;
  }

  function formatShutter(raw) {
    if (raw === undefined || raw === null || raw === "") return "";
    const str = String(raw).trim();
    if (str.endsWith("s")) return str;
    return `${str}s`;
  }

  function formatIso(raw) {
    if (raw === undefined || raw === null || raw === "") return "";
    const str = String(raw).trim();
    if (/^iso/i.test(str)) return str.toUpperCase();
    return `ISO ${str}`;
  }

  function normalizePhoto(p) {
    const exif = p.exif || {};
    const camera = String(p.camera || exif.Model || "NIKON")
      .replace(/^NIKON CORPORATION\s*/i, "NIKON ")
      .trim();
    const focal = formatFocal(p.focal_length || exif.FocalLength || exif.FocalLengthIn35mmFormat);
    const aperture = formatAperture(p.aperture ?? exif.FNumber ?? exif.Aperture);
    const shutter = formatShutter(p.shutter_speed || exif.ExposureTime || exif.ShutterSpeed);
    const iso = formatIso(p.iso || exif.ISO);
    const specText = [focal, aperture, shutter, iso].filter(Boolean).join(", ");
    const baseTitle = (p.title || p.alt || "").trim();

    return {
      filename: p.filename || "",
      time: p.time || p.date || (p.year ? `${p.year}-01-01` : ""),
      thumbnail: p.thumbnail || "",
      original: p.original || p.path || "",
      camera,
      focal,
      aperture,
      shutter,
      iso,
      altZh: baseTitle || `${camera} 摄影作品${specText ? `（${specText}）` : ""}`,
      altEn: baseTitle || `${camera} photograph${specText ? ` (${specText})` : ""}`,
    };
  }

  function formatExif(frame) {
    return [frame.camera, frame.focal, frame.aperture, frame.shutter, frame.iso]
      .filter(Boolean)
      .join(" · ");
  }

  async function fetchJsonWithFallback(urls, timeoutMs = 3500) {
    for (const url of urls) {
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
        if (timer) clearTimeout(timer);
        if (!res.ok) continue;
        return await res.json();
      } catch (_) {
        if (timer) clearTimeout(timer);
      }
    }
    return null;
  }

  function getManifestUrls() {
    if (!window.PhotoSource) return [];
    if (window.PhotoSource.getDataMode() === "local") {
      return ["/web/photography/data/photos-manifest.json"];
    }
    const active = window.PhotoSource.getActiveSourceName();
    const backup = window.PhotoSource.getBackupSourceName(active);
    return [
      window.PhotoSource.joinPublicUrl(window.PhotoSource.getPublicBase(active), "pages/photos-manifest.json"),
      window.PhotoSource.joinPublicUrl(window.PhotoSource.getPublicBase(backup), "pages/photos-manifest.json"),
    ].filter(Boolean);
  }

  function getYearChunkUrls(yearEntry) {
    if (!window.PhotoSource || !yearEntry) return [];
    if (window.PhotoSource.getDataMode() === "local") {
      return [`/web/photography/data/photos/${yearEntry.year}.json`];
    }
    const path = yearEntry.path || `pages/photos/${yearEntry.year}.json`;
    const active = window.PhotoSource.getActiveSourceName();
    const backup = window.PhotoSource.getBackupSourceName(active);
    return [
      window.PhotoSource.joinPublicUrl(window.PhotoSource.getPublicBase(active), path),
      window.PhotoSource.joinPublicUrl(window.PhotoSource.getPublicBase(backup), path),
    ].filter(Boolean);
  }

  function getPhotoWeight(p) {
    const rating = Number(p.rating ?? p.exif?.Rating ?? 0);
    if (rating >= 4) return 5;
    if (rating === 3) return 3.5;
    if (rating === 2) return 2;
    return 1;
  }

  function pickAdditionalFrames(rawPhotos, count, isPortrait, excludeFilename) {
    const visible = rawPhotos.filter(
      (p) =>
        p &&
        !p.is_hidden &&
        !p.hidden &&
        p.filename !== excludeFilename &&
        (p.thumbnail || p.original || p.path)
    );
    if (visible.length === 0) return [];

    const orientationMatched = visible.filter((p) => {
      const w = Number(p.width);
      const h = Number(p.height);
      if (!w || !h) return false;
      return isPortrait ? h > w : w > h;
    });

    const pool = orientationMatched.length >= count ? orientationMatched : visible;
    return pickWeightedUnique(pool, count, getPhotoWeight).map(normalizePhoto);
  }

  async function loadAdditionalFrames(isPortrait, excludeFilename, count) {
    try {
      const manifest = await fetchJsonWithFallback(getManifestUrls());
      const years = Array.isArray(manifest?.years)
        ? manifest.years.filter((y) => Number(y.count) > 0 && (y.year || y.path))
        : [];
      if (years.length === 0) return isPortrait ? [] : FALLBACK_LANDSCAPE_EXTRA.slice(0, count);

      const sampledYears = pickWeightedUnique(years, Math.min(2, years.length), (y) => y.count);
      const chunks = await Promise.all(
        sampledYears.map((y) => fetchJsonWithFallback(getYearChunkUrls(y)))
      );

      const pool = [];
      for (const chunk of chunks) {
        if (!chunk) continue;
        const list = Array.isArray(chunk) ? chunk : chunk.photos || [];
        pool.push(...list);
      }

      const picked = pickAdditionalFrames(pool, count, isPortrait, excludeFilename);
      if (picked.length > 0) return picked;
      return isPortrait ? [] : FALLBACK_LANDSCAPE_EXTRA.slice(0, count);
    } catch (_) {
      return isPortrait ? [] : FALLBACK_LANDSCAPE_EXTRA.slice(0, count);
    }
  }

  function resolveCandidateGroups(frame) {
    if (!window.PhotoSource || typeof window.PhotoSource.resolvePhotoUrls !== "function") {
      return { preview: [], highRes: [] };
    }
    const urls = window.PhotoSource.resolvePhotoUrls(frame);
    const preview = Array.from(
      new Set([urls.thumb, urls.fallbackThumb, urls.full, urls.fallbackFull].filter(Boolean))
    );
    const highRes = shouldUpgradeHighRes()
      ? Array.from(new Set([urls.full, urls.fallbackFull].filter(Boolean)))
      : [];
    return { preview, highRes };
  }

  function preloadHighRes(imgEl, hqCandidates, renderId) {
    if (!hqCandidates || hqCandidates.length === 0) return;

    let hqAttempt = 0;
    const loader = new Image();
    loader.decoding = "async";

    loader.onload = function () {
      if (renderId !== activeRenderId) return;
      imgEl.onload = function () {
        imgEl.classList.add("is-loaded");
      };
      imgEl.src = loader.src;
    };

    loader.onerror = function () {
      if (renderId !== activeRenderId) return;
      hqAttempt += 1;
      if (hqAttempt < hqCandidates.length) {
        loader.src = hqCandidates[hqAttempt];
      }
    };

    loader.src = hqCandidates[0];
  }

  function updateFrameCounter() {
    const indexEl = document.getElementById("hero_frame_index");
    if (indexEl && activeFrames.length > 0) {
      indexEl.textContent = `${padIndex(currentIndex)} / ${padIndex(activeFrames.length - 1)}`;
    }
  }

  function renderFrame(index) {
    if (activeFrames.length === 0) return;

    activeRenderId += 1;
    const renderId = activeRenderId;

    currentIndex = (index + activeFrames.length) % activeFrames.length;
    const frame = activeFrames[currentIndex];

    const imgEl = document.getElementById("hero_viewfinder_img");
    const exifEl = document.getElementById("hero_exif_readout");

    if (exifEl) {
      exifEl.textContent = formatExif(frame);
    }
    updateFrameCounter();

    if (!imgEl) return;

    const lang = localStorage.getItem("site_lang") === "en" ? "en" : "zh";
    imgEl.alt = lang === "en" ? frame.altEn : frame.altZh;

    const { preview, highRes } = resolveCandidateGroups(frame);
    if (preview.length === 0) return;

    let attempt = 0;
    let highResStarted = false;
    imgEl.classList.remove("is-loaded");

    const maybeUpgradeToHighRes = (loadedSrc) => {
      if (highResStarted || renderId !== activeRenderId) return;
      if (highRes.length > 0 && !highRes.includes(loadedSrc)) {
        highResStarted = true;
        preloadHighRes(imgEl, highRes, renderId);
      }
    };

    imgEl.onload = function () {
      if (renderId !== activeRenderId) return;
      imgEl.classList.add("is-loaded");
      maybeUpgradeToHighRes(imgEl.currentSrc || imgEl.src);
    };

    imgEl.onerror = function () {
      if (renderId !== activeRenderId) return;
      attempt += 1;
      if (attempt < preview.length) {
        imgEl.src = preview[attempt];
      }
    };

    imgEl.src = preview[0];
    if (imgEl.complete && imgEl.naturalWidth > 0) {
      imgEl.classList.add("is-loaded");
      maybeUpgradeToHighRes(imgEl.currentSrc || imgEl.src);
    }
  }

  function stopAutoAdvance() {
    if (autoAdvanceTimer !== null) {
      clearInterval(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
  }

  function startAutoAdvance() {
    stopAutoAdvance();
    if (userInteracted || prefersReducedMotion() || activeFrames.length <= 1) {
      return;
    }
    autoAdvanceTimer = setInterval(() => {
      if (document.hidden || userInteracted || activeFrames.length <= 1) return;
      renderFrame(currentIndex + 1);
    }, AUTO_ADVANCE_INTERVAL_MS);
  }

  function handleManualStep(delta) {
    userInteracted = true;
    stopAutoAdvance();
    renderFrame(currentIndex + delta);
  }

  function initLanguageSwitcher() {
    function getPreferredLanguage() {
      const saved = localStorage.getItem("site_lang");
      if (saved === "zh" || saved === "en") return saved;
      return navigator.language && navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
    }

    function setLanguage(lang) {
      document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
      document.querySelectorAll("[data-zh]").forEach((el) => {
        const text = el.getAttribute("data-" + lang);
        if (text) {
          el.textContent = text;
        }
      });

      const btn = document.getElementById("lang_toggle");
      if (btn) {
        const zhOption = btn.querySelector(".lang-zh");
        const enOption = btn.querySelector(".lang-en");
        if (zhOption && enOption) {
          zhOption.classList.toggle("active", lang === "zh");
          enOption.classList.toggle("active", lang === "en");
        }
      }

      const imgEl = document.getElementById("hero_viewfinder_img");
      if (imgEl && activeFrames[currentIndex]) {
        const frame = activeFrames[currentIndex];
        imgEl.alt = lang === "en" ? frame.altEn : frame.altZh;
      }

      localStorage.setItem("site_lang", lang);
    }

    let currentLang = getPreferredLanguage();
    setLanguage(currentLang);

    const toggleBtn = document.getElementById("lang_toggle");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        currentLang = currentLang === "zh" ? "en" : "zh";
        setLanguage(currentLang);
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initLanguageSwitcher();

    const prevBtn = document.getElementById("vf_prev_btn");
    const nextBtn = document.getElementById("vf_next_btn");

    if (prevBtn) {
      prevBtn.addEventListener("click", () => handleManualStep(-1));
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => handleManualStep(1));
    }

    document.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = document.activeElement ? document.activeElement.tagName : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft") {
        handleManualStep(-1);
      } else if (event.key === "ArrowRight") {
        handleManualStep(1);
      }
    });

    // 首屏秒开：立即按当前视口横竖屏渲染默认精选底图，不阻塞于远端配置或年份清单请求
    const portrait = isPortraitViewport();
    const defaultFrame = getDefaultFrame(portrait);
    activeFrames = [defaultFrame];
    renderFrame(0);

    const hydrateDynamicQueue = async () => {
      const extras = await loadAdditionalFrames(portrait, defaultFrame.filename, FRAME_COUNT - 1);
      if (extras.length > 0) {
        activeFrames = [defaultFrame, ...extras];
        updateFrameCounter();
        startAutoAdvance();
      }
    };

    if (window.PhotoSource && typeof window.PhotoSource.ensureSourceConfig === "function") {
      window.PhotoSource.ensureSourceConfig()
        .then(hydrateDynamicQueue)
        .catch(hydrateDynamicQueue);
    } else {
      hydrateDynamicQueue();
    }
  });
})();
