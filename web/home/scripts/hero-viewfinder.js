(function () {
  const FALLBACK_FRAMES = [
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
      filename: "DSC_2026-09-24_2027_edit_ps.jpg",
      time: "2026-09-24",
      thumbnail: "pages/thumbnails/DSC_2026-09-24_2027_edit_ps.webp",
      original: "pages/originals/DSC_2026-09-24_2027_edit_ps.jpg",
      camera: "NIKON Z6_3",
      lens: "NIKKOR Z 24-120mm f/4 S",
      focal: "75mm",
      aperture: "f/6.3",
      shutter: "0.5s",
      iso: "ISO 100",
      altZh: "尼康 Z6_3 纪实光影作品（75mm, f/6.3, 0.5s, ISO 100）",
      altEn: "Nikon Z6_3 light and shadow frame (75mm, f/6.3, 0.5s, ISO 100)",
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
  let activeFrames = FALLBACK_FRAMES.slice();
  let currentIndex = 0;
  let activeRenderId = 0;

  function padIndex(num) {
    return String(num + 1).padStart(2, "0");
  }

  function shuffleArray(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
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

  function pickRandomFrames(rawPhotos, count) {
    const eligible = rawPhotos.filter(
      (p) =>
        p &&
        !p.is_hidden &&
        !p.hidden &&
        Number(p.width) > Number(p.height) &&
        (p.thumbnail || p.original || p.path)
    );
    if (eligible.length === 0) return [];

    const rated = shuffleArray(
      eligible.filter((p) => Number(p.rating ?? p.exif?.Rating ?? 0) >= 3)
    );
    const chosen = rated.slice(0, count);
    if (chosen.length < count) {
      const chosenKeys = new Set(chosen.map((p) => p.filename || p.original || p.path));
      const rest = shuffleArray(
        eligible.filter((p) => !chosenKeys.has(p.filename || p.original || p.path))
      );
      chosen.push(...rest.slice(0, count - chosen.length));
    }
    return chosen.map(normalizePhoto);
  }

  async function loadRandomFeaturedFrames() {
    try {
      const manifest = await fetchJsonWithFallback(getManifestUrls());
      const years = Array.isArray(manifest?.years)
        ? manifest.years.filter((y) => Number(y.count) > 0 && (y.year || y.path))
        : [];
      if (years.length === 0) return shuffleArray(FALLBACK_FRAMES);

      const sampledYears = shuffleArray(years).slice(0, 2);
      const chunks = await Promise.all(
        sampledYears.map((y) => fetchJsonWithFallback(getYearChunkUrls(y)))
      );

      const pool = [];
      for (const chunk of chunks) {
        if (!chunk) continue;
        const list = Array.isArray(chunk) ? chunk : chunk.photos || [];
        pool.push(...list);
      }

      const picked = pickRandomFrames(pool, FRAME_COUNT);
      return picked.length > 0 ? picked : shuffleArray(FALLBACK_FRAMES);
    } catch (_) {
      return shuffleArray(FALLBACK_FRAMES);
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
    const highRes = Array.from(new Set([urls.full, urls.fallbackFull].filter(Boolean)));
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

  function renderFrame(index) {
    activeRenderId += 1;
    const renderId = activeRenderId;

    currentIndex = (index + activeFrames.length) % activeFrames.length;
    const frame = activeFrames[currentIndex];

    const imgEl = document.getElementById("hero_viewfinder_img");
    const exifEl = document.getElementById("hero_exif_readout");
    const indexEl = document.getElementById("hero_frame_index");

    if (exifEl) {
      exifEl.textContent = formatExif(frame);
    }
    if (indexEl) {
      indexEl.textContent = `${padIndex(currentIndex)} / ${padIndex(activeFrames.length - 1)}`;
    }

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
      prevBtn.addEventListener("click", () => renderFrame(currentIndex - 1));
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => renderFrame(currentIndex + 1));
    }

    document.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = document.activeElement ? document.activeElement.tagName : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft") {
        renderFrame(currentIndex - 1);
      } else if (event.key === "ArrowRight") {
        renderFrame(currentIndex + 1);
      }
    });

    const startDynamic = async () => {
      activeFrames = await loadRandomFeaturedFrames();
      renderFrame(0);
    };

    if (window.PhotoSource && typeof window.PhotoSource.ensureSourceConfig === "function") {
      window.PhotoSource.ensureSourceConfig()
        .then(startDynamic)
        .catch(() => {
          activeFrames = shuffleArray(FALLBACK_FRAMES);
          renderFrame(0);
        });
    } else {
      activeFrames = shuffleArray(FALLBACK_FRAMES);
      renderFrame(0);
    }
  });
})();
