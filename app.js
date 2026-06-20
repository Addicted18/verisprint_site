(function () {
  "use strict";

  document.documentElement.classList.add("js");

  const STORAGE_KEY = "verisprint.cart.v1";
  const moneyFormatter = new Intl.NumberFormat("pl-PL", {
    style: "currency",
    currency: "PLN",
    maximumFractionDigits: 0
  });
  const DELIVERY_PRICES = {
    "Paczkomat InPost": 16,
    "Kurier InPost": 18,
    "DHL": 19,
    "DPD": 18
  };
  const HERO_SLIDES = [
    {
      eyebrow: "Veris Print / nadruk DTF",
      title: "Odzież z nadrukiem DTF dla firm, eventów i marek",
      copy: "Wybierz produkt, kolor, rozmiar i miejsce nadruku. Prześlij projekt od razu przy konfiguracji albo poproś o wycenę większego nakładu przed płatnością.",
      image: "assets/hero1.jpg",
      link: "#produkty",
      primary: { label: "Zobacz produkty", href: "#produkty" },
      secondary: { label: "Skonfiguruj koszulkę", href: "produkt.html?product=basic-129" }
    },
    {
      eyebrow: "Firmy i większe nakłady",
      title: "Odzież firmowa bez zgadywania kosztów",
      copy: "Koszulki, polary, bluzy, czapki i fartuchy kuchenne możesz zamówić od razu albo wysłać do wyceny przy większym nakładzie.",
      image: "assets/hero2.jpg",
      link: "informacje.html#dla-firm",
      primary: { label: "Oferta dla firm", href: "informacje.html#dla-firm" },
      secondary: { label: "Zobacz polary", href: "produkt.html?product=fleece-501" }
    },
    {
      eyebrow: "Dostawa i płatności",
      title: "Wygodny koszyk i jasne warunki dostawy",
      copy: "Paczkomaty InPost, kurierzy, płatności online i darmowa dostawa od 1000 zł są widoczne przed wysłaniem zamówienia.",
      image: "assets/hero3.jpg",
      link: "checkout.html",
      primary: { label: "Przejdź do checkoutu", href: "checkout.html" },
      secondary: { label: "Jak przygotować plik", href: "dtf.html" }
    }
  ];
  const HERO_INTERVAL_MS = 6200;

  let CATALOG = [];
  let apiOnline = false;

  const Api = {
    async getProducts() {
      const apiProducts = await this.tryJson("/api/products");
      if (apiProducts?.products) {
        apiOnline = true;
        return apiProducts.products;
      }
      const staticProducts = await this.tryJson("data/products.json");
      if (Array.isArray(staticProducts)) return staticProducts;
      return [];
    },
    async uploadFiles(files) {
      if (!files || !files.length) return [];
      if (!apiOnline) throw new Error("Przesłanie pliku wymaga połączenia z systemem zamówień.");
      const formData = new FormData();
      [...files].forEach((file) => formData.append("files", file));
      const response = await fetch("/api/uploads", { method: "POST", body: formData });
      if (!response.ok) throw new Error(await readApiError(response));
      const data = await response.json();
      return data.files || [];
    },
    async createOrder(payload) {
      if (!apiOnline) throw new Error("Finalne wysłanie zamówienia wymaga połączenia z systemem zamówień.");
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error(await readApiError(response));
      return response.json();
    },
    async sendContact(payload) {
      if (!apiOnline) throw new Error("Wysłanie formularza wymaga połączenia z systemem zgłoszeń.");
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error(await readApiError(response));
      return response.json();
    },
    async tryJson(url) {
      try {
        const response = await fetch(url, { headers: { Accept: "application/json" } });
        if (!response.ok) return null;
        return response.json();
      } catch (_error) {
        return null;
      }
    }
  };

  const Pricing = {
    getUnitPrice(product, quantity) {
      const qty = Math.max(1, Number(quantity) || 1);
      return product.tiers.reduce((best, tier) => (qty >= tier.min ? tier : best), product.tiers[0]).price;
    },
    lineTotal(item) {
      const product = getProduct(item.productId);
      const unitPrice = product ? this.getUnitPrice(product, item.quantity) : item.unitPrice || 0;
      return unitPrice * item.quantity;
    },
    cartTotal(items) {
      return items.reduce((sum, item) => sum + this.lineTotal(item), 0);
    }
  };

  const CartStore = {
    read() {
      try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch (_error) {
        return [];
      }
    },
    write(items) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      document.dispatchEvent(new CustomEvent("verisprint:cart-change"));
    },
    add(item) {
      const items = this.read();
      const key = itemKey(item);
      const existing = items.find((entry) => itemKey(entry) === key);
      if (existing) {
        existing.quantity += item.quantity;
        existing.requiresQuote = existing.requiresQuote || item.requiresQuote;
      } else {
        items.push({ ...item, id: cryptoId() });
      }
      this.write(items);
    },
    updateQty(id, quantity) {
      const next = this.read()
        .map((item) => (item.id === id ? { ...item, quantity: Math.max(1, Number(quantity) || 1) } : item))
        .filter((item) => item.quantity > 0);
      this.write(next);
    },
    remove(id) {
      this.write(this.read().filter((item) => item.id !== id));
    },
    clear() {
      this.write([]);
    }
  };

  const Checkout = {
    validate(form) {
      const invalid = [];
      form.querySelectorAll("[required]").forEach((field) => {
        const wrapper = field.closest(".field") || field.closest(".check");
        wrapper?.classList.remove("field--invalid");
        wrapper?.classList.remove("check--invalid");
        const emptyValue = field.type === "checkbox" ? !field.checked : !field.value.trim();
        const invalidValue = field.type === "email" && !field.checkValidity();
        if (emptyValue || invalidValue) {
          wrapper?.classList.add("field--invalid");
          wrapper?.classList.add("check--invalid");
          invalid.push(field);
        }
      });
      if (invalid[0]) {
        invalid[0].focus();
        return false;
      }
      return true;
    }
  };

  window.CartStore = CartStore;
  window.Pricing = Pricing;
  window.Checkout = Checkout;

  document.addEventListener("DOMContentLoaded", async () => {
    injectSharedUi();
    initHeader();
    initRevealEffects();
    CATALOG = await Api.getProducts();
    window.CATALOG = CATALOG;
    updateServiceIndicators();
    initAnnouncementTicker();
    initHeroCarousel();
    initCatalog();
    initProductPage();
    initCheckoutPage();
    initContactForm();
    initProcessSteps();
    initFaqAccordions();
    initCounters();
    initContactPrompts();
    renderCart();
  });

  document.addEventListener("verisprint:cart-change", renderCart);

  function getProduct(id) {
    return CATALOG.find((product) => product.id === id) || CATALOG[0] || null;
  }

  function formatMoney(value) {
    return moneyFormatter.format(value || 0).replace(",00", "");
  }

  function cryptoId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `item-${Date.now()}-${Math.round(Math.random() * 10000)}`;
  }

  function itemKey(item) {
    return [item.productId, item.color, item.size, item.printArea, item.notes || "", item.file?.name || item.file?.originalName || ""].join("|");
  }

  function logoForColor(color) {
    return color?.logo === "dark" ? "assets/verisprint-logo.png" : "assets/verisprint-logo-white.png";
  }

  async function readApiError(response) {
    try {
      const data = await response.json();
      return data.error || response.statusText;
    } catch (_error) {
      return response.statusText;
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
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

  function updateServiceIndicators() {
    document.querySelectorAll("[data-service-status]").forEach((node) => {
      node.textContent = apiOnline ? "Katalog online" : "Katalog dostępny w trybie statycznym";
      node.classList.toggle("is-online", apiOnline);
    });
  }

  function initRevealEffects() {
    const elements = [...document.querySelectorAll("[data-reveal]")];
    if (!elements.length) return;

    if (!("IntersectionObserver" in window)) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.12 });

    elements.forEach((element, index) => {
      element.style.setProperty("--reveal-delay", `${Math.min(index % 4, 3) * 70}ms`);
      observer.observe(element);
    });
  }

  function initProcessSteps() {
    document.querySelectorAll(".process-step__toggle").forEach((button) => {
      const card = button.closest(".process-step");
      const title = card?.querySelector("h3");
      const copy = card?.querySelector("p");
      const detail = card?.querySelector(".process-step__detail");
      if (!card || !title || !copy || !detail) return;

      const defaultTitle = title.textContent;
      const defaultCopy = copy.textContent;
      const defaultLabel = button.textContent;
      const detailTitle = defaultLabel;
      const detailCopy = detail.textContent.trim();
      detail.hidden = true;

      button.addEventListener("click", () => {
        const isOpen = button.getAttribute("aria-expanded") === "true";
        card.classList.add("is-changing");
        window.setTimeout(() => card.classList.remove("is-changing"), 180);

        if (isOpen) {
          title.textContent = defaultTitle;
          copy.textContent = defaultCopy;
          button.textContent = defaultLabel;
          button.setAttribute("aria-expanded", "false");
          card.classList.remove("is-expanded");
          return;
        }

        title.textContent = detailTitle;
        copy.textContent = detailCopy;
        button.textContent = "Wróć do kroku";
        button.setAttribute("aria-expanded", "true");
        card.classList.add("is-expanded");
      });
    });
  }

  function initFaqAccordions() {
    document.querySelectorAll("[data-faq-accordion]").forEach((grid) => {
      const items = [...grid.querySelectorAll(".faq-item")];
      const setItemState = (item, isOpen) => {
        const button = item.querySelector(".faq-item__summary");
        const panel = item.querySelector(".faq-item__panel");
        item.classList.toggle("is-open", isOpen);
        button?.setAttribute("aria-expanded", String(isOpen));
        panel?.setAttribute("aria-hidden", String(!isOpen));
      };

      items.forEach((item) => {
        const button = item.querySelector(".faq-item__summary");
        if (!button) return;
        setItemState(item, item.classList.contains("is-open"));

        button.addEventListener("click", () => {
          const shouldOpen = !item.classList.contains("is-open");
          items.forEach((entry) => {
            if (entry !== item) setItemState(entry, false);
          });
          setItemState(item, shouldOpen);
        });
      });
    });
  }

  function initCounters() {
    const counters = [...document.querySelectorAll("[data-counter]")];
    if (!counters.length) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finish = (counter) => {
      const target = Number(counter.dataset.counter) || 0;
      counter.textContent = `${target.toLocaleString("pl-PL")}${counter.dataset.counterSuffix || ""}`;
      counter.dataset.counted = "true";
    };

    if (reducedMotion || !("IntersectionObserver" in window)) {
      counters.forEach(finish);
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting || entry.target.dataset.counted === "true") return;
        const counter = entry.target;
        const target = Number(counter.dataset.counter) || 0;
        const suffix = counter.dataset.counterSuffix || "";
        const start = performance.now();
        const duration = 900;

        const tick = (now) => {
          const progress = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          const value = Math.round(target * eased);
          counter.textContent = `${value.toLocaleString("pl-PL")}${suffix}`;
          if (progress < 1) {
            requestAnimationFrame(tick);
          } else {
            finish(counter);
          }
        };

        requestAnimationFrame(tick);
        observer.unobserve(counter);
      });
    }, { threshold: 0.35 });

    counters.forEach((counter) => observer.observe(counter));
  }

  function initContactPrompts() {
    const buttons = [...document.querySelectorAll("[data-contact-prompt]")];
    const message = document.querySelector("#message");
    const type = document.querySelector("#type");
    if (!buttons.length || !message) return;

    buttons.forEach((button) => {
      button.addEventListener("click", () => {
        buttons.forEach((entry) => entry.classList.remove("is-active"));
        button.classList.add("is-active");
        message.value = button.dataset.contactPrompt || "";
        if (type && [...type.options].some((option) => option.value === "Wycena dla firmy" || option.textContent === "Wycena dla firmy")) {
          type.value = "Wycena dla firmy";
        }
        message.focus();
      });
    });
  }

  function initAnnouncementTicker() {
    const bars = [...document.querySelectorAll(".announcement")];
    bars.forEach((bar) => {
      const inner = bar.querySelector(".announcement__inner");
      const messages = inner ? [...inner.children].filter((node) => node.matches("span")) : [];
      if (messages.length < 2) return;

      let active = 0;
      let timer = null;
      let paused = false;
      const interval = Number(bar.dataset.announcementInterval) || 4200;

      bar.classList.add("announcement--ticker");
      inner.setAttribute("aria-live", "polite");
      inner.setAttribute("aria-atomic", "true");
      messages.forEach((message, index) => {
        message.classList.toggle("is-active", index === active);
        message.setAttribute("aria-hidden", index === active ? "false" : "true");
      });

      const show = (index) => {
        active = (index + messages.length) % messages.length;
        messages.forEach((message, messageIndex) => {
          const selected = messageIndex === active;
          message.classList.toggle("is-active", selected);
          message.setAttribute("aria-hidden", selected ? "false" : "true");
        });
      };

      const start = () => {
        stop();
        if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        timer = window.setInterval(() => show(active + 1), interval);
      };

      const stop = () => {
        if (timer) window.clearInterval(timer);
        timer = null;
      };

      bar.addEventListener("mouseenter", () => {
        paused = true;
        stop();
      });
      bar.addEventListener("mouseleave", () => {
        paused = false;
        start();
      });
      bar.addEventListener("focusin", () => {
        paused = true;
        stop();
      });
      bar.addEventListener("focusout", () => {
        paused = false;
        start();
      });

      start();
    });
  }

  function initHeroCarousel() {
    const root = document.querySelector("[data-hero-carousel]");
    if (!root) return;

    const media = root.querySelector("[data-hero-media]");
    const link = root.querySelector("[data-hero-link]");
    const eyebrow = root.querySelector("[data-hero-eyebrow]");
    const title = root.querySelector("[data-hero-title]");
    const copy = root.querySelector("[data-hero-copy]");
    const primary = root.querySelector("[data-hero-primary]");
    const secondary = root.querySelector("[data-hero-secondary]");
    const dots = root.querySelector("[data-hero-dots]");
    const prev = root.querySelector("[data-hero-prev]");
    const next = root.querySelector("[data-hero-next]");
    const toggle = root.querySelector("[data-hero-toggle]");
    const counter = root.querySelector("[data-hero-counter]");
    const progress = root.querySelector("[data-hero-progress]");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let active = 0;
    let timer = null;
    let paused = false;
    let pointerStartX = 0;

    dots.innerHTML = HERO_SLIDES.map((slide, index) => `
      <button type="button" role="tab" aria-selected="${index === 0 ? "true" : "false"}" aria-label="Pokaż slajd: ${slide.title}" data-hero-slide="${index}"></button>
    `).join("");

    dots.querySelectorAll("[data-hero-slide]").forEach((button) => {
      button.addEventListener("click", () => {
        goTo(Number(button.dataset.heroSlide));
      });
    });

    prev?.addEventListener("click", () => goTo(active - 1));
    next?.addEventListener("click", () => goTo(active + 1));
    toggle?.addEventListener("click", () => {
      paused = !paused;
      toggle.setAttribute("aria-pressed", paused ? "true" : "false");
      toggle.setAttribute("aria-label", paused ? "Wznów slider" : "Wstrzymaj slider");
      toggle.textContent = paused ? "Start" : "Pauza";
      root.classList.toggle("is-paused", paused);
      paused ? stopTimer() : startTimer();
    });

    root.addEventListener("pointerdown", (event) => {
      pointerStartX = event.clientX;
    });
    root.addEventListener("pointerup", (event) => {
      if (!pointerStartX) return;
      const delta = event.clientX - pointerStartX;
      pointerStartX = 0;
      if (Math.abs(delta) < 48) return;
      goTo(delta < 0 ? active + 1 : active - 1);
    });
    root.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(active - 1);
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goTo(active + 1);
      }
    });

    root.addEventListener("mouseenter", () => {
      root.classList.add("is-hover-paused");
      stopTimer();
    });
    root.addEventListener("mouseleave", () => {
      root.classList.remove("is-hover-paused");
      startTimer();
    });
    root.addEventListener("focusin", () => {
      root.classList.add("is-hover-paused");
      stopTimer();
    });
    root.addEventListener("focusout", () => {
      root.classList.remove("is-hover-paused");
      startTimer();
    });

    setSlide(0);
    startTimer();

    function goTo(index) {
      setSlide(index);
      startTimer();
    }

    function setSlide(index) {
      active = (index + HERO_SLIDES.length) % HERO_SLIDES.length;
      const slide = HERO_SLIDES[active];
      root.classList.remove("is-changing");
      void root.offsetWidth;
      root.classList.add("is-changing");
      media.style.setProperty("--hero-image", `url("${slide.image}")`);
      link.href = slide.link;
      link.setAttribute("aria-label", slide.title);
      eyebrow.textContent = slide.eyebrow;
      title.textContent = slide.title;
      copy.textContent = slide.copy;
      primary.href = slide.primary.href;
      primary.textContent = slide.primary.label;
      secondary.href = slide.secondary.href;
      secondary.textContent = slide.secondary.label;
      if (counter) counter.textContent = `${String(active + 1).padStart(2, "0")} / ${String(HERO_SLIDES.length).padStart(2, "0")}`;
      dots.querySelectorAll("[data-hero-slide]").forEach((button, buttonIndex) => {
        const selected = buttonIndex === active;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-selected", selected ? "true" : "false");
        button.tabIndex = selected ? 0 : -1;
      });
      window.clearTimeout(setSlide.transitionTimer);
      setSlide.transitionTimer = window.setTimeout(() => root.classList.remove("is-changing"), 260);
    }

    function startTimer() {
      stopTimer();
      if (reducedMotion || paused || HERO_SLIDES.length < 2 || root.classList.contains("is-hover-paused")) return;
      restartProgress();
      timer = window.setTimeout(() => {
        setSlide(active + 1);
        startTimer();
      }, HERO_INTERVAL_MS);
    }

    function stopTimer() {
      if (timer) window.clearTimeout(timer);
      timer = null;
      stopProgress();
    }

    function restartProgress() {
      if (!progress) return;
      progress.style.animation = "none";
      void progress.offsetWidth;
      progress.style.animation = `heroProgress ${HERO_INTERVAL_MS}ms linear forwards`;
    }

    function stopProgress() {
      if (!progress) return;
      progress.style.animation = "none";
    }
  }

  function injectSharedUi() {
    if (!document.getElementById("cartDrawer")) {
      document.body.insertAdjacentHTML("beforeend", `
        <div class="cart-shell" id="cartDrawer" aria-hidden="true">
          <button class="cart-backdrop" type="button" aria-label="Zamknij koszyk" data-cart-close></button>
          <aside class="cart-panel" role="dialog" aria-modal="true" aria-labelledby="cartTitle">
            <div class="cart-panel__head">
              <div>
                <p class="eyebrow">Koszyk</p>
                <h2 id="cartTitle">Twoje zamówienie</h2>
              </div>
              <button class="icon-btn" type="button" aria-label="Zamknij koszyk" data-cart-close>×</button>
            </div>
            <div class="cart-panel__body" data-cart-items></div>
            <div class="cart-panel__foot">
              <div class="cart-total"><span>Razem</span><strong data-cart-total>0 zł</strong></div>
              <p data-cart-note>Kwoty są orientacyjne do czasu potwierdzenia projektu.</p>
              <a class="btn btn--primary btn--wide" href="checkout.html" data-cart-checkout>Przejdź do checkoutu</a>
            </div>
          </aside>
        </div>
      `);
    }
    if (!document.getElementById("toast")) {
      document.body.insertAdjacentHTML("beforeend", `<div class="toast" id="toast" role="status" aria-live="polite"></div>`);
    }
  }

  function initHeader() {
    document.querySelectorAll("[data-cart-open]").forEach((button) => button.addEventListener("click", openCart));
    document.querySelectorAll("[data-cart-close]").forEach((button) => button.addEventListener("click", closeCart));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeCart();
    });
  }

  function openCart() {
    const drawer = document.getElementById("cartDrawer");
    drawer?.classList.add("is-open");
    drawer?.setAttribute("aria-hidden", "false");
    document.body.classList.add("has-open-drawer");
  }

  function closeCart() {
    const drawer = document.getElementById("cartDrawer");
    drawer?.classList.remove("is-open");
    drawer?.setAttribute("aria-hidden", "true");
    document.body.classList.remove("has-open-drawer");
  }

  function renderCart() {
    const items = CartStore.read();
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    document.querySelectorAll("[data-cart-count]").forEach((node) => {
      node.textContent = String(count);
      node.hidden = count === 0;
    });

    const list = document.querySelector("[data-cart-items]");
    if (!list) return;

    if (!items.length) {
      list.innerHTML = `
        <div class="empty-state">
          <strong>Koszyk jest pusty</strong>
          <span>Dodaj produkt z katalogu albo skonfiguruj nadruk na stronie produktu.</span>
        </div>
      `;
    } else {
      list.innerHTML = items.map((item) => {
        const product = getProduct(item.productId);
        if (!product) return "";
        const unit = Pricing.getUnitPrice(product, item.quantity);
        const fileName = item.file?.name || item.file?.originalName || "";
        const details = `${item.colorLabel}, ${item.size}${item.printAreaLabel ? ` / ${item.printAreaLabel}` : ""}${fileName ? ` / plik: ${fileName}` : ""}`;
        return `
          <article class="cart-item">
            <img src="${escapeAttr(product.image)}" alt="">
            <div class="cart-item__info">
              <strong>${escapeHtml(product.name)}</strong>
              <span>${escapeHtml(details)}</span>
              <small>${item.requiresQuote ? "Wymaga wyceny przed płatnością" : `${formatMoney(unit)} / szt.`}</small>
              <div class="cart-item__actions">
                <button type="button" data-cart-qty="${escapeAttr(item.id)}" data-dir="-1" aria-label="Zmniejsz ilość">−</button>
                <b>${escapeHtml(item.quantity)}</b>
                <button type="button" data-cart-qty="${escapeAttr(item.id)}" data-dir="1" aria-label="Zwiększ ilość">+</button>
                <button type="button" data-cart-remove="${escapeAttr(item.id)}">Usuń</button>
              </div>
            </div>
          </article>
        `;
      }).join("");
    }

    list.querySelectorAll("[data-cart-qty]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = CartStore.read().find((entry) => entry.id === button.dataset.cartQty);
        if (!item) return;
        CartStore.updateQty(item.id, item.quantity + Number(button.dataset.dir));
      });
    });
    list.querySelectorAll("[data-cart-remove]").forEach((button) => {
      button.addEventListener("click", () => CartStore.remove(button.dataset.cartRemove));
    });

    const total = Pricing.cartTotal(items);
    const requiresQuote = items.some((item) => item.requiresQuote);
    document.querySelectorAll("[data-cart-total]").forEach((node) => {
      node.textContent = requiresQuote ? `${formatMoney(total)} + wycena` : formatMoney(total);
    });
    document.querySelectorAll("[data-cart-note]").forEach((node) => {
      node.textContent = requiresQuote
        ? "Część pozycji wymaga weryfikacji pliku, miejsca nadruku lub nakładu."
        : "Standardowe zamówienie może przejść do płatności po potwierdzeniu koszyka.";
    });
    document.querySelectorAll("[data-cart-checkout]").forEach((link) => {
      link.classList.toggle("is-disabled", items.length === 0);
    });
  }

  function showToast(message, type = "success") {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.dataset.type = type;
    toast.classList.add("is-visible");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }

  function initCatalog() {
    const grid = document.querySelector("[data-catalog-grid]");
    if (!grid) return;

    if (!CATALOG.length) {
      grid.innerHTML = `
        <div class="empty-state empty-state--wide">
          <strong>Nie udało się pobrać produktów</strong>
          <span>Odśwież stronę albo sprawdź, czy plik katalogu jest dostępny.</span>
        </div>
      `;
      document.querySelector("[data-catalog-count]").textContent = "Brak danych produktów";
      return;
    }

    const categoryInputs = [...document.querySelectorAll("[data-filter-category]")];
    const colorButtons = [...document.querySelectorAll("[data-filter-color]")];
    const priceInputs = [...document.querySelectorAll("[data-price-filter]")];
    const sortSelect = document.querySelector("[data-sort]");
    const searchInput = document.querySelector("[data-search]");
    const activeFilters = document.querySelector("[data-active-filters]");
    const activeFilterCount = document.querySelector("[data-active-filter-count]");
    const catalogCount = document.querySelector("[data-catalog-count]");
    const clearFilters = document.querySelector("[data-clear-filters]");
    const allCategories = categoryInputs.map((input) => input.value);
    const state = { categories: new Set(), color: "", min: "", max: "", sort: "recommended", search: "" };

    categoryInputs.forEach((input) => {
      if (input.checked) state.categories.add(input.value);
      input.addEventListener("change", () => {
        input.checked ? state.categories.add(input.value) : state.categories.delete(input.value);
        render();
      });
    });
    colorButtons.forEach((button) => {
      button.addEventListener("click", () => {
        state.color = state.color === button.dataset.filterColor ? "" : button.dataset.filterColor;
        render();
      });
    });
    priceInputs.forEach((input) => {
      input.addEventListener("input", () => {
        state[input.dataset.priceFilter] = input.value;
        render();
      });
    });
    sortSelect?.addEventListener("change", (event) => {
      state.sort = event.target.value;
      render();
    });
    searchInput?.addEventListener("input", (event) => {
      state.search = event.target.value;
      render();
    });
    clearFilters?.addEventListener("click", () => {
      state.categories = new Set(allCategories);
      state.color = "";
      state.min = "";
      state.max = "";
      state.search = "";
      state.sort = "recommended";
      categoryInputs.forEach((input) => {
        input.checked = true;
      });
      priceInputs.forEach((input) => {
        input.value = "";
      });
      if (searchInput) searchInput.value = "";
      if (sortSelect) sortSelect.value = "recommended";
      document.querySelectorAll("[data-nav-category], .category-nav a").forEach((link) => {
        link.classList.remove("is-active");
        link.removeAttribute("aria-current");
      });
      render();
    });

    render();

    function render() {
      let variants = CATALOG.flatMap((product) => product.colors.map((color) => ({ product, color }))).filter(({ product, color }) => {
        const categoryMatch = !state.categories.size || state.categories.has(product.category);
        const colorMatch = !state.color || color.name === state.color;
        const minPrice = state.min ? Number(state.min) : 0;
        const maxPrice = state.max ? Number(state.max) : Infinity;
        const price = Pricing.getUnitPrice(product, 1);
        const search = state.search.trim().toLocaleLowerCase("pl");
        const haystack = [
          product.name,
          product.category,
          product.short,
          product.meta,
          color.name,
          color.label
        ].join(" ").toLocaleLowerCase("pl");
        const searchMatch = !search || haystack.includes(search);
        return categoryMatch && colorMatch && price >= minPrice && price <= maxPrice && searchMatch;
      });

      variants = variants.sort((a, b) => {
        if (state.sort === "price-asc") return Pricing.getUnitPrice(a.product, 1) - Pricing.getUnitPrice(b.product, 1);
        if (state.sort === "price-desc") return Pricing.getUnitPrice(b.product, 1) - Pricing.getUnitPrice(a.product, 1);
        if (state.sort === "name") return `${a.product.name} ${a.color.label}`.localeCompare(`${b.product.name} ${b.color.label}`, "pl");
        return CATALOG.indexOf(a.product) - CATALOG.indexOf(b.product) || a.product.colors.indexOf(a.color) - b.product.colors.indexOf(b.color);
      });

      const allVariantCount = CATALOG.reduce((sum, product) => sum + product.colors.length, 0);
      if (catalogCount) catalogCount.textContent = `Wyświetlono ${variants.length} z ${allVariantCount} wariantów`;
      renderFilterSummary();
      grid.innerHTML = variants.length ? variants.map(({ product, color }) => productCard(product, color)).join("") : `
        <div class="empty-state empty-state--wide"><strong>Brak wyników</strong><span>Zmień filtry, wyszukiwaną frazę albo zakres ceny.</span></div>
      `;
      document.dispatchEvent(new CustomEvent("verisprint:catalog-render"));

      grid.querySelectorAll("[data-add-product]").forEach((button) => {
        button.addEventListener("click", () => {
          const product = getProduct(button.dataset.addProduct);
          const color = product.colors.find((entry) => entry.name === button.dataset.addColor) || product.colors[0];
          addProductToCart(product, {
            color,
            size: product.sizes[0],
            printArea: product.printAreas?.[0],
            quantity: 1,
            notes: "",
            file: null
          });
          showToast("Dodano produkt do koszyka.");
        });
      });
    }

    function renderFilterSummary() {
      colorButtons.forEach((button) => {
        button.classList.toggle("is-active", button.dataset.filterColor === state.color);
      });

      const chips = [];
      const categoriesAreFiltered = state.categories.size !== allCategories.length;
      if (categoriesAreFiltered) {
        chips.push(`${state.categories.size || 0} kategorii`);
      }
      if (state.color) {
        chips.push(`kolor: ${state.color}`);
      }
      if (state.min || state.max) {
        chips.push(`cena: ${state.min || "0"}-${state.max || "∞"} zł`);
      }
      if (state.search.trim()) {
        chips.push(`szukaj: ${state.search.trim()}`);
      }

      if (activeFilterCount) {
        activeFilterCount.textContent = chips.length ? `${chips.length} aktywne` : "Wszystkie";
      }
      if (!activeFilters) return;
      activeFilters.innerHTML = chips.length
        ? chips.map((chip) => `<span>${escapeHtml(chip)}</span>`).join("")
        : `<span>Brak aktywnych filtrów</span>`;
    }
  }

  function productCard(product, selectedColor = product.colors[0]) {
    const price = Pricing.getUnitPrice(product, 1);
    const href = `produkt.html?product=${encodeURIComponent(product.id)}&color=${encodeURIComponent(selectedColor.name)}`;
    return `
      <article class="product-card" data-product-card="${escapeAttr(product.id)}" data-product-color="${escapeAttr(selectedColor.name)}">
        <a class="product-card__media" href="${escapeAttr(href)}" aria-label="Zobacz ${escapeAttr(product.name)} - ${escapeAttr(selectedColor.label)}">
          ${product.badge ? `<span class="badge">${escapeHtml(product.badge)}</span>` : ""}
          <img src="${escapeAttr(product.image)}" alt="${escapeAttr(product.name)}">
          <span class="color-badge" style="--swatch:${escapeAttr(selectedColor.hex)}">${escapeHtml(selectedColor.label)}</span>
        </a>
        <div class="product-card__body">
          <div>
            <p>${escapeHtml(product.category)}</p>
            <h3><a href="${escapeAttr(href)}">${escapeHtml(product.name)} - ${escapeHtml(selectedColor.label)}</a></h3>
            <span>${escapeHtml(product.meta)}</span>
          </div>
          <div class="product-card__bottom">
            <strong>od ${formatMoney(price)}</strong>
            <div class="swatches" aria-label="Dostępne kolory tego modelu">
              ${product.colors.slice(0, 5).map((color) => `<a class="swatch${color.name === selectedColor.name ? " is-active" : ""}" href="produkt.html?product=${encodeURIComponent(product.id)}&color=${encodeURIComponent(color.name)}" style="--swatch:${escapeAttr(color.hex)}" title="${escapeAttr(color.label)}" aria-label="${escapeAttr(product.name)} - ${escapeAttr(color.label)}"></a>`).join("")}
            </div>
          </div>
          <div class="product-card__actions">
            <a class="btn btn--outline" href="${escapeAttr(href)}">Konfiguruj</a>
            <button class="btn btn--dark" type="button" data-add-product="${escapeAttr(product.id)}" data-add-color="${escapeAttr(selectedColor.name)}">Dodaj</button>
          </div>
        </div>
      </article>
    `;
  }

  function initProductPage() {
    const root = document.querySelector("[data-product-page]");
    if (!root) return;

    const params = new URLSearchParams(window.location.search);
    const product = getProduct(params.get("product") || root.dataset.productId || "basic-129");
    if (!product) {
      root.innerHTML = `<section class="section"><div class="container empty-state"><strong>Nie udało się pobrać produktu</strong><span>Odśwież stronę albo wróć do katalogu.</span></div></section>`;
      return;
    }

    const requestedColor = params.get("color");
    const initialColorIndex = Math.max(0, product.colors.findIndex((color) => color.name === requestedColor));
    const state = {
      color: product.colors[initialColorIndex],
      size: product.sizes[0],
      printArea: product.printAreas?.[0] || null,
      quantity: 1,
      file: null,
      uploadedFiles: [],
      printPreviewUrl: ""
    };

    root.querySelector("[data-product-category]").textContent = product.category;
    root.querySelectorAll("[data-product-title]").forEach((node) => {
      node.textContent = product.name;
    });
    root.querySelector("[data-product-description]").textContent = product.description;
    root.querySelector("[data-product-meta]").textContent = product.meta;
    root.querySelector("[data-product-image]").src = product.image;
    root.querySelector("[data-product-image]").alt = product.name;
    root.querySelector("[data-product-badge]").textContent = product.badge || "Produkt";
    document.title = `${product.name} - Veris Print`;

    const colorWrap = root.querySelector("[data-product-colors]");
    colorWrap.innerHTML = product.colors.map((color, index) => `
      <button class="large-swatch${index === initialColorIndex ? " is-active" : ""}" type="button" style="--swatch:${escapeAttr(color.hex)}" data-color="${escapeAttr(color.name)}" aria-label="${escapeAttr(color.label)}"></button>
    `).join("");

    const sizeWrap = root.querySelector("[data-product-sizes]");
    sizeWrap.innerHTML = product.sizes.map((size, index) => `
      <button class="size-btn${index === 0 ? " is-active" : ""}" type="button" data-size="${escapeAttr(size)}">${escapeHtml(size)}</button>
    `).join("");

    const areaWrap = root.querySelector("[data-print-areas]");
    if (areaWrap) {
      areaWrap.innerHTML = (product.printAreas || []).map((area, index) => `
        <button class="choice-chip${index === 0 ? " is-active" : ""}" type="button" data-print-area="${escapeAttr(area.id)}">
          <strong>${escapeHtml(area.label)}</strong><span>${escapeHtml(area.maxSize)}</span>
        </button>
      `).join("");
    }

    root.querySelector("[data-price-table]").innerHTML = product.tiers.map((tier, index) => {
      const next = product.tiers[index + 1];
      const label = next ? `${tier.min}-${next.min - 1} szt.` : `${tier.min}+ szt.`;
      return `<tr><td>${escapeHtml(label)}</td><td>${formatMoney(tier.price)} / szt.</td></tr>`;
    }).join("");

    const sizeTable = root.querySelector("[data-size-table]");
    if (sizeTable) {
      sizeTable.innerHTML = (product.sizeTable || []).map((row) => `<tr><td>${escapeHtml(row.size)}</td><td>${escapeHtml(row.width)}</td><td>${escapeHtml(row.height)}</td></tr>`).join("");
    }
    const requirements = root.querySelector("[data-file-requirements]");
    if (requirements) {
      requirements.innerHTML = (product.fileRequirements || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("");
    }
    root.querySelectorAll("[data-product-weight]").forEach((node) => node.textContent = product.weight || "Informacja dostępna przy wycenie");
    root.querySelectorAll("[data-product-composition]").forEach((node) => node.textContent = product.composition || "Informacja dostępna przy wycenie");
    root.querySelectorAll("[data-product-care]").forEach((node) => node.textContent = product.care || "Standardowa pielęgnacja odzieży z nadrukiem.");

    colorWrap.addEventListener("click", (event) => {
      const button = event.target.closest("[data-color]");
      if (!button) return;
      state.color = product.colors.find((color) => color.name === button.dataset.color);
      colorWrap.querySelectorAll(".large-swatch").forEach((node) => node.classList.toggle("is-active", node === button));
      updateProductSummary();
    });

    sizeWrap.addEventListener("click", (event) => {
      const button = event.target.closest("[data-size]");
      if (!button) return;
      state.size = button.dataset.size;
      sizeWrap.querySelectorAll(".size-btn").forEach((node) => node.classList.toggle("is-active", node === button));
      updateProductSummary();
    });

    areaWrap?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-print-area]");
      if (!button) return;
      state.printArea = product.printAreas.find((area) => area.id === button.dataset.printArea);
      areaWrap.querySelectorAll(".choice-chip").forEach((node) => node.classList.toggle("is-active", node === button));
      updateProductSummary();
    });

    root.querySelector("[data-qty-minus]").addEventListener("click", () => {
      state.quantity = Math.max(1, state.quantity - 1);
      updateProductSummary();
    });
    root.querySelector("[data-qty-plus]").addEventListener("click", () => {
      state.quantity += 1;
      updateProductSummary();
    });
    root.querySelector("[data-product-qty]").addEventListener("input", (event) => {
      state.quantity = Math.max(1, Number(event.target.value) || 1);
      updateProductSummary();
    });
    root.querySelector("[data-product-notes]").addEventListener("input", updateProductSummary);

    const upload = root.querySelector("[data-upload-input]");
    const uploadBox = root.querySelector("[data-upload-box]");
    upload.addEventListener("change", () => setFile(upload.files?.[0] || null));
    ["dragenter", "dragover"].forEach((type) => {
      uploadBox.addEventListener(type, (event) => {
        event.preventDefault();
        uploadBox.classList.add("is-dragging");
      });
    });
    ["dragleave", "drop"].forEach((type) => {
      uploadBox.addEventListener(type, (event) => {
        event.preventDefault();
        uploadBox.classList.remove("is-dragging");
      });
    });
    uploadBox.addEventListener("drop", (event) => {
      const file = event.dataTransfer.files?.[0];
      if (file) setFile(file);
    });

    root.querySelector("[data-add-configured]").addEventListener("click", async () => {
      const notes = root.querySelector("[data-product-notes]").value.trim();
      const button = root.querySelector("[data-add-configured]");
      button.disabled = true;
      button.textContent = "Dodawanie...";
      try {
        if (state.file && apiOnline && !state.uploadedFiles.length) {
          state.uploadedFiles = await Api.uploadFiles([state.file.raw]);
        }
        addProductToCart(product, {
          color: state.color,
          size: state.size,
          printArea: state.printArea,
          quantity: state.quantity,
          notes,
          file: state.uploadedFiles[0] || state.file
        });
        showToast(apiOnline ? "Konfiguracja dodana, plik dołączony do zamówienia." : "Konfiguracja dodana lokalnie. Plik zostanie dołączony po połączeniu z systemem zamówień.");
        openCart();
      } catch (error) {
        showToast(error.message, "error");
      } finally {
        button.disabled = false;
        button.textContent = "Dodaj konfigurację do koszyka";
      }
    });

    const related = document.querySelector("[data-related-grid]");
    if (related) {
      related.innerHTML = CATALOG.filter((entry) => entry.id !== product.id).slice(0, 3).map((entry) => productCard(entry)).join("");
      related.querySelectorAll("[data-add-product]").forEach((button) => {
        button.addEventListener("click", () => {
          const relatedProduct = getProduct(button.dataset.addProduct);
          const color = relatedProduct.colors.find((entry) => entry.name === button.dataset.addColor) || relatedProduct.colors[0];
          addProductToCart(relatedProduct, {
            color,
            size: relatedProduct.sizes[0],
            printArea: relatedProduct.printAreas?.[0],
            quantity: 1,
            notes: "",
            file: null
          });
          showToast("Dodano produkt do koszyka.");
        });
      });
    }

    updateProductSummary();

    function setFile(file) {
      state.uploadedFiles = [];
      state.file = file ? { raw: file, name: file.name, size: file.size, type: file.type || "plik" } : null;
      root.querySelector("[data-upload-name]").textContent = file ? `${file.name} (${Math.ceil(file.size / 1024)} KB)` : "PNG, JPG, PDF, SVG, AI lub inny plik produkcyjny";

      if (state.printPreviewUrl) URL.revokeObjectURL(state.printPreviewUrl);
      const preview = root.querySelector("[data-print-preview]");
      if (file && file.type.startsWith("image/")) {
        state.printPreviewUrl = URL.createObjectURL(file);
        preview.src = state.printPreviewUrl;
        preview.hidden = false;
      } else {
        state.printPreviewUrl = "";
        preview.hidden = true;
      }
      updateProductSummary();
    }

    function updateProductSummary() {
      const unit = Pricing.getUnitPrice(product, state.quantity);
      const total = unit * state.quantity;
      const requiresQuote = state.quantity >= product.quoteAt || Boolean(state.file || root.querySelector("[data-product-notes]").value.trim());
      root.querySelector("[data-selected-color]").textContent = state.color.label;
      root.querySelector("[data-selected-size]").textContent = state.size;
      root.querySelector("[data-selected-area]").textContent = state.printArea ? `${state.printArea.label} (${state.printArea.maxSize})` : "Standard";
      root.querySelector("[data-product-qty]").value = state.quantity;
      root.querySelector("[data-product-price]").textContent = `${formatMoney(unit)} / szt.`;
      root.querySelector("[data-product-total]").textContent = requiresQuote ? `${formatMoney(total)} + wycena` : formatMoney(total);
      root.querySelector("[data-quote-status]").textContent = requiresQuote
        ? "Ten koszyk przejdzie do weryfikacji i wyceny przed płatnością."
        : "Standardowe zamówienie może przejść do płatności po potwierdzeniu koszyka.";
      const garment = root.querySelector("[data-preview-garment]");
      garment.style.setProperty("--garment-color", state.color.hex);
      root.querySelector("[data-preview-logo]").src = logoForColor(state.color);
    }
  }

  function addProductToCart(product, options) {
    const quantity = Math.max(1, Number(options.quantity) || 1);
    const unitPrice = Pricing.getUnitPrice(product, quantity);
    CartStore.add({
      productId: product.id,
      productName: product.name,
      color: options.color.name,
      colorLabel: options.color.label,
      colorHex: options.color.hex,
      size: options.size,
      printArea: options.printArea?.id || "",
      printAreaLabel: options.printArea?.label || "",
      quantity,
      unitPrice,
      notes: options.notes || "",
      file: serializeFile(options.file),
      requiresQuote: quantity >= product.quoteAt || Boolean(options.file || options.notes)
    });
  }

  function serializeFile(file) {
    if (!file) return null;
    if (file.raw) return { name: file.name, size: file.size, type: file.type };
    return file;
  }

  function initCheckoutPage() {
    const page = document.querySelector("[data-checkout-page]");
    if (!page) return;

    const summary = page.querySelector("[data-checkout-summary]");
    const form = page.querySelector("[data-checkout-form]");
    const confirmation = page.querySelector("[data-confirmation]");
    renderCheckoutSummary();

    document.querySelectorAll("[name='payment']").forEach((input) => input.addEventListener("change", updatePaymentCopy));
    document.querySelectorAll("[name='delivery']").forEach((input) => input.addEventListener("change", renderCheckoutSummary));
    updatePaymentCopy();

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const items = CartStore.read();
      if (!items.length) {
        showToast("Koszyk jest pusty.", "error");
        return;
      }
      if (!Checkout.validate(form)) {
        showToast("Uzupełnij wymagane pola checkoutu.", "error");
        return;
      }
      const submit = form.querySelector("[type='submit']");
      submit.disabled = true;
      submit.textContent = "Zapisywanie...";
      try {
        const customer = {
          name: form.querySelector("#checkoutName").value.trim(),
          email: form.querySelector("#checkoutEmail").value.trim(),
          phone: form.querySelector("#checkoutPhone").value.trim(),
          company: form.querySelector("#checkoutCompany").value.trim()
        };
        const deliveryMethod = getSelectedDeliveryMethod();
        const subtotal = Pricing.cartTotal(items);
        const deliveryPrice = subtotal >= 1000 ? 0 : DELIVERY_PRICES[deliveryMethod] ?? 18;
        const delivery = {
          method: deliveryMethod,
          price: deliveryPrice,
          freeShipping: subtotal >= 1000,
          address: form.querySelector("#checkoutAddress").value.trim()
        };
        const paymentMethod = form.querySelector("[name='payment']:checked")?.value || "Proforma";
        const payload = {
          customer,
          items,
          files: items.map((item) => item.file).filter(Boolean),
          delivery,
          paymentMethod,
          totals: { delivery: deliveryPrice },
          notes: form.querySelector("#checkoutNotes")?.value || ""
        };
        const response = await Api.createOrder(payload);
        const order = response.order;
        confirmation.innerHTML = confirmationTemplate(order, items, paymentMethod);
        confirmation.hidden = false;
        form.hidden = true;
        CartStore.clear();
        renderCheckoutSummary();
        confirmation.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (error) {
        showToast(error.message, "error");
      } finally {
        submit.disabled = false;
        submit.textContent = "Złóż zamówienie";
      }
    });

    function renderCheckoutSummary() {
      const items = CartStore.read();
      if (!items.length) {
        if (confirmation.hidden) form.hidden = true;
        summary.innerHTML = `
          <div class="empty-state">
            <strong>Brak produktów</strong>
            <span>Dodaj produkty do koszyka, aby przejść do kasy.</span>
            <a class="btn btn--outline" href="index.html#produkty">Przejdź do katalogu</a>
          </div>
        `;
        return;
      }
      if (confirmation.hidden) form.hidden = false;
      const total = Pricing.cartTotal(items);
      const deliveryMethod = getSelectedDeliveryMethod();
      const deliveryPrice = total >= 1000 ? 0 : DELIVERY_PRICES[deliveryMethod] ?? 18;
      const grandTotal = total + deliveryPrice;
      const requiresQuote = items.some((item) => item.requiresQuote);
      summary.innerHTML = `
        ${items.map((item) => {
          const product = getProduct(item.productId);
          const unit = product ? Pricing.getUnitPrice(product, item.quantity) : item.unitPrice;
          const title = product?.name || item.productName;
          const details = `${item.quantity} szt. / ${item.colorLabel} / ${item.size}${item.printAreaLabel ? ` / ${item.printAreaLabel}` : ""}`;
          const fileName = item.file?.name || item.file?.originalName || "";
          return `
            <article class="summary-item">
              <img src="${escapeAttr(product?.image || "")}" alt="">
              <div>
                <strong>${escapeHtml(title)}</strong>
                <span>${escapeHtml(details)}</span>
                <small>${fileName ? `Plik: ${escapeHtml(fileName)}` : "Bez pliku w koszyku"}</small>
              </div>
              <b>${formatMoney(unit * item.quantity)}</b>
            </article>
          `;
        }).join("")}
        <div class="summary-total">
          <span>Produkty</span>
          <strong>${requiresQuote ? `${formatMoney(total)} + wycena` : formatMoney(total)}</strong>
        </div>
        <div class="summary-total">
          <span>Dostawa (${escapeHtml(deliveryMethod)})</span>
          <strong>${deliveryPrice === 0 ? "0 zł" : formatMoney(deliveryPrice)}</strong>
        </div>
        <div class="summary-total">
          <span>Razem orientacyjnie</span>
          <strong>${requiresQuote ? `${formatMoney(grandTotal)} + wycena` : formatMoney(grandTotal)}</strong>
        </div>
        <p class="checkout-hint">${apiOnline ? "Po wysłaniu zamówienia otrzymasz numer do sprawdzania statusu." : "Koszyk działa lokalnie. Do finalnego wysłania potrzebne jest połączenie z systemem zamówień."}</p>
      `;
    }

    function getSelectedDeliveryMethod() {
      return form.querySelector("[name='delivery']:checked")?.value || "Paczkomat InPost";
    }

    function updatePaymentCopy() {
      const selected = form.querySelector("[name='payment']:checked");
      const copy = page.querySelector("[data-payment-copy]");
      if (!copy || !selected) return;
      const map = {
        BLIK: "BLIK zostanie użyty jako preferowana metoda płatności po potwierdzeniu zamówienia.",
        "Karta": "Płatność kartą zostanie użyta jako preferowana metoda po potwierdzeniu koszyka.",
        "Szybkie przelewy": "Szybkie przelewy zostaną użyte jako preferowana metoda po potwierdzeniu koszyka.",
        "Apple Pay": "Apple Pay zostanie użyte jako preferowana metoda po potwierdzeniu koszyka.",
        "Google Pay": "Google Pay zostanie użyte jako preferowana metoda po potwierdzeniu koszyka.",
        "Proforma": "Proforma pasuje do zamówień B2B i wyceny przed płatnością."
      };
      copy.textContent = map[selected.value] || "Płatność zostanie potwierdzona po weryfikacji zamówienia.";
    }
  }

  function confirmationTemplate(order, items, paymentMethod) {
    const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
    return `
      <div class="confirmation-card">
        <p class="eyebrow">Zamówienie wysłane</p>
        <h2>${escapeHtml(order.orderNumber)}</h2>
        <p>Przyjęliśmy zamówienie. Status: <strong>${escapeHtml(order.status)}</strong>. Metoda płatności: <strong>${escapeHtml(paymentMethod)}</strong>.</p>
        <div class="confirmation-grid">
          <span>Pozycje: <strong>${quantity} szt.</strong></span>
          <span>Wartość: <strong>${order.quoteRequired ? `${formatMoney(order.totals.total)} + wycena` : formatMoney(order.totals.total)}</strong></span>
          <span>Tryb: <strong>${order.quoteRequired ? "wycena przed płatnością" : "płatność po potwierdzeniu"}</strong></span>
        </div>
        <a class="btn btn--dark" href="status.html?order=${encodeURIComponent(order.orderNumber)}">Sprawdź status</a>
      </div>
    `;
  }

  function initContactForm() {
    const form = document.querySelector("[data-contact-form]");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!Checkout.validate(form)) {
        showToast("Uzupełnij wymagane pola formularza.", "error");
        return;
      }
      const submit = form.querySelector("[type='submit']");
      const originalSubmitText = submit.textContent;
      submit.disabled = true;
      submit.textContent = "Wysyłanie...";
      try {
        const attachment = form.querySelector("#contactFile")?.files?.[0] || form.querySelector("#complaintPhoto")?.files?.[0] || null;
        const baseMessage = form.querySelector("#message").value.trim();
        const details = [
          form.querySelector("#phone")?.value.trim() ? `Telefon: ${form.querySelector("#phone").value.trim()}` : "",
          form.querySelector("#company")?.value.trim() ? `Firma: ${form.querySelector("#company").value.trim()}` : "",
          form.querySelector("#deadline")?.value.trim() ? `Termin: ${form.querySelector("#deadline").value.trim()}` : "",
          attachment ? `Załącznik klienta: ${attachment.name} (${Math.ceil(attachment.size / 1024)} KB).` : ""
        ].filter(Boolean);
        const message = details.length ? `${baseMessage}\n\n${details.join("\n")}` : baseMessage;
        await Api.sendContact({
          name: form.querySelector("#name").value.trim(),
          email: form.querySelector("#email").value.trim(),
          type: form.querySelector("#type").value,
          budget: form.querySelector("#budget").value.trim(),
          message
        });
        form.reset();
        showToast("Zapytanie zostało wysłane.");
      } catch (error) {
        showToast(error.message, "error");
      } finally {
        submit.disabled = false;
        submit.textContent = originalSubmitText;
      }
    });
  }
})();
