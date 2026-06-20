const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const express = require("express");
const multer = require("multer");

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const UPLOAD_DIR = path.join(ROOT, "uploads");
const PRODUCT_IMAGE_DIR = path.join(UPLOAD_DIR, "products");
const DB_PATH = path.join(DATA_DIR, "verisprint.sqlite");
const PRODUCTS_PATH = path.join(DATA_DIR, "products.json");
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (IS_PRODUCTION ? "" : "verisprint-admin");
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;
const LOGIN_WINDOW_MS = 1000 * 60 * 15;
const LOGIN_MAX_ATTEMPTS = 8;
const ORDER_STATUSES = [
  "draft",
  "awaiting_review",
  "priced",
  "awaiting_payment",
  "paid",
  "in_production",
  "shipped",
  "cancelled"
];
const ALLOWED_UPLOADS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".pdf",
  ".svg",
  ".ai",
  ".eps"
]);
const ALLOWED_PRODUCT_IMAGES = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp"
]);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PRODUCT_IMAGE_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
const app = express();
const sessions = new Map();
const loginAttempts = new Map();

if (IS_PRODUCTION && !process.env.ADMIN_PASSWORD) {
  throw new Error("ADMIN_PASSWORD is required when NODE_ENV=production");
}

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

initDb();
syncProductsFromJson();

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
    }
  }),
  limits: { fileSize: 20 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_UPLOADS.has(ext)) {
      cb(new Error("Unsupported file type"));
      return;
    }
    cb(null, true);
  }
});

const productImageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PRODUCT_IMAGE_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const base = path.basename(file.originalname, ext).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "product";
      cb(null, `${Date.now()}-${base}-${crypto.randomUUID()}${ext}`);
    }
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_PRODUCT_IMAGES.has(ext)) {
      cb(new Error("Unsupported product image type"));
      return;
    }
    cb(null, true);
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "verisprint", sqlite: true });
});

app.get("/api/products", (_req, res) => {
  res.json({ products: listProducts() });
});

app.get("/api/products/:id", (req, res) => {
  const product = getProduct(req.params.id);
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  res.json({ product });
});

app.post("/api/uploads", upload.array("files", 5), (req, res) => {
  const files = (req.files || []).map((file) => ({
    id: crypto.randomUUID(),
    originalName: file.originalname,
    filename: file.filename,
    path: `/uploads/${file.filename}`,
    mimeType: file.mimetype,
    size: file.size
  }));
  res.status(201).json({ files });
});

app.post("/api/orders", (req, res) => {
  const result = validateOrder(req.body);
  if (!result.ok) {
    res.status(422).json({ error: result.error });
    return;
  }

  const now = new Date().toISOString();
  const orderNumber = createOrderNumber();
  const quoteRequired = result.order.items.some((item) => item.requiresQuote);
  const status = quoteRequired ? "awaiting_review" : "awaiting_payment";
  const history = [{ status, at: now, by: "system", note: quoteRequired ? "Requires quote review" : "Ready for payment" }];

  const insert = db.prepare(`
    INSERT INTO orders (
      order_number, status, customer, items, files, totals, payment_method,
      delivery, notes, quote_required, final_total, admin_comment, history,
      created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insert.run(
    orderNumber,
    status,
    JSON.stringify(result.order.customer),
    JSON.stringify(result.order.items),
    JSON.stringify(result.order.files),
    JSON.stringify(result.order.totals),
    result.order.paymentMethod || "pending",
    JSON.stringify(result.order.delivery),
    result.order.notes || "",
    quoteRequired ? 1 : 0,
    null,
    "",
    JSON.stringify(history),
    now,
    now
  );

  res.status(201).json({
    order: {
      orderNumber,
      status,
      quoteRequired,
      totals: result.order.totals
    }
  });
});

app.get("/api/orders/:orderNumber", (req, res) => {
  const row = db.prepare("SELECT * FROM orders WHERE order_number = ?").get(req.params.orderNumber);
  if (!row) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  const order = parseOrder(row);
  res.json({
    order: {
      orderNumber: order.orderNumber,
      status: order.status,
      totals: order.totals,
      finalTotal: order.finalTotal,
      adminComment: order.adminComment,
      history: order.history,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt
    }
  });
});

app.post("/api/contact", (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.email || !body.type || !body.message) {
    res.status(422).json({ error: "Missing required fields" });
    return;
  }
  const now = new Date().toISOString();
  const id = db.prepare(`
    INSERT INTO contacts (name, email, type, budget, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    String(body.name),
    String(body.email),
    String(body.type),
    String(body.budget || ""),
    String(body.message),
    now
  ).lastInsertRowid;
  res.status(201).json({ contact: { id: Number(id), createdAt: now } });
});

app.post("/admin/login", (req, res) => {
  if (isLoginRateLimited(req)) {
    res.status(429).json({ error: "Too many login attempts" });
    return;
  }
  if (!req.body || req.body.password !== ADMIN_PASSWORD) {
    recordFailedLogin(req);
    res.status(401).json({ error: "Invalid password" });
    return;
  }
  clearFailedLogins(req);
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { createdAt: Date.now() });
  res.setHeader("Set-Cookie", cookie("vp_admin", token, { httpOnly: true, sameSite: "Lax", secure: IS_PRODUCTION, path: "/" }));
  res.json({ ok: true });
});

