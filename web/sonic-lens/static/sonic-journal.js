(function () {
  "use strict";

  const API_BASE_URL = "https://lastfm-scrobbler-api-vincent.chyu.org";
  const VALID_PERIODS = [7, 30, 90, 365];

  const state = {
    periodDays: 30,
    trackMode: "period", // "period" | "total"
    artistMode: "plays", // "plays" | "tracks"
    albumsExpanded: false,
    demoMode: new URLSearchParams(window.location.search).get("demo") === "1",
    activePulseDate: null,
    periodController: null,
    staticLoaded: false,
    cache: {
      stats: null,
      sources: null,
      genres: null,
      recentPlays: null,
      artistsPlays: null,
      artistsTracks: null,
      clock90Trend: null,
      albums: [],
      trend: null,
      tracks: [],
    },
  };

  const el = {
    banner: document.getElementById("sjBanner"),
    bannerText: document.getElementById("sjBannerText"),
    bannerDemoBtn: document.getElementById("sjBannerDemoBtn"),
    bannerRetryBtn: document.getElementById("sjBannerRetryBtn"),
    journalEyebrow: document.getElementById("sjJournalEyebrow"),
    narrative: document.getElementById("sjNarrative"),
    periodMeta: document.getElementById("sjPeriodMeta"),
    periodButtons: Array.from(document.querySelectorAll("[data-period]")),
    albumKicker: document.getElementById("sjAlbumKicker"),
    albumHero: document.getElementById("sjAlbumHero"),
    albumList: document.getElementById("sjAlbumList"),
    albumToggleBtn: document.getElementById("sjAlbumToggleBtn"),
    pulseRangeHint: document.getElementById("sjPulseRangeHint"),
    pulseBars: document.getElementById("sjPulseBars"),
    pulseAxisStart: document.getElementById("sjPulseAxisStart"),
    pulseAxisEnd: document.getElementById("sjPulseAxisEnd"),
    pulseDetailDate: document.getElementById("sjPulseDetailDate"),
    pulseDetailCount: document.getElementById("sjPulseDetailCount"),
    pulseMiniHours: document.getElementById("sjPulseMiniHours"),
    genreList: document.getElementById("sjGenreList"),
    sourceBar: document.getElementById("sjSourceBar"),
    sourceLegend: document.getElementById("sjSourceLegend"),
    trackModeButtons: Array.from(document.querySelectorAll("[data-track-mode]")),
    trackKicker: document.getElementById("sjTrackKicker"),
    trackList: document.getElementById("sjTrackList"),
    recentKicker: document.getElementById("sjRecentKicker"),
    recentList: document.getElementById("sjRecentList"),
    statPlays: document.getElementById("sjStatPlays"),
    statTracks: document.getElementById("sjStatTracks"),
    statAlbums: document.getElementById("sjStatAlbums"),
    statArtists: document.getElementById("sjStatArtists"),
    clockPeakHint: document.getElementById("sjClockPeakHint"),
    clockBars: document.getElementById("sjClockBars"),
    artistModeButtons: Array.from(document.querySelectorAll("[data-artist-mode]")),
    artistList: document.getElementById("sjArtistList"),
    syncTimeFoot: document.getElementById("sjSyncTimeFoot"),
    dialog: document.getElementById("sjTrackDialog"),
    dialogCloseBtn: document.getElementById("sjDialogCloseBtn"),
    dialogKicker: document.getElementById("sjDialogKicker"),
    dialogTitle: document.getElementById("sjDialogTitle"),
    dialogBody: document.getElementById("sjDialogBody"),
  };

  function clearNode(node) {
    if (!node) return;
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function createEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString("zh-CN");
  }

  function formatDuration(seconds) {
    const total = Number(seconds || 0);
    if (!Number.isFinite(total) || total <= 0) return "--:--";
    const mins = Math.floor(total / 60);
    const secs = Math.floor(total % 60);
    return `${mins}:${String(secs).padStart(2, "0")}`;
  }

  function formatRelativeTime(isoOrSql) {
    if (!isoOrSql) return "";
    const normalized = String(isoOrSql).includes("T")
      ? String(isoOrSql)
      : String(isoOrSql).replace(" ", "T");
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return String(isoOrSql);
    const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (diffSec < 60) return "刚刚";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
    if (diffSec < 86400 * 14) return `${Math.floor(diffSec / 86400)} 天前`;
    const m = date.getMonth() + 1;
    const d = date.getDate();
    return `${m}/${d}`;
  }

  function periodToTrackParam(days) {
    if (days <= 7) return "week";
    if (days <= 90) return "month";
    return "year";
  }

  function periodLabel(days) {
    if (days === 7) return "近 7 天";
    if (days === 30) return "近 30 天";
    if (days === 90) return "近 90 天";
    return "近 365 天";
  }

  function showBanner(message, showDemoAction) {
    if (!el.banner) return;
    el.bannerText.textContent = message;
    el.bannerDemoBtn.hidden = !showDemoAction;
    el.banner.hidden = false;
  }

  function hideBanner() {
    if (el.banner) el.banner.hidden = true;
  }

  async function apiGet(path, signal) {
    if (state.demoMode) {
      return getDemoData(path);
    }
    const resp = await fetch(`${API_BASE_URL}${path}`, { signal });
    if (!resp.ok) {
      const err = new Error(`HTTP ${resp.status}`);
      err.status = resp.status;
      throw err;
    }
    return resp.json();
  }

  // 生成本地预览或 Referer 拦截时的确定性展示数据
  function getDemoData(path) {
    const today = new Date();
    const buildTrend = (range) => {
      const daily = {};
      const hourly = {};
      for (let i = 0; i < range; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const total = Math.max(2, ((i * 7 + 13) % 27));
        daily[key] = total;
        const hMap = {};
        for (let h = 0; h < 24; h++) {
          const hk = String(h).padStart(2, "0");
          hMap[hk] = h >= 20 || h <= 1 ? (h % 3) + 1 : h >= 9 && h <= 18 ? (i + h) % 2 : 0;
        }
        hourly[key] = { date: key, total, hourly: hMap };
      }
      return { daily, hourly };
    };

    if (path.startsWith("/api/dashboard/stats")) {
      return { totalPlays: 11081, totalTracks: 4922, totalAlbums: 176, totalArtists: 318 };
    }
    if (path.startsWith("/api/dashboard/play-counts-by-source")) {
      return { "Apple Music": 10000, Audirvana: 958, Roon: 114 };
    }
    if (path.startsWith("/api/dashboard/top-genres")) {
      return [
        { track_genre_name: "Progressive Rock", track_genre_count: 1420, genre_name_zh: "前卫摇滚" },
        { track_genre_name: "Alternative Rock", track_genre_count: 980, genre_name_zh: "另类摇滚" },
        { track_genre_name: "Jazz", track_genre_count: 640, genre_name_zh: "爵士" },
        { track_genre_name: "Post-Rock", track_genre_count: 510, genre_name_zh: "后摇" },
        { track_genre_name: "Chinese Rock", track_genre_count: 430, genre_name_zh: "华语摇滚" },
      ];
    }
    if (path.startsWith("/api/dashboard/top-albums")) {
      return [
        { album: "Wish You Were Here", artist: "Pink Floyd", play_count: 42 },
        { album: "The Wall", artist: "Pink Floyd", play_count: 35 },
        { album: "Diwan of Beauty and Odd", artist: "Dhafer Youssef", play_count: 27 },
        { album: "Harvest", artist: "BALTHVS", play_count: 21 },
        { album: "Amused to Death", artist: "Roger Waters", play_count: 18 },
        { album: "90125", artist: "Yes", play_count: 14 },
        { album: "孤独的人是可耻的", artist: "张楚", play_count: 11 },
      ];
    }
    if (path.startsWith("/api/dashboard/trend")) {
      const u = new URL(`https://example.com${path}`);
      const range = parseInt(u.searchParams.get("range") || "30", 10);
      return buildTrend(range);
    }
    if (path.startsWith("/api/track-play-counts/period") || path.startsWith("/api/track-play-counts")) {
      return [
        { artist: "Pink Floyd", album: "Wish You Were Here", track: "Shine On You Crazy Diamond, Pts. 1-5", play_count: 14 },
        { artist: "Pink Floyd", album: "The Wall", track: "Another Brick in the Wall, Part 2", play_count: 11 },
        { artist: "Dhafer Youssef", album: "Diwan of Beauty and Odd", track: "Al-Akhtal Rhapsody, Part I", play_count: 9 },
        { artist: "BALTHVS", album: "Harvest", track: "Sun Colored Eyes, Pt. 1", play_count: 8 },
        { artist: "张楚", album: "孤独的人是可耻的", track: "蚂蚁蚂蚁", play_count: 7 },
      ];
    }
    if (path.startsWith("/api/recent-plays")) {
      const nowIso = new Date().toISOString();
      return [
        { artist: "Pink Floyd", album: "Wish You Were Here", track: "Shine On You Crazy Diamond, Pts. 1-5", play_time: nowIso, source: "Apple Music" },
        { artist: "BALTHVS", album: "Harvest", track: "Sun Colored Eyes, Pt. 1", play_time: nowIso, source: "Apple Music" },
        { artist: "Dhafer Youssef", album: "Diwan of Beauty and Odd", track: "Al-Akhtal Rhapsody, Part I", play_time: nowIso, source: "Apple Music" },
        { artist: "张楚", album: "孤独的人是可耻的", track: "蚂蚁蚂蚁", play_time: nowIso, source: "Apple Music" },
      ];
    }
    if (path.startsWith("/api/dashboard/top-artists/tracks")) {
      return [
        { artist: "Pink Floyd", track_count: 148 },
        { artist: "Roger Waters", track_count: 64 },
        { artist: "King Crimson", track_count: 52 },
        { artist: "Yes", track_count: 46 },
        { artist: "万能青年旅店", track_count: 34 },
        { artist: "BALTHVS", track_count: 28 },
      ];
    }
    if (path.startsWith("/api/dashboard/top-artists/plays")) {
      return [
        { artist: "Pink Floyd", play_count: 684 },
        { artist: "万能青年旅店", play_count: 312 },
        { artist: "Roger Waters", play_count: 245 },
        { artist: "King Crimson", play_count: 198 },
        { artist: "BALTHVS", play_count: 164 },
        { artist: "张楚", play_count: 140 },
      ];
    }
    if (path.startsWith("/api/track?")) {
      const u = new URL(`https://example.com${path}`);
      return {
        artist: u.searchParams.get("artist") || "Pink Floyd",
        album: "Wish You Were Here",
        track: u.searchParams.get("trackName") || "Shine On You Crazy Diamond, Pts. 1-5",
        genre: "Progressive Rock",
        duration: 811,
        track_number: 1,
        disc_number: 1,
        play_count: 14,
        source: "Apple Music",
        is_apple_music_fav: 1,
        is_last_fm_fav: 1,
      };
    }
    return {};
  }

  // 渲染 Masthead 叙事大标题
  function renderMasthead() {
    const label = periodLabel(state.periodDays);
    el.journalEyebrow.textContent = `SONIC JOURNAL · ${label}声音切片`;
    el.periodMeta.textContent = state.demoMode ? "预览样例数据" : `D1 实时快照 · ${state.periodDays}D`;

    const trendDaily = state.cache.trend?.daily || {};
    const totalWindowPlays = Object.values(trendDaily).reduce((acc, v) => acc + Number(v || 0), 0);
    const topAlbum = state.cache.albums[0];
    const topGenre = state.cache.genres?.[0];
    const genreLabel = topGenre
      ? (topGenre.genre_name_zh || topGenre.track_genre_name)
      : "";

    clearNode(el.narrative);
    if (totalWindowPlays > 0 && topAlbum) {
      el.narrative.appendChild(document.createTextNode(`${label}累计聆听 `));
      el.narrative.appendChild(createEl("strong", null, formatNumber(totalWindowPlays)));
      el.narrative.appendChild(document.createTextNode(" 次，最常回听《"));
      el.narrative.appendChild(createEl("strong", null, topAlbum.album));
      el.narrative.appendChild(document.createTextNode("》"));
      if (genreLabel) {
        el.narrative.appendChild(document.createTextNode("，听感偏向 "));
        el.narrative.appendChild(createEl("em", null, genreLabel));
      }
      el.narrative.appendChild(document.createTextNode("。"));
    } else if (topAlbum) {
      el.narrative.appendChild(document.createTextNode(`${label}最常停留在《`));
      el.narrative.appendChild(createEl("strong", null, topAlbum.album));
      el.narrative.appendChild(document.createTextNode(`》— ${topAlbum.artist}。`));
    } else {
      el.narrative.textContent = `${label}声音切片已同步，等待更多聆听轨迹汇聚。`;
    }
  }

  // 渲染左栏：常听专辑舞台
  function renderAlbums() {
    const albums = state.cache.albums || [];
    const totalAlbums = state.cache.stats?.totalAlbums;
    el.albumKicker.textContent = totalAlbums
      ? `${periodLabel(state.periodDays)} TOP ${albums.length} · 曲库共 ${formatNumber(totalAlbums)} 张`
      : `${periodLabel(state.periodDays)} TOP ${albums.length}`;

    clearNode(el.albumHero);
    clearNode(el.albumList);

    if (albums.length === 0) {
      el.albumHero.appendChild(createEl("p", "sj-empty", "当前周期暂无专辑播放记录。"));
      el.albumToggleBtn.hidden = true;
      return;
    }

    const hero = albums[0];
    const maxPlays = Math.max(1, Number(hero.play_count || 1));

    const badge = createEl("div", "sj-vinyl-badge");
    badge.setAttribute("aria-hidden", "true");
    badge.appendChild(createEl("span", "sj-vinyl-rank", "01"));

    const heroInfo = createEl("div", "sj-album-hero-info");
    heroInfo.appendChild(createEl("h3", "sj-album-hero-title", hero.album));
    heroInfo.appendChild(createEl("p", "sj-album-hero-artist", hero.artist || "未知艺术家"));
    const statLine = createEl("div", "sj-album-hero-stat");
    statLine.appendChild(createEl("span", null, `${formatNumber(hero.play_count)} 次播放`));
    heroInfo.appendChild(statLine);

    el.albumHero.appendChild(badge);
    el.albumHero.appendChild(heroInfo);

    const visibleRest = state.albumsExpanded ? albums.slice(1, 10) : albums.slice(1, 6);
    visibleRest.forEach((item, idx) => {
      const rank = idx + 2;
      const li = createEl("li", "sj-album-row");
      li.appendChild(createEl("span", "sj-rank-num", String(rank).padStart(2, "0")));

      const main = createEl("div", "sj-album-row-main");
      main.appendChild(createEl("div", "sj-album-row-name", item.album));
      main.appendChild(createEl("div", "sj-album-row-sub", item.artist || "未知艺术家"));
      li.appendChild(main);

      const metric = createEl("div", "sj-album-row-metric");
      metric.appendChild(createEl("span", "sj-metric-val", `${formatNumber(item.play_count)} 次`));
      const bar = createEl("div", "sj-mini-bar");
      const fill = createEl("span");
      fill.style.width = `${Math.max(8, Math.round((Number(item.play_count || 0) / maxPlays) * 100))}%`;
      bar.appendChild(fill);
      metric.appendChild(bar);
      li.appendChild(metric);

      el.albumList.appendChild(li);
    });

    if (albums.length > 6) {
      el.albumToggleBtn.hidden = false;
      el.albumToggleBtn.textContent = state.albumsExpanded
        ? "收起至前 6 张"
        : `展开全部（${Math.min(10, albums.length)} 张）`;
    } else {
      el.albumToggleBtn.hidden = true;
    }
  }

  // 构建日期序列：严格遵守最新日期在左侧，向右回溯历史
  function buildPulseSeries(trend, days) {
    const dailyMap = trend?.daily || {};
    const hourlyMap = trend?.hourly || {};
    const today = new Date();
    const list = [];
    for (let offset = 0; offset < days; offset++) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const dateStr = d.toISOString().slice(0, 10);
      const count = Number(dailyMap[dateStr] ?? hourlyMap[dateStr]?.total ?? 0);
      const hours = hourlyMap[dateStr]?.hourly || {};
      list.push({ date: dateStr, count, hours });
    }
    return list;
  }

  function renderPulseDetail(dayItem) {
    if (!dayItem) {
      el.pulseDetailDate.textContent = "暂无日期";
      el.pulseDetailCount.textContent = "0 次";
      clearNode(el.pulseMiniHours);
      return;
    }
    el.pulseDetailDate.textContent = dayItem.date;
    el.pulseDetailCount.textContent = `${formatNumber(dayItem.count)} 次播放`;

    clearNode(el.pulseMiniHours);
    const hourVals = [];
    let maxH = 1;
    for (let h = 0; h < 24; h++) {
      const val = Number(dayItem.hours?.[String(h).padStart(2, "0")] || 0);
      hourVals.push(val);
      if (val > maxH) maxH = val;
    }
    hourVals.forEach((v, h) => {
      const bar = createEl("span");
      bar.title = `${String(h).padStart(2, "0")}:00 · ${v} 次`;
      bar.style.height = v > 0 ? `${Math.max(18, Math.round((v / maxH) * 100))}%` : "2px";
      bar.style.opacity = v > 0 ? "0.9" : "0.18";
      el.pulseMiniHours.appendChild(bar);
    });
  }

  function aggregatePulseSeries(rawSeries, days) {
    if (!Array.isArray(rawSeries) || rawSeries.length === 0) {
      return { series: [], hint: "按日 · 最新在左 → 向右回溯" };
    }
    const bucketSize = days >= 365 ? 7 : days >= 90 ? 3 : 1;
    if (bucketSize === 1) {
      return { series: rawSeries, hint: "按日 · 最新在左 → 向右回溯" };
    }

    const aggregated = [];
    for (let i = 0; i < rawSeries.length; i += bucketSize) {
      const slice = rawSeries.slice(i, i + bucketSize);
      const newestDate = slice[0].date;
      const oldestDate = slice[slice.length - 1].date;
      const mergedHours = {};
      let sumCount = 0;
      slice.forEach((entry) => {
        sumCount += Number(entry.count || 0);
        const hMap = entry.hours || {};
        for (let h = 0; h < 24; h++) {
          const key = String(h).padStart(2, "0");
          mergedHours[key] = (mergedHours[key] || 0) + Number(hMap[key] || 0);
        }
      });
      const label =
        oldestDate === newestDate
          ? newestDate
          : `${oldestDate.slice(5)} ~ ${newestDate.slice(5)}`;
      aggregated.push({
        date: label,
        count: sumCount,
        hours: mergedHours,
      });
    }

    const hint =
      bucketSize === 7
        ? "按周聚合 · 最新在左 → 向右回溯"
        : "按 3 日聚合 · 最新在左 → 向右回溯";
    return { series: aggregated, hint };
  }

  // 渲染右栏脉冲面板
  function renderPulsePanel() {
    const rawSeries = buildPulseSeries(state.cache.trend, state.periodDays);
    const { series, hint } = aggregatePulseSeries(rawSeries, state.periodDays);
    el.pulseRangeHint.textContent = hint;

    clearNode(el.pulseBars);
    if (series.length === 0) {
      el.pulseBars.appendChild(createEl("p", "sj-empty", "暂无趋势数据"));
      return;
    }

    const maxCount = Math.max(1, ...series.map((s) => s.count));
    if (!state.activePulseDate || !series.some((s) => s.date === state.activePulseDate)) {
      const firstActive = series.find((s) => s.count > 0) || series[0];
      state.activePulseDate = firstActive.date;
    }

    const buttons = [];
    series.forEach((item, idx) => {
      const isActive = item.date === state.activePulseDate;
      const btn = createEl("button", "sj-pulse-bar-btn");
      btn.type = "button";
      btn.tabIndex = isActive ? 0 : -1;
      btn.setAttribute("aria-label", `${item.date} 播放 ${item.count} 次`);
      btn.dataset.active = String(isActive);
      btn.dataset.empty = String(item.count === 0);

      const fill = createEl("span", "sj-pulse-bar-fill");
      fill.style.height = item.count > 0
        ? `${Math.max(10, Math.round((item.count / maxCount) * 100))}%`
        : "3px";
      btn.appendChild(fill);

      const activate = (shouldFocus = false) => {
        state.activePulseDate = item.date;
        buttons.forEach((node) => {
          const matched = node === btn;
          node.dataset.active = String(matched);
          node.tabIndex = matched ? 0 : -1;
        });
        renderPulseDetail(item);
        if (shouldFocus) btn.focus();
      };
      btn.addEventListener("mouseenter", () => activate(false));
      btn.addEventListener("focus", () => activate(false));
      btn.addEventListener("click", () => activate(false));
      btn.addEventListener("keydown", (event) => {
        let nextIdx = -1;
        if (event.key === "ArrowRight") nextIdx = Math.min(buttons.length - 1, idx + 1);
        else if (event.key === "ArrowLeft") nextIdx = Math.max(0, idx - 1);
        else if (event.key === "Home") nextIdx = 0;
        else if (event.key === "End") nextIdx = buttons.length - 1;
        if (nextIdx >= 0 && nextIdx !== idx) {
          event.preventDefault();
          const targetItem = series[nextIdx];
          const targetBtn = buttons[nextIdx];
          if (targetItem && targetBtn) {
            state.activePulseDate = targetItem.date;
            buttons.forEach((node) => {
              const matched = node === targetBtn;
              node.dataset.active = String(matched);
              node.tabIndex = matched ? 0 : -1;
            });
            renderPulseDetail(targetItem);
            targetBtn.focus();
          }
        }
      });
      buttons.push(btn);
      el.pulseBars.appendChild(btn);
    });

    el.pulseAxisStart.textContent = series[0].date;
    el.pulseAxisEnd.textContent = series[series.length - 1].date;
    renderPulseDetail(series.find((s) => s.date === state.activePulseDate) || series[0]);
  }

  function renderGenres() {
    const genres = (state.cache.genres || []).slice(0, 6);
    clearNode(el.genreList);
    if (genres.length === 0) {
      el.genreList.appendChild(createEl("li", "sj-empty", "暂无流派统计"));
      return;
    }

    const maxVal = Math.max(1, Number(genres[0].track_genre_count || genres[0].genre_count || 1));
    genres.forEach((g, index) => {
      const val = Number(g.track_genre_count || g.genre_count || 0);
      const li = createEl("li", "sj-genre-item");

      const nameWrap = createEl("div", "sj-genre-name");
      const primaryName = g.genre_name_zh || g.track_genre_name;
      nameWrap.appendChild(document.createTextNode(primaryName));
      if (g.genre_name_zh && g.track_genre_name && g.genre_name_zh !== g.track_genre_name) {
        nameWrap.appendChild(createEl("span", "sj-genre-sub", g.track_genre_name));
      }
      li.appendChild(nameWrap);

      const track = createEl("div", "sj-genre-track");
      const fill = createEl("span", "sj-genre-fill");
      fill.style.width = `${Math.max(6, Math.round((val / maxVal) * 100))}%`;
      fill.style.opacity = String(Math.max(0.35, 1 - index * 0.12));
      track.appendChild(fill);
      li.appendChild(track);

      li.appendChild(createEl("span", "sj-genre-count", formatNumber(val)));
      el.genreList.appendChild(li);
    });
  }

  function resolveSourceColorVar(sourceName) {
    const lower = String(sourceName || "").toLowerCase();
    if (lower.includes("apple")) return "var(--sj-source-apple)";
    if (lower.includes("audirvana")) return "var(--sj-source-audir)";
    if (lower.includes("roon")) return "var(--sj-source-roon)";
    return "var(--sj-source-other)";
  }

  function renderSources() {
    const sourcesObj = state.cache.sources || {};
    const entries = Object.entries(sourcesObj)
      .map(([name, count]) => ({ name, count: Number(count || 0) }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);

    clearNode(el.sourceBar);
    clearNode(el.sourceLegend);

    if (entries.length === 0) {
      el.sourceLegend.appendChild(createEl("li", "sj-empty", "暂无播放来源统计"));
      return;
    }

    const total = entries.reduce((sum, item) => sum + item.count, 0);
    entries.forEach((item) => {
      const pct = total > 0 ? ((item.count / total) * 100).toFixed(1) : "0.0";
      const colorVar = resolveSourceColorVar(item.name);

      const seg = createEl("span", "sj-source-seg");
      seg.style.width = `${Math.max(2, (item.count / total) * 100)}%`;
      seg.style.backgroundColor = colorVar;
      seg.title = `${item.name}: ${formatNumber(item.count)} (${pct}%)`;
      el.sourceBar.appendChild(seg);

      const li = createEl("li", "sj-source-legend-item");
      const dot = createEl("span", "sj-source-dot");
      dot.style.backgroundColor = colorVar;
      li.appendChild(dot);
      li.appendChild(document.createTextNode(`${item.name} · ${formatNumber(item.count)} (${pct}%)`));
      el.sourceLegend.appendChild(li);
    });
  }

  function renderTracks() {
    const tracks = state.cache.tracks || [];
    if (state.trackMode === "period") {
      el.trackKicker.textContent =
        state.periodDays === 90
          ? `近 30 天 TOP ${tracks.length}（月度口径）`
          : `${periodLabel(state.periodDays)} TOP ${tracks.length}`;
    } else {
      el.trackKicker.textContent = `历史累计 TOP ${tracks.length}`;
    }

    clearNode(el.trackList);
    if (tracks.length === 0) {
      el.trackList.appendChild(createEl("li", "sj-empty", "当前范围暂无曲目记录。"));
      return;
    }

    tracks.slice(0, 8).forEach((item, idx) => {
      const li = createEl("li", "sj-track-item");
      const btn = createEl("button", "sj-track-btn");
      btn.type = "button";
      btn.addEventListener("click", () => openTrackDialog(item.artist, item.track, item.album));

      btn.appendChild(createEl("span", "sj-rank-num", String(idx + 1).padStart(2, "0")));

      const main = createEl("div", "sj-track-main");
      main.appendChild(createEl("div", "sj-track-title", item.track));
      main.appendChild(createEl("div", "sj-track-meta", `${item.artist} · ${item.album || "单曲"}`));
      btn.appendChild(main);

      const right = createEl("div", "sj-track-right");
      right.appendChild(createEl("span", null, `${formatNumber(item.play_count)} 次`));
      btn.appendChild(right);

      li.appendChild(btn);
      el.trackList.appendChild(li);
    });
  }

  function renderRecentPlays() {
    const plays = state.cache.recentPlays || [];
    const totalPlays = state.cache.stats?.totalPlays;
    el.recentKicker.textContent = totalPlays
      ? `累计 ${formatNumber(totalPlays)} 次`
      : `最近 ${plays.length} 首`;

    clearNode(el.recentList);
    if (plays.length === 0) {
      el.recentList.appendChild(createEl("li", "sj-empty", "暂无最近播放流水。"));
      return;
    }

    plays.slice(0, 8).forEach((item) => {
      const li = createEl("li", "sj-track-item");
      const btn = createEl("button", "sj-track-btn sj-track-btn--recent");
      btn.type = "button";
      btn.addEventListener("click", () => openTrackDialog(item.artist, item.track, item.album));

      const main = createEl("div", "sj-track-main");
      main.appendChild(createEl("div", "sj-track-title", item.track));
      main.appendChild(createEl("div", "sj-track-meta", `${item.artist} · ${item.album || "未知专辑"}`));
      btn.appendChild(main);

      const right = createEl("div", "sj-track-right");
      right.appendChild(createEl("span", null, formatRelativeTime(item.play_time)));
      if (item.source) {
        right.appendChild(createEl("span", "sj-source-pill", item.source));
      }
      btn.appendChild(right);

      li.appendChild(btn);
      el.recentList.appendChild(li);
    });
  }

  function renderArchiveStats() {
    const stats = state.cache.stats;
    if (!stats) return;
    el.statPlays.textContent = formatNumber(stats.totalPlays);
    el.statTracks.textContent = formatNumber(stats.totalTracks);
    el.statAlbums.textContent = formatNumber(stats.totalAlbums);
    el.statArtists.textContent = formatNumber(stats.totalArtists);
  }

  function renderClock90() {
    const hourlyObj = state.cache.clock90Trend?.hourly || {};
    const buckets = new Array(24).fill(0);
    Object.values(hourlyObj).forEach((day) => {
      const hMap = day?.hourly || {};
      for (let h = 0; h < 24; h++) {
        buckets[h] += Number(hMap[String(h).padStart(2, "0")] || 0);
      }
    });

    const maxVal = Math.max(1, ...buckets);
    let peakHour = 0;
    buckets.forEach((v, idx) => {
      if (v > buckets[peakHour]) peakHour = idx;
    });

    const total90 = buckets.reduce((a, b) => a + b, 0);
    const defaultSummary = total90 > 0
      ? `黄金时段 ${String(peakHour).padStart(2, "0")}:00 – ${String((peakHour + 1) % 24).padStart(2, "0")}:00（${formatNumber(buckets[peakHour])} 次）`
      : "近 90 天暂无分时记录";
    el.clockPeakHint.textContent = defaultSummary;

    clearNode(el.clockBars);
    buckets.forEach((val, hour) => {
      const col = createEl("button", "sj-clock-col");
      col.type = "button";
      col.dataset.peak = String(val > 0 && val >= maxVal * 0.72);
      const hourLabel = `${String(hour).padStart(2, "0")}:00 – ${String((hour + 1) % 24).padStart(2, "0")}:00`;
      const pct = total90 > 0 ? Math.round((val / total90) * 100) : 0;
      col.setAttribute("aria-label", `${hourLabel} 累计播放 ${formatNumber(val)} 次（占 ${pct}%）`);
      col.title = `${String(hour).padStart(2, "0")}:00 · ${formatNumber(val)} 次`;

      const bar = createEl("span", "sj-clock-bar");
      bar.style.height = val > 0 ? `${Math.max(8, Math.round((val / maxVal) * 100))}%` : "3px";
      col.appendChild(bar);

      const showHour = () => {
        el.clockPeakHint.textContent = `${hourLabel} · ${formatNumber(val)} 次（占 ${pct}%）`;
        el.clockBars.querySelectorAll(".sj-clock-col").forEach((n) => {
          n.dataset.active = String(n === col);
        });
      };
      col.addEventListener("mouseenter", showHour);
      col.addEventListener("focus", showHour);
      col.addEventListener("click", showHour);
      col.addEventListener("mouseleave", () => {
        col.dataset.active = "false";
        el.clockPeakHint.textContent = defaultSummary;
      });
      el.clockBars.appendChild(col);
    });
  }

  function renderArtists() {
    const list = state.artistMode === "tracks"
      ? (state.cache.artistsTracks || [])
      : (state.cache.artistsPlays || []);

    clearNode(el.artistList);
    if (list.length === 0) {
      el.artistList.appendChild(createEl("li", "sj-empty", "暂无艺术家排行数据。"));
      return;
    }

    const maxVal = Math.max(
      1,
      Number(state.artistMode === "tracks" ? list[0].track_count : list[0].play_count) || 1
    );

    list.slice(0, 12).forEach((item, idx) => {
      const val = Number(state.artistMode === "tracks" ? item.track_count : item.play_count) || 0;
      const unit = state.artistMode === "tracks" ? "首" : "次";

      const li = createEl("li", "sj-artist-row");
      li.appendChild(createEl("span", "sj-rank-num", String(idx + 1).padStart(2, "0")));
      li.appendChild(createEl("span", "sj-artist-name", item.artist));

      const metric = createEl("div", "sj-album-row-metric");
      metric.appendChild(createEl("span", "sj-metric-val", `${formatNumber(val)} ${unit}`));
      const bar = createEl("div", "sj-mini-bar");
      const fill = createEl("span");
      fill.style.width = `${Math.max(8, Math.round((val / maxVal) * 100))}%`;
      bar.appendChild(fill);
      metric.appendChild(bar);
      li.appendChild(metric);

      el.artistList.appendChild(li);
    });
  }

  async function openTrackDialog(artist, trackName, fallbackAlbum) {
    if (!el.dialog) return;
    el.dialogKicker.textContent = artist || "曲目详情";
    el.dialogTitle.textContent = trackName || "未命名曲目";
    clearNode(el.dialogBody);
    el.dialogBody.appendChild(createEl("p", "sj-empty", "正在加载曲目档案..."));

    if (!el.dialog.open) {
      el.dialog.showModal();
    }

    try {
      const detail = await apiGet(
        `/api/track?artist=${encodeURIComponent(artist)}&trackName=${encodeURIComponent(trackName)}`
      );
      renderTrackDialogContent(detail, fallbackAlbum);
    } catch (err) {
      clearNode(el.dialogBody);
      el.dialogBody.appendChild(
        createEl("p", "sj-empty", `该曲目暂未进入 D1 曲库索引（所属专辑：${fallbackAlbum || "未知"}）。`)
      );
    }
  }

  function renderTrackDialogContent(track, fallbackAlbum) {
    clearNode(el.dialogBody);
    const dl = createEl("dl", "sj-detail-list");

    const addField = (label, value) => {
      dl.appendChild(createEl("dt", null, label));
      dl.appendChild(createEl("dd", null, value));
    };

    const albumDisplay = track.album_subtitle
      ? `${track.album || fallbackAlbum || "未知专辑"} (${track.album_subtitle})`
      : (track.album || fallbackAlbum || "未知专辑");

    addField("艺术家", track.artist || "未知");
    addField("专辑", albumDisplay);
    addField("流派", track.genre || "未分类");
    addField("时长", formatDuration(track.duration));
    addField(
      "音轨位",
      track.track_number > 0 ? `Disc ${track.disc_number || 1} · Track ${track.track_number}` : "未知"
    );
    addField("累计播放", `${formatNumber(track.play_count)} 次`);
    addField("主要来源", track.source || "Apple Music");
    el.dialogBody.appendChild(dl);

    const favWrap = createEl("div", "sj-fav-badges");
    const amBadge = createEl(
      "span",
      "sj-fav-badge",
      track.is_apple_music_fav ? "♥ Apple Music 已喜爱" : "Apple Music 未标记"
    );
    amBadge.dataset.active = String(Boolean(track.is_apple_music_fav));
    favWrap.appendChild(amBadge);

    const lfBadge = createEl(
      "span",
      "sj-fav-badge",
      track.is_last_fm_fav ? "♥ Last.fm 已喜爱" : "Last.fm 未标记"
    );
    lfBadge.dataset.active = String(Boolean(track.is_last_fm_fav));
    favWrap.appendChild(lfBadge);

    el.dialogBody.appendChild(favWrap);
  }

  // 加载与当前周期无关的全局静态/档案数据
  async function loadStaticArchiveData() {
    if (state.staticLoaded) return;
    const [stats, sources, genres, recentPlays, artistsPlays, artistsTracks, clock90Trend] =
      await Promise.all([
        apiGet("/api/dashboard/stats"),
        apiGet("/api/dashboard/play-counts-by-source"),
        apiGet("/api/dashboard/top-genres?limit=10"),
        apiGet("/api/recent-plays?limit=10"),
        apiGet("/api/dashboard/top-artists/plays?limit=12"),
        apiGet("/api/dashboard/top-artists/tracks?limit=12"),
        apiGet("/api/dashboard/trend?range=90"),
      ]);

    state.cache.stats = stats;
    state.cache.sources = sources;
    state.cache.genres = genres;
    state.cache.recentPlays = recentPlays;
    state.cache.artistsPlays = artistsPlays;
    state.cache.artistsTracks = artistsTracks;
    state.cache.clock90Trend = clock90Trend;
    state.staticLoaded = true;

    renderArchiveStats();
    renderSources();
    renderGenres();
    renderRecentPlays();
    renderArtists();
    renderClock90();
  }

  // 加载周期联动切片数据（带 AbortController 防竞态）
  async function loadPeriodData() {
    if (state.periodController) {
      state.periodController.abort();
    }
    const controller = new AbortController();
    state.periodController = controller;

    const days = state.periodDays;
    const trackEndpoint = state.trackMode === "period"
      ? `/api/track-play-counts/period?limit=10&offset=0&period=${periodToTrackParam(days)}`
      : `/api/track-play-counts?limit=10&offset=0`;

    const [albums, trend, tracks] = await Promise.all([
      apiGet(`/api/dashboard/top-albums?days=${days}&limit=10`, controller.signal),
      apiGet(`/api/dashboard/trend?range=${days}`, controller.signal),
      apiGet(trackEndpoint, controller.signal),
    ]);

    if (controller.signal.aborted) return;

    state.cache.albums = Array.isArray(albums) ? albums : [];
    state.cache.trend = trend || { daily: {}, hourly: {} };
    state.cache.tracks = Array.isArray(tracks) ? tracks : [];

    renderMasthead();
    renderAlbums();
    renderPulsePanel();
    renderTracks();
  }

  async function refreshAll() {
    hideBanner();
    try {
      await Promise.all([loadStaticArchiveData(), loadPeriodData()]);
      if (el.syncTimeFoot) {
        const now = new Date();
        el.syncTimeFoot.textContent = state.demoMode
          ? "当前为本地预览样例模式 (?demo=1)"
          : `最近刷新 ${now.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      const isForbidden = err && err.status === 403;
      const msg = isForbidden
        ? "当前域名不在 D1 Worker Referer 白名单内（本地预览属正常现象），可切换为本地预览样例。"
        : `读取 D1 数据接口失败（${err?.message || "网络异常"}），请稍后重试。`;
      showBanner(msg, true);
    }
  }

  function setupEvents() {
    el.periodButtons.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextDays = parseInt(btn.dataset.period || "30", 10);
        if (!VALID_PERIODS.includes(nextDays) || nextDays === state.periodDays) return;
        state.periodDays = nextDays;
        state.activePulseDate = null;
        el.periodButtons.forEach((b) => {
          b.setAttribute("aria-pressed", String(b === btn));
        });
        try {
          await loadPeriodData();
        } catch (err) {
          if (err && err.name !== "AbortError") {
            showBanner(`切换 ${nextDays} 天周期失败：${err.message}`, true);
          }
        }
      });
    });

    el.trackModeButtons.forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextMode = btn.dataset.trackMode === "total" ? "total" : "period";
        if (nextMode === state.trackMode) return;
        state.trackMode = nextMode;
        el.trackModeButtons.forEach((b) => {
          b.setAttribute("aria-pressed", String(b === btn));
        });
        try {
          await loadPeriodData();
        } catch (err) {
          if (err && err.name !== "AbortError") {
            showBanner(`切换曲目维度失败：${err.message}`, true);
          }
        }
      });
    });

    el.artistModeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.dataset.artistMode === "tracks" ? "tracks" : "plays";
        if (nextMode === state.artistMode) return;
        state.artistMode = nextMode;
        el.artistModeButtons.forEach((b) => {
          b.setAttribute("aria-pressed", String(b === btn));
        });
        renderArtists();
      });
    });

    if (el.albumToggleBtn) {
      el.albumToggleBtn.addEventListener("click", () => {
        state.albumsExpanded = !state.albumsExpanded;
        renderAlbums();
      });
    }

    if (el.bannerDemoBtn) {
      el.bannerDemoBtn.addEventListener("click", () => {
        state.demoMode = true;
        state.staticLoaded = false;
        refreshAll();
      });
    }

    if (el.bannerRetryBtn) {
      el.bannerRetryBtn.addEventListener("click", () => {
        state.demoMode = false;
        state.staticLoaded = false;
        refreshAll();
      });
    }

    if (el.dialogCloseBtn && el.dialog) {
      el.dialogCloseBtn.addEventListener("click", () => el.dialog.close());
    }

    // Light-dismiss 兼容兜底（Safari 暂不支持 HTML closedby 属性）
    if (el.dialog && !("closedBy" in HTMLDialogElement.prototype)) {
      el.dialog.addEventListener("click", (event) => {
        if (event.target !== el.dialog) return;
        const rect = el.dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) el.dialog.close();
      });
    }
  }

  setupEvents();
  refreshAll();
})();
