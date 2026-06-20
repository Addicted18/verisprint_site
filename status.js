(function () {
  const form = document.getElementById("statusForm");
  const input = document.getElementById("orderNumber");
  const result = document.getElementById("statusResult");
  const params = new URLSearchParams(window.location.search);
  if (params.get("order")) input.value = params.get("order");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await loadStatus(input.value.trim());
  });

  if (input.value) loadStatus(input.value.trim());

  async function loadStatus(orderNumber) {
    result.innerHTML = `<div class="empty-state"><strong>Ładowanie statusu...</strong></div>`;
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}`);
      if (!response.ok) throw new Error("Nie znaleziono zamówienia albo backend nie działa.");
      const data = await response.json();
      const order = data.order;
      result.innerHTML = `
        <article class="confirmation-card">
          <p class="eyebrow">Zamówienie</p>
          <h2>${order.orderNumber}</h2>
          <div class="confirmation-grid">
            <span>Status: <strong>${order.status}</strong></span>
            <span>Wartość: <strong>${formatMoney(order.finalTotal || order.totals.total)}</strong></span>
            <span>Utworzono: <strong>${new Date(order.createdAt).toLocaleString("pl-PL")}</strong></span>
          </div>
          <p>${order.adminComment || "Brak komentarza obsługi."}</p>
          <ol class="timeline">
            ${(order.history || []).map((entry) => `<li><strong>${entry.status}</strong><span>${new Date(entry.at).toLocaleString("pl-PL")}</span><small>${entry.note || ""}</small></li>`).join("")}
          </ol>
        </article>
      `;
    } catch (error) {
      result.innerHTML = `<div class="empty-state"><strong>Nie udało się pobrać statusu</strong><span>${error.message}</span></div>`;
    }
  }

  function formatMoney(value) {
    return new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 }).format(value || 0).replace(",00", "");
  }
})();