app.post("/admin/logout", requireAdmin, (req, res) => {
  const token = getCookie(req, "vp_admin");
  if (token) sessions.delete(token);
  res.setHeader("Set-Cookie", cookie("vp_admin", "", { httpOnly: true, sameSite: "Lax", secure: IS_PRODUCTION, path: "/", maxAge: 0 }));
  res.json({ ok: true });
});

app.get("/admin/session", requireAdmin, (_req, res) => {
  res.json({ ok: true });
});

app.get("/admin/orders", requireAdmin, (_req, res) => {
  const orders = db.prepare("SELECT * FROM orders ORDER BY created_at DESC").all().map(parseOrder);
  res.json({ orders });
});

app.patch("/admin/orders/:id", requireAdmin, (req, res) => {
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(req.params.id);
  if (!row) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  const current = parseOrder(row);
  const nextStatus = req.body.status || current.status;
  if (!ORDER_STATUSES.includes(nextStatus)) {
    res.status(422).json({ error: "Invalid status" });
    return;
  }
  const now = new Date().toISOString();
  const history = Array.isArray(current.history) ? current.history : [];
  if (nextStatus !== current.status) {
    history.push({ status: nextStatus, at: now, by: "admin", note: req.body.adminComment || "" });
  }
  const finalTotal = req.body.finalTotal === "" || req.body.finalTotal == null ? current.finalTotal : Number(req.body.finalTotal);
  const adminComment = req.body.adminComment == null ? current.adminComment : String(req.body.adminComment);

  db.prepare(`
    UPDATE orders
    SET status = ?, final_total = ?, admin_comment = ?, history = ?, updated_at = ?
    WHERE id = ?
  `).run(nextStatus, Number.isFinite(finalTotal) ? finalTotal : null, adminComment, JSON.stringify(history), now, current.id);

  res.json({ order: parseOrder(db.prepare("SELECT * FROM orders WHERE id = ?").get(current.id)) });
});

app.get("/admin/products", requireAdmin, (_req, res) => {
  res.json({ products: listProducts() });
});

app.post("/admin/product-images", requireAdmin, productImageUpload.single("image"), (req, res) => {
  if (!req.file) {
    res.status(422).json({ error: "Missing image file" });
    return;
  }
  res.status(201).json({
    image: {
      originalName: req.file.originalname,
      filename: req.file.filename,
      path: `/uploads/products/${req.file.filename}`,
      mimeType: req.file.mimetype,
      size: req.file.size
    }
  });
});

app.post("/admin/products", requireAdmin, (req, res) => {
  const result = validateProduct(req.body);
  if (!result.ok) {
    res.status(422).json({ error: result.error });
    return;
  }
  upsertProduct(result.product);
  res.status(201).json({ product: result.product });
});

app.patch("/admin/products/:id", requireAdmin, (req, res) => {
  const existing = getProduct(req.params.id);
  if (!existing) {
    res.status(404).json({ error: "Product not found" });
    return;
  }
  const merged = { ...existing, ...req.body, id: existing.id };
  const result = validateProduct(merged);
  if (!result.ok) {
    res.status(422).json({ error: result.error });
    return;
  }
  upsertProduct(result.product);
  res.json({ product: result.product });
});

app.use("/uploads", express.static(UPLOAD_DIR, {
  setHeaders: (res, filePath) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (!filePath.startsWith(PRODUCT_IMAGE_DIR)) {
      res.setHeader("Content-Disposition", "attachment");
    }
  }
}));
app.use(express.static(ROOT));

app.use((error, _req, res, _next) => {
  const status = error.message === "Unsupported file type" || error.message === "Unsupported product image type" ? 422 : 500;
  res.status(status).json({ error: error.message || "Server error" });
});

app.listen(PORT, () => {
  console.log(`Veris Print backend: http://localhost:${PORT}`);
  if (!process.env.ADMIN_PASSWORD) {
    console.log(`Local admin password: ${ADMIN_PASSWORD}`);
  }
});

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      customer TEXT NOT NULL,
      items TEXT NOT NULL,
      files TEXT NOT NULL,
      totals TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      delivery TEXT NOT NULL,
      notes TEXT NOT NULL,
      quote_required INTEGER NOT NULL,
      final_total INTEGER,
      admin_comment TEXT NOT NULL,
      history TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      type TEXT NOT NULL,
      budget TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

function syncProductsFromJson() {
  const products = JSON.parse(fs.readFileSync(PRODUCTS_PATH, "utf8"));
  products.forEach((product, index) => upsertProduct({ ...product, sortOrder: product.sortOrder ?? index }));
}

