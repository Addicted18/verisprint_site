(function () {
  "use strict";

  const MOBILE_BREAKPOINT = 860;
  const PENDING_CATEGORY_KEY = "verisprint.pendingCategory";
  const CATEGORY_NAMES = [
    "Koszulki",
    "Koszulki damskie",
    "Polary",
    "Bluzy z kapturem",
    "Bluzy bez kaptura",
    "Czapki",
    "Fartuchy kuchenne",
    "Koszulki dziecięce",
    "Polo",
    "Torby"
  ];
  const UTILITY_LINKS = [
    { label: "Do kasy", href: "checkout.html" },
    { label: "Status zamówienia", href: "status.html" }
  ];

  document.addEventListener("DOMContentLoaded", () => {
    const header = document.querySelector(".site-header");
    if (!header) return;

    ensureHeaderActions(header);
    const menuButton = ensureMenuButton(header);
    const drawer = buildMobileDrawer(header);
    const panel = drawer.querySelector(".nav-drawer__panel");

    bindCategoryFilters(document);
    bindCategoryFilters(drawer);
    markActiveLinks();
    applyInitialCategory();
    bindHeaderScroll(header);
    bindCatalogCategoryVisibility(header);

    menuButton.addEventListener("click", () => openDrawer(drawer, menuButton));
    drawer.querySelectorAll("[data-nav-close]").forEach((button) => {
      button.addEventListener("click", () => closeDrawer(drawer, menuButton));
    });
    drawer.querySelectorAll("[data-nav-link]").forEach((link) => {
      link.addEventListener("click", () => closeDrawer(drawer, menuButton));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeDrawer(drawer, menuButton);
      if (event.key === "Tab" && drawer.classList.contains("is-open")) trapFocus(event, panel);
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > MOBILE_BREAKPOINT) closeDrawer(drawer, menuButton);
    });
    window.addEventListener("hashchange", markActiveLinks);
  });

  function ensureHeaderActions(header) {
    if (header.querySelector(".header-actions")) return;
    const main = header.querySelector(".header-main");
    if (!main) return;
    const actions = document.createElement("div");
    actions.className = "header-actions";
    main.append(actions);
  }

  function ensureMenuButton(header) {
    let button = header.querySelector("[data-nav-open]");
    if (button) return button;

    button = document.createElement("button");
    button.className = "icon-btn nav-toggle";
    button.type = "button";
    button.setAttribute("aria-label", "Otwórz menu");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("data-nav-open", "");
    button.innerHTML = `
      <span class="nav-toggle__bar"></span>
      <span class="nav-toggle__bar"></span>
      <span class="nav-toggle__bar"></span>
    `;

    const actions = header.querySelector(".header-actions");
    actions.prepend(button);
    return button;
  }

  function buildMobileDrawer(header) {
    const existing = document.getElementById("navDrawer");
    if (existing) return existing;

    const mainLinks = collectLinks(header.querySelector(".main-nav"));
    const categoryLinks = CATEGORY_NAMES.map((name) => ({ label: name, href: categoryHref(name), category: name }));
    const utilities = UTILITY_LINKS.filter((link) => !mainLinks.some((mainLink) => normalizeHref(mainLink.href) === normalizeHref(link.href)));

    const drawer = document.createElement("div");
    drawer.className = "nav-drawer";
    drawer.id = "navDrawer";
    drawer.setAttribute("aria-hidden", "true");
    drawer.innerHTML = `
      <button class="nav-drawer__backdrop" type="button" aria-label="Zamknij menu" data-nav-close></button>
      <aside class="nav-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="navDrawerTitle">
        <div class="nav-drawer__head">
          <div>
            <p class="eyebrow">Menu</p>
            <h2 id="navDrawerTitle">Veris Print</h2>
          </div>
          <button class="icon-btn" type="button" aria-label="Zamknij menu" data-nav-close>&times;</button>
        </div>
        <nav class="nav-drawer__section" aria-label="Główne linki">
          ${mainLinks.map((link) => navLinkTemplate(link)).join("")}
        </nav>
        <div class="nav-drawer__section nav-drawer__section--soft">
          <p class="nav-drawer__label">Kategorie</p>
          ${categoryLinks.map((link) => navLinkTemplate(link)).join("")}
        </div>
        <nav class="nav-drawer__section nav-drawer__utilities" aria-label="Skróty">
          ${utilities.map((link) => navLinkTemplate(link)).join("")}
        </nav>
      </aside>
    `;
    document.body.append(drawer);
    return drawer;
  }

  function collectLinks(nav) {
    if (!nav) return [];
    return [...nav.querySelectorAll("a")].map((link) => ({
      label: link.textContent.trim(),
      href: link.getAttribute("href") || "#"
    }));
  }

  function navLinkTemplate(link) {
    const category = link.category ? ` data-nav-category="${escapeAttr(link.category)}"` : "";
    return `<a href="${escapeAttr(link.href)}" data-nav-link${category}>${escapeHtml(link.label)}</a>`;
  }

  function markActiveLinks() {
    const currentFile = currentPathFile();
    document.querySelectorAll(".main-nav a, .header-link, .category-nav a, .nav-drawer a").forEach((link) => {
      if (link.dataset.navCategory || link.closest(".category-nav")) return;
      const href = link.getAttribute("href") || "";
      const target = linkPathFile(href);
      const isHashOnly = href.startsWith("#");
      const isActive = isHashOnly
        ? currentFile === "index.html" && window.location.hash === href
        : target === currentFile;
      link.classList.toggle("is-active", isActive);
      if (isActive) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }

  function bindCategoryFilters(root) {
    root.querySelectorAll(".category-nav a, [data-nav-category]").forEach((link) => {
      const category = link.dataset.navCategory || link.textContent.trim();
      if (!CATEGORY_NAMES.includes(category)) return;
      link.dataset.navCategory = category;
      link.addEventListener("click", (event) => {
        const onIndex = currentPathFile() === "index.html";
        rememberCategory(category);
        if (!onIndex) return;
        event.preventDefault();
        forgetPendingCategory();
        applyCategoryFilter(category);
        document.getElementById("produkty")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  function applyCategoryFilter(category) {
    const filters = [...document.querySelectorAll("[data-filter-category]")];
    if (!filters.length) return;
    filters.forEach((input) => {
      const shouldCheck = input.value === category;
      if (input.checked !== shouldCheck) {
        input.checked = shouldCheck;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    document.querySelectorAll("[data-nav-category], .category-nav a").forEach((link) => {
      const selected = (link.dataset.navCategory || link.textContent.trim()) === category;
      link.classList.toggle("is-active", selected);
      if (selected) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  function applyInitialCategory() {
    if (currentPathFile() !== "index.html") return;
    const params = new URLSearchParams(window.location.search);
    const category = readPendingCategory() || params.get("category");
    if (!category || !CATEGORY_NAMES.includes(category)) return;
    forgetPendingCategory();
    applyCategoryFilter(category);
    if (window.location.hash === "#produkty") {
      window.setTimeout(() => document.getElementById("produkty")?.scrollIntoView({ behavior: "smooth", block: "start" }), 20);
    }
  }

  function categoryHref(category) {
    return `index.html?category=${encodeURIComponent(category)}#produkty`;
  }

  function rememberCategory(category) {
    try {
      sessionStorage.setItem(PENDING_CATEGORY_KEY, category);
    } catch (_error) {
      return;
    }
  }

  function readPendingCategory() {
    try {
      return sessionStorage.getItem(PENDING_CATEGORY_KEY) || "";
    } catch (_error) {
      return "";
    }
  }

  function forgetPendingCategory() {
    try {
      sessionStorage.removeItem(PENDING_CATEGORY_KEY);
    } catch (_error) {
      return;
    }
  }

  function bindHeaderScroll(header) {
    const update = () => header.classList.toggle("is-scrolled", window.scrollY > 12);
    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  function bindCatalogCategoryVisibility(header) {
    const catalog = document.getElementById("produkty");
    const categoryNav = header.querySelector(".category-nav");
    if (!catalog || !categoryNav || currentPathFile() !== "index.html") return;

    const update = () => {
      const headerMain = header.querySelector(".header-main");
      const headerMainHeight = headerMain?.offsetHeight || 72;
      const rect = catalog.getBoundingClientRect();
      const catalogIsReadable = rect.top < window.innerHeight * 0.48 && rect.bottom > headerMainHeight + 80;
      header.classList.toggle("is-catalog-visible", catalogIsReadable);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    document.addEventListener("verisprint:catalog-render", update);
  }

  function openDrawer(drawer, button) {
    drawer.classList.add("is-open");
    drawer.setAttribute("aria-hidden", "false");
    button.setAttribute("aria-expanded", "true");
    document.body.classList.add("has-open-nav");
    const firstLink = drawer.querySelector("a, button");
    window.setTimeout(() => firstLink?.focus(), 20);
  }

  function closeDrawer(drawer, button) {
    if (!drawer.classList.contains("is-open")) return;
    drawer.classList.remove("is-open");
    drawer.setAttribute("aria-hidden", "true");
    button.setAttribute("aria-expanded", "false");
    document.body.classList.remove("has-open-nav");
    button.focus();
  }

  function trapFocus(event, panel) {
    const focusable = [...panel.querySelectorAll("a[href], button:not([disabled])")];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function currentPathFile() {
    return pathFile(window.location.pathname);
  }

  function linkPathFile(href) {
    if (!href || href.startsWith("#")) return currentPathFile();
    try {
      return pathFile(new URL(href, window.location.href).pathname);
    } catch (_error) {
      return pathFile(href.split("#")[0].split("?")[0]);
    }
  }

  function pathFile(path) {
    const cleanPath = (path || "").split("#")[0].split("?")[0];
    if (!cleanPath || cleanPath.endsWith("/")) return "index.html";
    const file = cleanPath.split("/").filter(Boolean).pop() || "index.html";
    return file.includes(".") ? file : "index.html";
  }

  function normalizeHref(href) {
    return (href || "").split("#")[0].split("?")[0] || "index.html";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }
})();
