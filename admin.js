(function () {
  const loginForm = document.getElementById("loginForm");
  const loginMessage = document.getElementById("loginMessage");
  const adminPanel = document.getElementById("adminPanel");
  const ordersList = document.getElementById("ordersList");
  const productsList = document.getElementById("productsList");
  const productForm = document.getElementById("productForm");
  const productJson = document.getElementById("productJson");
  const quickProductForm = document.getElementById("quickProductForm");
  const quickProductMessage = document.getElementById("quickProductMessage");
  let products = [];

  checkSession();

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginMessage.textContent = "Logowanie...";
    const response = await fetch("/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: document.getElementById("adminPassword").value })
    });
    if (!response.ok) {
      loginMessage.textContent = "Nieprawidłowe hasło albo backend nie działa.";
      return;
    }
    await showPanel();
  });

  document.getElementById("logoutButton").addEventListener("click", async () => {
    await fetch("/admin/logout", { method: "POST" });
    adminPanel.hidden = true;
    loginForm.hidden = false;
  });

  document.querySelectorAll("[data-admin-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      document.getElementById("ordersTab").hidden = button.dataset.adminTab !== "orders";
      document.getElementById("productsTab").hidden = button.dataset.adminTab !== "products";
    });
  });

  document.getElementById("refreshOrders").addEventListener("click", loadOrders);
  document.getElementById("refreshProducts").addEventListener("click", loadProducts);
  document.getElementById("resetQuickProduct").addEventListener("click", () => {
    quickProductForm.reset();
    document.getElementById("quickPrice").value = "49";
    document.getElementById("quickQuoteAt").value = "80";
    document.getElementById("quickSizes").value = "XS, S, M, L, XL, XXL";
    document.getElementById("quickColors").value = "czarny:#182533:white, biały:#f7f5ef:dark";
    quickProductMessage.textContent = "";
  });

  productForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const product = JSON.parse(productJson.value);
      const method = products.some((entry) => entry.id === product.id) ? "PATCH" : "POST";
      const url = method === "PATCH" ? `/admin/products/${encodeURIComponent(product.id)}` : "/admin/products";
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(product)
      });
      if (!response.ok) throw new Error(await readError(response));
      await loadProducts();
      alert("Produkt zapisany.");
    } catch (error) {
      alert(error.message);
    }
  });

  quickProductForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    quickProductMessage.textContent = "Zapisywanie produktu...";
    const submit = quickProductForm.querySelector("[type='submit']");
    submit.disabled = true;
    try {
      const imagePath = await uploadProductImage();
      const product = buildQuickProduct(imagePath);
      const response = await fetch("/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(product)
      });
      if (!response.ok) throw new Error(await readError(response));
      await loadProducts();
      productJson.value = JSON.stringify(product, null, 2);
      quickProductMessage.textContent = "Produkt dodany. Możesz dopracować go w JSON.";
      quickProductForm.reset();
    } catch (error) {
      quickProductMessage.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });

  async function checkSession() {
    const response = await fetch("/admin/session");
    if (response.ok) await showPanel();
  }

  async function showPanel() {
    loginForm.hidden = true;
    adminPanel.hidden = false;
    loginMessage.textContent = "";
    await Promise.all([loadOrders(), loadProducts()]);
  }

  async function loadOrders() {
    ordersList.innerHTML = `<div class="empty-state"><strong>Ładowanie zamówień...</strong></div>`;
    const response = await fetch("/admin/orders");
    if (!response.ok) {
      ordersList.innerHTML = `<div class="empty-state"><strong>Brak dostępu</strong><span>Zaloguj się ponownie.</span></div>`;
      return;
    }
    const data = await response.json();
    ordersList.innerHTML = data.orders.length ? data.orders.map(orderTemplate).join("") : `<div class="empty-state"><strong>Brak zamówień</strong></div>`;
    ordersList.querySelectorAll("[data-save-order]").forEach((button) => {
      button.addEventListener("click", () => saveOrder(button.dataset.saveOrder));
    });
  }

  function orderTemplate(order) {
    return `
      <article class="admin-card" data-order-id="${order.id}">
        <div class="admin-card__head">
          <div><strong>${order.orderNumber}</strong><span>${new Date(order.createdAt).toLocaleString("pl-PL")} / ${order.customer.name}</span></div>
          <b>${order.status}</b>
        </div>
        <p>${order.items.map((item) => `${item.quantity} x ${item.productName} (${item.colorLabel}, ${item.size}${item.printArea ? `, ${item.printArea}` : ""})`).join("<br>")}</p>
        <div class="form-grid">
          <div class="field"><label>Status</label><select data-order-status>${["draft","awaiting_review","priced","awaiting_payment","paid","in_production","shipped","cancelled"].map((status) => `<option ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}</select></div>
          <div class="field"><label>Cena końcowa</label><input type="number" data-order-total value="${order.finalTotal || ""}" placeholder="${order.totals.total}"></div>
          <div class="field field--full"><label>Komentarz</label><textarea data-order-comment>${order.adminComment || ""}</textarea></div>
        </div>
        <div class="admin-card__actions">
          <a class="btn btn--outline" href="status.html?order=${encodeURIComponent(order.orderNumber)}">Status publiczny</a>
          <button class="btn btn--dark" type="button" data-save-order="${order.id}">Zapisz</button>
        </div>
      </article>
    `;
  }

  async function saveOrder(id) {
    const card = ordersList.querySelector(`[data-order-id="${id}"]`);
    const payload = {
      status: card.querySelector("[data-order-status]").value,
      finalTotal: card.querySelector("[data-order-total]").value,
      adminComment: card.querySelector("[data-order-comment]").value
    };
    const response = await fetch(`/admin/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      alert(await readError(response));
      return;
    }
    await loadOrders();
  }

  async function loadProducts() {
    const response = await fetch("/admin/products");
    if (!response.ok) return;
    const data = await response.json();
    products = data.products;
    productsList.innerHTML = products.map((product) => `<button type="button" class="admin-product-button" data-product-id="${product.id}"><strong>${product.name}</strong><span>${product.category}</span></button>`).join("");
    productsList.querySelectorAll("[data-product-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const product = products.find((entry) => entry.id === button.dataset.productId);
        productJson.value = JSON.stringify(product, null, 2);
      });
    });
    if (!productJson.value && products[0]) productJson.value = JSON.stringify(products[0], null, 2);
  }

  async function uploadProductImage() {
    const input = document.getElementById("quickImage");
    const file = input.files?.[0];
    if (!file) return "assets/mockup-basic.svg";
    const formData = new FormData();
    formData.append("image", file);
    const response = await fetch("/admin/product-images", { method: "POST", body: formData });
    if (!response.ok) throw new Error(await readError(response));
    const data = await response.json();
    return data.image.path;
  }

  function buildQuickProduct(imagePath) {
    const name = document.getElementById("quickName").value.trim();
    const category = document.getElementById("quickCategory").value;
    const price = Math.max(1, Number(document.getElementById("quickPrice").value) || 1);
    const quoteAt = Math.max(1, Number(document.getElementById("quickQuoteAt").value) || 80);
    const sizes = splitList(document.getElementById("quickSizes").value);
    const colors = parseColors(document.getElementById("quickColors").value);
    const description = document.getElementById("quickDescription").value.trim();
    if (!name || !category || !description) throw new Error("Uzupełnij nazwę, kategorię i opis.");
    if (!sizes.length) throw new Error("Dodaj przynajmniej jeden rozmiar.");
    if (!colors.length) throw new Error("Dodaj przynajmniej jeden kolor.");

    const id = uniqueProductId(slugify(name));
    return {
      id,
      name,
      category,
      image: imagePath,
      badge: "Nowość",
      short: description.slice(0, 120),
      meta: `${category} / XS-XXL / nadruk DTF`,
      description,
      weight: "Do uzupełnienia",
      composition: "Do uzupełnienia",
      care: "Prać na lewej stronie zgodnie z metką produktu.",
      colors,
      sizes,
      sizeTable: sizes.map((size) => ({ size, width: "Do uzupełnienia", height: "Do uzupełnienia" })),
      printAreas: [
        { id: "front", label: "Przód", maxSize: "30 x 40 cm" },
        { id: "back", label: "Tył", maxSize: "30 x 40 cm" },
        { id: "heart", label: "Serce", maxSize: "10 x 10 cm" },
        { id: "sleeve", label: "Rękaw", maxSize: "8 x 12 cm" }
      ],
      fileRequirements: ["PNG/PDF/SVG/AI/EPS", "minimum 300 DPI dla bitmap", "wektor najlepszy dla logotypów"],
      tiers: [
        { min: 1, price },
        { min: 10, price: Math.max(1, price - 2) },
        { min: 20, price: Math.max(1, price - 4) },
        { min: 50, price: Math.max(1, price - 6) }
      ],
      quoteAt
    };
  }

  function parseColors(value) {
    return value.split(",").map((entry) => entry.trim()).filter(Boolean).map((entry) => {
      const [rawName, rawHex, rawLogo] = entry.split(":").map((part) => part?.trim());
      if (!rawName || !/^#[0-9a-f]{6}$/i.test(rawHex || "")) {
        throw new Error(`Niepoprawny kolor: ${entry}`);
      }
      return {
        name: slugify(rawName),
        label: rawName.charAt(0).toUpperCase() + rawName.slice(1),
        hex: rawHex,
        logo: rawLogo === "dark" ? "dark" : "white"
      };
    });
  }

  function splitList(value) {
    return value.split(",").map((item) => item.trim()).filter(Boolean);
  }

  function uniqueProductId(base) {
    let id = base || `product-${Date.now()}`;
    let suffix = 2;
    while (products.some((product) => product.id === id)) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    return id;
  }

  function slugify(value) {
    return String(value || "")
      .replace(/ą/g, "a").replace(/ć/g, "c").replace(/ę/g, "e").replace(/ł/g, "l")
      .replace(/ń/g, "n").replace(/ó/g, "o").replace(/ś/g, "s").replace(/ź/g, "z").replace(/ż/g, "z")
      .replace(/Ą/g, "A").replace(/Ć/g, "C").replace(/Ę/g, "E").replace(/Ł/g, "L")
      .replace(/Ń/g, "N").replace(/Ó/g, "O").replace(/Ś/g, "S").replace(/Ź/g, "Z").replace(/Ż/g, "Z")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  async function readError(response) {
    try {
      const data = await response.json();
      return data.error || response.statusText;
    } catch (_error) {
      return response.statusText;
    }
  }
})();