function listProducts() {
  return db.prepare("SELECT data FROM products").all()
    .map((row) => JSON.parse(row.data))
    .sort((a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || String(a.name).localeCompare(String(b.name), "pl"));
}

function getProduct(id) {
  const row = db.prepare("SELECT data FROM products WHERE id = ?").get(id);
  return row ? JSON.parse(row.data) : null;
}

function upsertProduct(product) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO products (id, data, created_at, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `).run(product.id, JSON.stringify(product), now, now);
}

function validateProduct(product) {
  if (!product || !product.id || !product.name || !Array.isArray(product.colors) || !Array.isArray(product.sizes)) {
    return { ok: false, error: "Invalid product payload" };
  }
  return { ok: true, product };
}

function validateOrder(payload) {
  const customer = payload?.customer || {};
  const items = payload?.items || [];
  if (!customer.name || !customer.email || !customer.phone) return { ok: false, error: "Missing customer fields" };
  if (!Array.isArray(items) || items.length === 0) return { ok: false, error: "Order must contain items" };

  const normalizedItems = [];
  let subtotal = 0;
  for (const item of items) {
    const product = getProduct(item.productId);
    if (!product) return { ok: false, error: `Unknown product: ${item.productId}` };
    const quantity = Math.max(1, Number(item.quantity) || 1);
    const unitPrice = getUnitPrice(product, quantity);
    const requiresQuote = quantity >= product.quoteAt || Boolean(item.file || item.notes);
    subtotal += unitPrice * quantity;
    normalizedItems.push({
      productId: product.id,
      productName: product.name,
      color: String(item.color || ""),
      colorLabel: String(item.colorLabel || item.color || ""),
      size: String(item.size || ""),
      printArea: String(item.printArea || ""),
      quantity,
      unitPrice,
      notes: String(item.notes || ""),
      file: item.file || null,
      requiresQuote
    });
  }

  const files = Array.isArray(payload.files) ? payload.files : normalizedItems.map((item) => item.file).filter(Boolean);
  const totals = {
    subtotal,
    delivery: Number(payload?.totals?.delivery || 0),
    total: subtotal + Number(payload?.totals?.delivery || 0)
  };

  return {
    ok: true,
    order: {
      customer: {
        name: String(customer.name),
        email: String(customer.email),
        phone: String(customer.phone),
        company: String(customer.company || "")
      },
      delivery: payload.delivery || {},
      paymentMethod: String(payload.paymentMethod || "pending"),
      notes: String(payload.notes || ""),
      items: normalizedItems,
      files,
      totals
    }
  };
}

function getUnitPrice(product, quantity) {
  return product.tiers.reduce((best, tier) => (quantity >= tier.min ? tier : best), product.tiers[0]).price;
}

function createOrderNumber() {
  return `VP-${new Date().getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function parseOrder(row) {
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    customer: JSON.parse(row.customer),
    items: JSON.parse(row.items),
    files: JSON.parse(row.files),
    totals: JSON.parse(row.totals),
    paymentMethod: row.payment_method,
    delivery: JSON.parse(row.delivery),
    notes: row.notes,
    quoteRequired: Boolean(row.quote_required),
    finalTotal: row.final_total,
    adminComment: row.admin_comment,
    history: JSON.parse(row.history),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function loginKey(req) {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function isLoginRateLimited(req) {
  const key = loginKey(req);
  const attempt = loginAttempts.get(key);
  if (!attempt) return false;
  if (Date.now() - attempt.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.delete(key);
    return false;
  }
  return attempt.count >= LOGIN_MAX_ATTEMPTS;
}

function recordFailedLogin(req) {
  const key = loginKey(req);
  const now = Date.now();
  const attempt = loginAttempts.get(key);
  if (!attempt || now - attempt.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAt: now });
    return;
  }
  attempt.count += 1;
}

function clearFailedLogins(req) {
  loginAttempts.delete(loginKey(req));
}

function requireAdmin(req, res, next) {
  const token = getCookie(req, "vp_admin");
  const session = token ? sessions.get(token) : null;
  if (!session || Date.now() - session.createdAt > SESSION_TTL_MS) {
    if (token) sessions.delete(token);
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

function getCookie(req, name) {
  const header = req.headers.cookie || "";
  const parts = header.split(";").map((part) => part.trim());
  const found = parts.find((part) => part.startsWith(`${name}=`));
  return found ? decodeURIComponent(found.slice(name.length + 1)) : "";
}

function cookie(name, value, options = {}) {
  const segments = [`${name}=${encodeURIComponent(value)}`];
  if (options.maxAge != null) segments.push(`Max-Age=${options.maxAge}`);
  if (options.httpOnly) segments.push("HttpOnly");
  if (options.secure) segments.push("Secure");
  if (options.sameSite) segments.push(`SameSite=${options.sameSite}`);
  if (options.path) segments.push(`Path=${options.path}`);
  return segments.join("; ");
}
