(function () {
  const categories = [
    { id: "music", label: "音乐", coverHeightRatio: 1 },
    { id: "movie", label: "电影", coverHeightRatio: 1.5 },
    { id: "tv", label: "剧集", coverHeightRatio: 1.5 },
    { id: "game", label: "游戏", coverHeightRatio: 1.5 },
    { id: "book", label: "书籍", coverHeightRatio: 1.5 },
    { id: "podcast", label: "播客", coverHeightRatio: 1.5 },
  ];

  const GRID_MIN_CARD_WIDTH = 140;
  const MIN_PAGE_ROWS = 1;
  const MAX_PAGE_ROWS = 6;
  const DEFAULT_CARD_TEXT_HEIGHT = 56;
  const GRID_BOTTOM_GAP = 16;
  const MOBILE_PAGE_SIZE = 16;
  const MOBILE_MEDIA_QUERY = "(max-width: 720px)";

  const state = {
    activeCategoryId: "music",
    filterMode: "all",
    categories: {},
    total: 0,
    loaded: 0,
    lastOpener: null,
  };

  function normalizeRecords(value) {
    return Array.isArray(value) ? value : [];
  }

  function categoryById(id) {
    return categories.find((category) => category.id === id);
  }

  function categoryIdFromHash() {
    const hash = window.location.hash.replace(/^#/, "").replace(/^media-/, "");
    return categoryById(hash) ? hash : "music";
  }

  function normalizeNeoDBURL(url) {
    if (!url) return "https://neodb.social/";
    if (/^https?:\/\//.test(url)) return url;
    return `https://neodb.social/${url.replace(/^\/+/, "")}`;
  }

  function formatDate(value) {
    if (!value) return "";
    if (/^\d{4}(?:-\d{2})?$/.test(value)) return value;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }

  function personalRatingText(record) {
    const rating = Number(record.rating_grade || record.rating || 0);
    if (rating <= 0) return "";
    return `${rating.toLocaleString("zh-CN")}/10`;
  }

  function itemRatingText(record) {
    const rating = Number(record.item?.rating || 0);
    if (rating <= 0) return "";
    return `${rating.toLocaleString("zh-CN")}/10`;
  }

  function escapeHTML(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function fallbackCover(title, isSquare = false) {
    const height = isSquare ? 300 : 450;
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="300" height="${height}" viewBox="0 0 300 ${height}">
        <rect width="300" height="${height}" fill="#1E232B"/>
        <text x="24" y="${Math.round(height / 2)}" font-family="sans-serif" font-size="18" fill="#CBD5E1">${escapeHTML(String(title || "NeoDB").slice(0, 18))}</text>
      </svg>
    `;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  function hasPersonalNote(record) {
    const commentText = (record.comment_text || record.comment || "").trim();
    const rating = Number(record.rating_grade || record.rating || 0);
    return Boolean(commentText || rating > 0);
  }

  function getFilteredRecords(categoryState) {
    if (!categoryState) return [];
    if (state.filterMode === "commented") {
      return categoryState.records.filter(hasPersonalNote);
    }
    return categoryState.records;
  }

  function updateFilterStats() {
    const categoryState = state.categories[state.activeCategoryId];
    const commentedBtn = document.getElementById("media-filter-commented");
    if (commentedBtn) {
      const count = categoryState ? categoryState.records.filter(hasPersonalNote).length : 0;
      commentedBtn.textContent = count > 0 ? `有短评 (${count})` : "有短评";
    }

    document.querySelectorAll("[data-media-filter]").forEach((btn) => {
      const active = btn.dataset.mediaFilter === state.filterMode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function renderCard(record, category, recordIndex) {
    const item = record.item || {};
    const title = item.title || "未命名条目";
    const markedDate = formatDate(record.created_time);
    const releaseDate = formatDate(item.release_date);
    const itemRating = itemRatingText(record);
    const personalRating = personalRatingText(record);
    const commentText = (record.comment_text || record.comment || "").trim();
    const meta = [
      itemRating ? `<span class="media-rating">${escapeHTML(itemRating)}</span>` : "",
      releaseDate ? `<span class="media-date">${escapeHTML(releaseDate)}</span>` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const url = normalizeNeoDBURL(item.url);
    const fallback = fallbackCover(title, category.coverHeightRatio === 1);
    const cover = item.cover_image_url || item.cover || fallback;
    const hoverRows = [
      personalRating ? `<div class="media-hover-row"><span>我的评分</span><strong>${escapeHTML(personalRating)}</strong></div>` : "",
      commentText ? `<p class="media-hover-comment">${escapeHTML(commentText)}</p>` : "",
      markedDate ? `<div class="media-hover-row"><span>标记日期</span><strong>${escapeHTML(markedDate)}</strong></div>` : "",
    ]
      .filter(Boolean)
      .join("");
    const hoverCard = hoverRows
      ? `<div class="media-hover-card" aria-hidden="true">${hoverRows}</div>`
      : "";
    const commentIndicator = commentText
      ? `<span class="media-comment-indicator" title="点击查看我的短评" aria-hidden="true"></span>`
      : "";
    const hasPersonalDetails = Boolean(personalRating || commentText);

    const coverMarkup = `
      <span class="media-cover-wrap">
        <img class="media-cover" src="${escapeHTML(cover)}" data-fallback-cover="${escapeHTML(fallback)}" alt="${escapeHTML(title)}封面" loading="lazy" />
        ${commentIndicator}
        ${hoverCard}
      </span>
      <h3 class="media-card-title" title="${escapeHTML(title)}">${escapeHTML(title)}</h3>
    `;

    if (hasPersonalDetails) {
      return `
        <article class="media-card media-card--${category.id}">
          <button
            class="media-cover-link media-note-trigger"
            type="button"
            data-media-note-index="${recordIndex}"
            data-media-category="${category.id}"
            aria-label="查看《${escapeHTML(title)}》个人短评与评分"
          >
            ${coverMarkup}
          </button>
          <div class="media-meta">${meta || escapeHTML(item.category || "")}</div>
        </article>
      `;
    }

    return `
      <article class="media-card media-card--${category.id}">
        <a class="media-cover-link" href="${url}" target="_blank" rel="noreferrer">
          ${coverMarkup}
        </a>
        <div class="media-meta">${meta || escapeHTML(item.category || "")}</div>
      </article>
    `;
  }

  function openNoteDialog(record, category, opener) {
    const dialog = document.getElementById("media-note-dialog");
    if (!dialog || !record) return;

    state.lastOpener = opener || document.activeElement;
    const item = record.item || {};
    const title = item.title || "未命名条目";
    const markedDate = formatDate(record.created_time);
    const releaseDate = formatDate(item.release_date);
    const personalRating = personalRatingText(record);
    const itemRating = itemRatingText(record);
    const commentText = (record.comment_text || record.comment || "").trim();
    const fallback = fallbackCover(title, category?.coverHeightRatio === 1);

    const coverEl = document.getElementById("media-dialog-cover");
    const kickerEl = document.getElementById("media-dialog-kicker");
    const titleEl = document.getElementById("media-dialog-title");
    const metaEl = document.getElementById("media-dialog-meta");
    const commentEl = document.getElementById("media-dialog-comment");
    const linkEl = document.getElementById("media-dialog-link");

    if (coverEl) {
      coverEl.src = item.cover_image_url || item.cover || fallback;
      coverEl.alt = `${title} 封面`;
      coverEl.dataset.fallbackCover = fallback;
      coverEl.classList.toggle("is-square", category?.coverHeightRatio === 1);
    }
    if (kickerEl) {
      kickerEl.textContent = [category?.label, releaseDate].filter(Boolean).join(" · ");
    }
    if (titleEl) {
      titleEl.textContent = title;
    }
    if (metaEl) {
      const parts = [];
      if (personalRating) parts.push(`我的评分 ${personalRating}`);
      if (itemRating) parts.push(`NeoDB ${itemRating}`);
      if (markedDate) parts.push(`标记于 ${markedDate}`);
      metaEl.textContent = parts.join("  ·  ");
    }
    if (commentEl) {
      commentEl.textContent = commentText || "暂无文字短评。";
    }
    if (linkEl) {
      linkEl.href = normalizeNeoDBURL(item.url);
    }

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function closeNoteDialog() {
    const dialog = document.getElementById("media-note-dialog");
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
    if (state.lastOpener && typeof state.lastOpener.focus === "function") {
      state.lastOpener.focus();
      state.lastOpener = null;
    }
  }

  function handleCoverError(event) {
    const image = event.target.closest?.(".media-cover, .media-dialog-cover");
    if (!image || image.dataset.fallbackApplied === "true") return;

    image.dataset.fallbackApplied = "true";
    image.src = image.dataset.fallbackCover || fallbackCover(image.alt, image.classList.contains("is-square"));
  }

  function paginationItems(page, totalPages) {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    }

    const pages = new Set([1, totalPages]);
    for (let pageNumber = page - 1; pageNumber <= page + 1; pageNumber++) {
      if (pageNumber > 1 && pageNumber < totalPages) pages.add(pageNumber);
    }

    if (page <= 3) {
      pages.add(2);
      pages.add(3);
      pages.add(4);
    }
    if (page >= totalPages - 2) {
      pages.add(totalPages - 3);
      pages.add(totalPages - 2);
      pages.add(totalPages - 1);
    }

    const orderedPages = [...pages].sort((a, b) => a - b);
    return orderedPages.reduce((items, pageNumber, index) => {
      const previous = orderedPages[index - 1];
      if (previous && pageNumber - previous > 1) items.push("ellipsis");
      items.push(pageNumber);
      return items;
    }, []);
  }

  function renderPagination(category, page, totalPages) {
    if (totalPages <= 1) return "";

    const pageButtons = paginationItems(page, totalPages)
      .map((item, index) => {
        if (item === "ellipsis") {
          return `<span class="media-page-ellipsis" aria-hidden="true" data-ellipsis-index="${index}">...</span>`;
        }

        const pageNumber = item;
        return `
          <button
            class="media-page-button${pageNumber === page ? " is-active" : ""}"
            type="button"
            data-media-page="${pageNumber}"
            data-media-category="${category.id}"
            aria-current="${pageNumber === page ? "page" : "false"}"
          >${pageNumber}</button>
        `;
      })
      .join("");

    return `
      <nav class="media-pagination" aria-label="${escapeHTML(category.label)}分页">
        <button
          class="media-page-button"
          type="button"
          data-media-page="${page - 1}"
          data-media-category="${category.id}"
          ${page === 1 ? "disabled" : ""}
        >上一页</button>
        <div class="media-page-numbers">${pageButtons}</div>
        <button
          class="media-page-button"
          type="button"
          data-media-page="${page + 1}"
          data-media-category="${category.id}"
          ${page === totalPages ? "disabled" : ""}
        >下一页</button>
      </nav>
    `;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function isMobileViewport() {
    return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
  }

  function calculatePageSize(category, section) {
    if (isMobileViewport()) return MOBILE_PAGE_SIZE;

    const body = section?.querySelector(".media-section-body");
    const grid = body?.querySelector(".media-grid");
    const firstCard = grid?.querySelector(".media-card");
    const width = body?.clientWidth || section?.clientWidth || window.innerWidth;
    const columnGap = parseFloat(grid ? getComputedStyle(grid).columnGap : "") || 16;
    const rowGap = parseFloat(grid ? getComputedStyle(grid).rowGap : "") || 21.6;
    const columns = Math.max(1, Math.floor((width + columnGap) / (GRID_MIN_CARD_WIDTH + columnGap)));
    const cardWidth = (width - columnGap * (columns - 1)) / columns;
    const measuredRowHeight = firstCard?.getBoundingClientRect().height || 0;
    const estimatedRowHeight = cardWidth * (category?.coverHeightRatio || 1.5) + DEFAULT_CARD_TEXT_HEIGHT;
    const rowHeight = measuredRowHeight > 0 ? measuredRowHeight : estimatedRowHeight;

    const bottomBar = document.querySelector(".media-bottom-bar");
    const bottomBarHeight = bottomBar?.getBoundingClientRect().height || 86;
    const bodyTopInDoc = body ? body.getBoundingClientRect().top + window.scrollY : 180;
    const availableHeight = Math.max(rowHeight, window.innerHeight - bodyTopInDoc - bottomBarHeight - GRID_BOTTOM_GAP);
    const rows = clamp(
      Math.floor((availableHeight + rowGap) / (rowHeight + rowGap)),
      MIN_PAGE_ROWS,
      MAX_PAGE_ROWS
    );

    return Math.max(1, columns * rows);
  }

  function renderBottomPagination(markup) {
    const slot = document.getElementById("media-pagination-slot");
    if (slot) slot.innerHTML = markup || "";
  }

  function notifyPageContentReady() {
    document.dispatchEvent(new CustomEvent("site-shell:content-ready"));
  }

  function renderCategoryPage(category) {
    const section = document.getElementById(`media-${category.id}`);
    const categoryState = state.categories[category.id];
    if (!section || !categoryState) return;

    const body = section.querySelector(".media-section-body");
    const filteredRecords = getFilteredRecords(categoryState);

    if (filteredRecords.length === 0) {
      categoryState.renderKey = `empty:${state.filterMode}`;
      body.innerHTML = `<div class="media-empty">当前筛选下还没有${category.label}记录。</div>`;
      renderBottomPagination("");
      notifyPageContentReady();
      return;
    }

    const pageSize = calculatePageSize(category, section);
    const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
    const page = clamp(categoryState.page, 1, totalPages);
    const start = (page - 1) * pageSize;
    const pageRecords = filteredRecords.slice(start, start + pageSize);
    const renderKey = `${page}:${pageSize}:${filteredRecords.length}:${state.filterMode}`;
    categoryState.page = page;
    categoryState.pageSize = pageSize;

    if (categoryState.renderKey === renderKey && body.querySelector(".media-grid")) {
      renderBottomPagination(renderPagination(category, page, totalPages));
      return;
    }

    categoryState.renderKey = renderKey;
    body.innerHTML = `
      <div class="media-grid">${pageRecords
        .map((record) => {
          const rawIdx = categoryState.records.indexOf(record);
          return renderCard(record, category, rawIdx);
        })
        .join("")}</div>
    `;
    renderBottomPagination(renderPagination(category, page, totalPages));
    notifyPageContentReady();

    if (!isMobileViewport()) {
      requestAnimationFrame(() => {
        if (state.activeCategoryId !== category.id) return;
        const nextPageSize = calculatePageSize(category, section);
        if (nextPageSize !== categoryState.pageSize) {
          categoryState.renderKey = "";
          renderCategoryPage(category);
        }
      });
    }
  }

  function renderActiveCategory() {
    updateFilterStats();
    const category = categoryById(state.activeCategoryId);
    const categoryState = category ? state.categories[category.id] : null;
    if (!category || !categoryState) return;

    const section = document.getElementById(`media-${category.id}`);
    const body = section?.querySelector(".media-section-body");
    if (!body) return;

    if (categoryState.records.length === 0) {
      if (categoryState.renderKey !== "empty") {
        categoryState.renderKey = "empty";
        body.innerHTML = `<div class="media-empty">还没有${category.label}记录。</div>`;
      }
      renderBottomPagination("");
      notifyPageContentReady();
      return;
    }

    renderCategoryPage(category);
  }

  function setActiveCategory(categoryId, options = {}) {
    const category = categoryById(categoryId) || categories[0];
    state.activeCategoryId = category.id;

    categories.forEach((item) => {
      const isActive = item.id === category.id;
      const tab = document.querySelector(`[data-media-tab="${item.id}"]`);
      const section = document.getElementById(`media-${item.id}`);

      if (tab) {
        tab.classList.toggle("is-active", isActive);
        tab.setAttribute("aria-selected", String(isActive));
        tab.tabIndex = isActive ? 0 : -1;
      }

      if (section) section.hidden = !isActive;
    });

    if (options.updateURL) {
      history.pushState({ mediaCategory: category.id }, "", `#${category.id}`);
    }

    renderActiveCategory();
  }

  function renderCategory(category, records) {
    const section = document.getElementById(`media-${category.id}`);
    if (!section) return;
    const list = normalizeRecords(records);
    state.categories[category.id] = {
      page: 1,
      pageSize: 0,
      renderKey: "",
      records: list,
    };
    state.total += list.length;
    state.loaded += 1;

    section.querySelector(".media-count").textContent = `${list.length} 条记录`;
    const body = section.querySelector(".media-section-body");
    body.innerHTML = "";
    if (category.id === state.activeCategoryId) {
      renderActiveCategory();
    }

    if (state.loaded === categories.length) {
      const total = document.getElementById("media-total");
      if (total) total.textContent = `${state.total} 条记录`;
      notifyPageContentReady();
    }
  }

  function handlePaginationClick(event) {
    const button = event.target.closest("[data-media-page][data-media-category]");
    if (!button) return;

    const categoryId = button.dataset.mediaCategory;
    const categoryState = state.categories[categoryId];
    const category = categories.find((item) => item.id === categoryId);
    if (!categoryState || !category) return;

    const filteredRecords = getFilteredRecords(categoryState);
    const section = document.getElementById(`media-${category.id}`);
    const pageSize = calculatePageSize(category, section);
    const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
    const nextPage = Number(button.dataset.mediaPage);
    if (!Number.isInteger(nextPage) || nextPage < 1 || nextPage > totalPages) return;

    categoryState.page = nextPage;
    renderActiveCategory();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleTabClick(event) {
    const tab = event.target.closest("[data-media-tab]");
    if (!tab) return;

    setActiveCategory(tab.dataset.mediaTab, { updateURL: true });
  }

  function handleFilterClick(event) {
    const filterBtn = event.target.closest("[data-media-filter]");
    if (!filterBtn) return;

    const nextFilter = filterBtn.dataset.mediaFilter;
    if (!nextFilter || nextFilter === state.filterMode) return;

    state.filterMode = nextFilter;
    const categoryState = state.categories[state.activeCategoryId];
    if (categoryState) {
      categoryState.page = 1;
      categoryState.renderKey = "";
    }
    renderActiveCategory();
  }

  function handleNoteTriggerClick(event) {
    const trigger = event.target.closest("[data-media-note-index][data-media-category]");
    if (!trigger) return;

    const categoryId = trigger.dataset.mediaCategory;
    const idx = Number(trigger.dataset.mediaNoteIndex);
    const category = categoryById(categoryId);
    const categoryState = state.categories[categoryId];
    if (!category || !categoryState || !Number.isInteger(idx)) return;

    const record = categoryState.records[idx];
    if (record) {
      openNoteDialog(record, category, trigger);
    }
  }

  function handleTabKeydown(event) {
    const tab = event.target.closest("[data-media-tab]");
    if (!tab) return;

    const currentIndex = categories.findIndex((category) => category.id === tab.dataset.mediaTab);
    if (currentIndex < 0) return;

    const keyMap = {
      ArrowLeft: -1,
      ArrowUp: -1,
      ArrowRight: 1,
      ArrowDown: 1,
    };
    const offset = keyMap[event.key];
    if (!offset) return;

    event.preventDefault();
    const nextIndex = (currentIndex + offset + categories.length) % categories.length;
    const nextTab = document.querySelector(`[data-media-tab="${categories[nextIndex].id}"]`);
    nextTab?.focus();
    setActiveCategory(categories[nextIndex].id, { updateURL: true });
  }

  let resizeTimer = null;
  function handleResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      renderActiveCategory();
    }, 150);
  }

  async function loadCategory(category) {
    try {
      const response = await fetch(`data/${category.id}.json`, { cache: "no-store" });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      renderCategory(category, await response.json());
    } catch (error) {
      const section = document.getElementById(`media-${category.id}`);
      if (!section) return;
      section.querySelector(".media-count").textContent = "加载失败";
      section.querySelector(".media-section-body").innerHTML =
        `<div class="media-error">${category.label}记录加载失败。</div>`;
      state.loaded += 1;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    state.activeCategoryId = categoryIdFromHash();
    setActiveCategory(state.activeCategoryId);
    document.addEventListener("error", handleCoverError, true);
    document.addEventListener("click", handleNoteTriggerClick);
    document.addEventListener("click", handlePaginationClick);
    document.addEventListener("click", handleTabClick);
    document.addEventListener("click", handleFilterClick);
    document.addEventListener("keydown", handleTabKeydown);

    const dialog = document.getElementById("media-note-dialog");
    const dialogClose = document.getElementById("media-dialog-close");
    if (dialogClose) {
      dialogClose.addEventListener("click", closeNoteDialog);
    }
    if (dialog) {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) closeNoteDialog();
      });
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeNoteDialog();
      });
    }

    window.addEventListener("popstate", () => {
      setActiveCategory(categoryIdFromHash());
    });
    window.addEventListener("resize", handleResize);
    categories.forEach(loadCategory);
  });
})();
