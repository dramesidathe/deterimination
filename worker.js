import seedProducts from "./products.json";

const TOKEN_TTL_SECONDS = 8 * 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;
const ACCESSORY_CATEGORIES = new Set(["bonnet", "sac-a-dos"]);
const ALLOWED_SIZES = new Set(["S", "M", "L", "XL", "XXL"]);
const ALLOWED_ORDER_STATUSES = new Set(["En attente", "Confirmée", "Livrée", "Annulée"]);
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const WHATSAPP_FALLBACK = "221774620421";

function whatsappNumber(env) {
    return String(env.WHATSAPP_NUMBER || WHATSAPP_FALLBACK).replace(/\D/g, "");
}

function waveNumber(env) {
    return String(env.WAVE_NUMBER || whatsappNumber(env)).replace(/\D/g, "");
}

function json(status, data, setCookie) {
    const headers = {
        "content-type": "application/json; charset=utf-8",
        "x-content-type-options": "nosniff",
        "referrer-policy": "same-origin"
    };
    if (setCookie) headers["set-cookie"] = setCookie;
    return new Response(JSON.stringify(data), { status, headers });
}

function parseCookies(header) {
    const out = {};
    String(header || "").split(";").forEach(part => {
        const idx = part.indexOf("=");
        if (idx === -1) return;
        const key = part.slice(0, idx).trim();
        const value = part.slice(idx + 1).trim();
        if (key) out[key] = decodeURIComponent(value);
    });
    return out;
}

function hex(bytes) {
    return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}

function sessionFrom(request) {
    const cookies = parseCookies(request.headers.get("cookie"));
    let sid = cookies.cart_sid;
    let setCookie = null;
    if (!sid || !/^[a-f0-9]{32}$/i.test(sid)) {
        sid = hex(crypto.getRandomValues(new Uint8Array(16)));
        const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
        setCookie = `cart_sid=${sid}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000${secure}`;
    }
    return { sid, setCookie };
}

async function sha256(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
    return new Uint8Array(buf);
}

async function safeEqual(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    const hashA = await sha256(a);
    const hashB = await sha256(b);
    let out = 0;
    for (let i = 0; i < hashA.length; i++) out |= hashA[i] ^ hashB[i];
    return out === 0;
}

function extractToken(request) {
    const header = request.headers.get("authorization") || "";
    return header.replace(/^Bearer\s+/i, "").trim();
}

async function readBody(request) {
    if (request.method === "GET" || request.method === "HEAD") return {};
    try {
        return await request.json();
    } catch (e) {
        return null;
    }
}

function formatPrice(price) {
    return Number(price || 0).toLocaleString("fr-FR") + " FCFA";
}

function isAccessory(product) {
    return ACCESSORY_CATEGORIES.has(product.category);
}

function resolveSize(product, size) {
    if (isAccessory(product)) return "Unique";
    if (size === undefined || size === null || size === "") return "M";
    const normalized = String(size).trim().toUpperCase();
    return ALLOWED_SIZES.has(normalized) ? normalized : null;
}

function parsePositiveId(value) {
    const num = Number(value);
    return Number.isInteger(num) && num > 0 ? num : null;
}

function parseNonNegativeInt(value) {
    const num = Number(value);
    return Number.isInteger(num) && num >= 0 ? num : null;
}

function parsePositivePrice(value) {
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? num : null;
}

function publicProduct(product) {
    const { stock, gender, ...rest } = product;
    return { ...rest, stock: Number(stock) || 0 };
}

function productStock(product) {
    return Number(product.stock) || 0;
}

function cartQtyForProduct(cart, productId) {
    return cart.filter(item => item.id === productId).reduce((sum, item) => sum + item.quantity, 0);
}

function normalizeImagePath(value) {
    if (typeof value !== "string") return "";
    const trimmed = value.trim();
    if (!trimmed || trimmed.includes("..")) return "";
    if (trimmed.startsWith("images/") || trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/images/")) {
        return trimmed;
    }
    return "images/" + trimmed.replace(/^\/+/, "");
}

async function loadProducts(env) {
    const raw = await env.DATA.get("products");
    if (!raw) {
        const seed = Array.isArray(seedProducts) ? seedProducts : [];
        await env.DATA.put("products", JSON.stringify(seed));
        return seed;
    }
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

async function saveProducts(env, products) {
    await env.DATA.put("products", JSON.stringify(products));
}

async function loadOrders(env) {
    const raw = await env.DATA.get("orders");
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

async function saveOrders(env, orders) {
    await env.DATA.put("orders", JSON.stringify(orders));
}

async function loadCart(env, sid) {
    const raw = await env.DATA.get("cart:" + sid);
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

async function saveCart(env, sid, cart) {
    if (!cart.length) {
        await env.DATA.delete("cart:" + sid);
        return;
    }
    await env.DATA.put("cart:" + sid, JSON.stringify(cart));
}

function syncCart(cart, products) {
    let changed = false;
    const synced = [];
    for (const item of cart) {
        const product = products.find(p => p.id === item.id);
        if (!product) {
            changed = true;
            continue;
        }
        if (item.price !== product.price || item.name !== product.name || item.image !== product.image || item.category !== product.category) {
            item.price = product.price;
            item.name = product.name;
            item.image = product.image;
            item.category = product.category;
            changed = true;
        }
        synced.push(item);
    }
    return { synced, changed };
}

async function authorized(request, env) {
    const token = extractToken(request);
    if (!token || token.length < 16) return false;
    const found = await env.DATA.get("token:" + token);
    return found === "1";
}

function clientIp(request) {
    return request.headers.get("cf-connecting-ip") || "unknown";
}

async function serveImage(request, env, url) {
    const key = decodeURIComponent(url.pathname.slice("/images/".length));
    if (!key || key.includes("..") || key.includes("\\") || key.includes("/")) {
        return new Response("Introuvable", { status: 404 });
    }
    if (env.IMAGES) {
        const obj = await env.IMAGES.get(key);
        if (obj) {
            return new Response(obj.body, {
                headers: {
                    "content-type": obj.httpMetadata?.contentType || "application/octet-stream",
                    "cache-control": "public, max-age=86400",
                    "x-content-type-options": "nosniff"
                }
            });
        }
    }
    if (env.DATA) {
        const body = await env.DATA.get("img:" + key, "arrayBuffer");
        if (body) {
            const type = (await env.DATA.get("imgtype:" + key)) || "application/octet-stream";
            return new Response(body, {
                headers: {
                    "content-type": type,
                    "cache-control": "public, max-age=86400",
                    "x-content-type-options": "nosniff"
                }
            });
        }
    }
    return env.ASSETS.fetch(request);
}

const PUBLIC_PAGES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/style.css": "style.css",
    "/script.js": "script.js",
    "/privacy.html": "privacy.html",
    "/login.html": "login.html",
    "/admin.html": "admin.html",
    "/admin": "login.html"
};

function asset(request, env, path) {
    const url = new URL(path, request.url);
    return env.ASSETS.fetch(new Request(url, request));
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const path = url.pathname;

        if (path.startsWith("/images/")) return serveImage(request, env, url);

        const isAdminApi = path.startsWith("/admin/");
        const isPublicApi = path.startsWith("/api/");
        if (!isAdminApi && !isPublicApi) {
            const page = PUBLIC_PAGES[path];
            if (!page) return new Response("Introuvable", { status: 404 });
            return asset(request, env, "/" + page);
        }
        if (!env.DATA) return json(503, { error: "Stockage non configuré" });

        try {
            return await route(request, env, path);
        } catch (error) {
            console.error(error);
            return json(500, { error: "Erreur interne du serveur" });
        }
    }
};

async function route(request, env, path) {
    const method = request.method;
    const session = sessionFrom(request);
    const isUpload = method === "POST" && path === "/admin/upload";
    const body = method === "GET" || method === "HEAD" || isUpload ? {} : await readBody(request);
    if (body === null && method !== "GET") return json(400, { error: "JSON invalide" }, session.setCookie);

    if (method === "GET" && path === "/api/config") {
        return json(200, { whatsappNumber: whatsappNumber(env), waveNumber: waveNumber(env) }, session.setCookie);
    }

    if (method === "GET" && path === "/api/products") {
        const products = await loadProducts(env);
        return json(200, products.map(publicProduct), session.setCookie);
    }

    if (method === "POST" && path === "/admin/login") {
        const username = env.ADMIN_USER || "";
        const password = env.ADMIN_PASS || "";
        if (!username || !password) {
            return json(503, { error: "Admin non configuré. Définissez ADMIN_USER et ADMIN_PASS." });
        }
        const ip = clientIp(request);
        const now = Date.now();
        const attemptRaw = await env.DATA.get("login:" + ip);
        const record = attemptRaw ? JSON.parse(attemptRaw) : null;
        if (record && record.resetAt > now && record.count >= MAX_LOGIN_ATTEMPTS) {
            return json(429, { error: "Trop de tentatives. Réessayez dans quelques minutes." });
        }
        const { username: givenUser, password: givenPass } = body || {};
        if (await safeEqual(givenUser, username) && await safeEqual(givenPass, password)) {
            await env.DATA.delete("login:" + ip);
            const token = hex(crypto.getRandomValues(new Uint8Array(32)));
            await env.DATA.put("token:" + token, "1", { expirationTtl: TOKEN_TTL_SECONDS });
            return json(200, { success: true, token });
        }
        const nextCount = record && record.resetAt > now ? record.count + 1 : 1;
        const resetAt = record && record.resetAt > now ? record.resetAt : now + LOGIN_WINDOW_MS;
        await env.DATA.put("login:" + ip, JSON.stringify({ count: nextCount, resetAt }), { expirationTtl: 15 * 60 });
        return json(401, { error: "Identifiants incorrects" });
    }

    if (method === "POST" && path === "/admin/logout") {
        const token = extractToken(request);
        if (token) await env.DATA.delete("token:" + token);
        return json(200, { success: true });
    }

    if (path.startsWith("/admin/")) {
        if (!(await authorized(request, env))) return json(401, { error: "Non autorisé" });
        return adminRoute(request, env, path, method, body);
    }

    if (method === "GET" && path === "/api/cart") {
        const products = await loadProducts(env);
        const existing = await loadCart(env, session.sid);
        if (!existing.length) return json(200, [], session.setCookie);
        const { synced, changed } = syncCart(existing, products);
        if (changed) await saveCart(env, session.sid, synced);
        return json(200, synced, session.setCookie);
    }

    if (method === "POST" && path === "/api/cart/add") {
        const products = await loadProducts(env);
        const productId = parsePositiveId(body.id);
        const product = productId ? products.find(p => p.id === productId) : null;
        if (!product) return json(404, { error: "Produit introuvable" }, session.setCookie);
        const size = resolveSize(product, body.size);
        if (!size) return json(400, { error: "Taille invalide" }, session.setCookie);
        const qty = Number(body.quantity === undefined ? 1 : body.quantity);
        if (!Number.isInteger(qty) || qty < 1) return json(400, { error: "Quantité invalide" }, session.setCookie);
        const cart = await loadCart(env, session.sid);
        const available = productStock(product);
        const already = cartQtyForProduct(cart, product.id);
        if (available <= 0) return json(400, { error: "Produit en rupture de stock" }, session.setCookie);
        if (already + qty > available) return json(400, { error: "Stock insuffisant" }, session.setCookie);
        const existing = cart.find(item => item.id === product.id && item.size === size);
        if (existing) {
            existing.quantity += qty;
            existing.price = product.price;
            existing.name = product.name;
            existing.image = product.image;
        } else {
            cart.push({
                id: product.id,
                name: product.name,
                price: product.price,
                category: product.category,
                image: product.image,
                size,
                quantity: qty
            });
        }
        await saveCart(env, session.sid, cart);
        return json(200, cart, session.setCookie);
    }

    if (method === "POST" && path === "/api/cart/update") {
        const productId = parsePositiveId(body.id);
        if (!productId || typeof body.size !== "string" || !body.size.trim()) {
            return json(400, { error: "Paramètres invalides" }, session.setCookie);
        }
        const nextQty = Number(body.quantity);
        if (!Number.isInteger(nextQty)) return json(400, { error: "Quantité invalide" }, session.setCookie);
        const products = await loadProducts(env);
        const cart = await loadCart(env, session.sid);
        const item = cart.find(i => i.id === productId && i.size === body.size);
        if (!item) return json(404, { error: "Article introuvable" }, session.setCookie);
        const product = products.find(p => p.id === item.id);
        if (nextQty <= 0) {
            const nextCart = cart.filter(i => !(i.id === item.id && i.size === item.size));
            await saveCart(env, session.sid, nextCart);
            return json(200, nextCart, session.setCookie);
        }
        const others = cart.filter(i => i.id === item.id && i.size !== item.size).reduce((sum, i) => sum + i.quantity, 0);
        const available = product ? productStock(product) : item.quantity;
        if (others + nextQty > available) return json(400, { error: "Stock insuffisant" }, session.setCookie);
        item.quantity = nextQty;
        if (product) {
            item.price = product.price;
            item.name = product.name;
            item.image = product.image;
        }
        await saveCart(env, session.sid, cart);
        return json(200, cart, session.setCookie);
    }

    if (method === "POST" && path === "/api/cart/remove") {
        const productId = parsePositiveId(body.id);
        if (!productId || typeof body.size !== "string") {
            return json(400, { error: "Paramètres invalides" }, session.setCookie);
        }
        const cart = await loadCart(env, session.sid);
        const nextCart = cart.filter(i => !(i.id === productId && i.size === body.size));
        await saveCart(env, session.sid, nextCart);
        return json(200, nextCart, session.setCookie);
    }

    if (method === "POST" && path === "/api/orders") {
        const trimmedName = typeof body.name === "string" ? body.name.trim() : "";
        const trimmedAddress = typeof body.address === "string" ? body.address.trim() : "";
        const trimmedLocation = typeof body.location === "string" ? body.location.trim() : "";
        if (!trimmedName || (!trimmedAddress && !trimmedLocation)) {
            return json(400, { error: "Nom et adresse ou localisation requis" }, session.setCookie);
        }
        const products = await loadProducts(env);
        const cart = await loadCart(env, session.sid);
        if (!cart.length) return json(400, { error: "Panier vide" }, session.setCookie);
        for (const item of cart) {
            const product = products.find(p => p.id === item.id);
            if (!product) return json(400, { error: "Produit introuvable : " + item.name }, session.setCookie);
            if (!Number.isInteger(item.quantity) || item.quantity < 1) {
                return json(400, { error: "Quantité invalide pour " + product.name }, session.setCookie);
            }
            if (cartQtyForProduct(cart, item.id) > productStock(product)) {
                return json(400, { error: "Stock insuffisant pour " + product.name }, session.setCookie);
            }
        }
        const deducted = new Set();
        for (const item of cart) {
            if (deducted.has(item.id)) continue;
            const product = products.find(p => p.id === item.id);
            product.stock = productStock(product) - cartQtyForProduct(cart, item.id);
            deducted.add(item.id);
        }
        await saveProducts(env, products);
        const orders = await loadOrders(env);
        const orderId = orders.length > 0 ? Math.max(...orders.map(o => o.id)) + 1 : 1;
        const snapshot = cart.map(item => {
            const product = products.find(p => p.id === item.id);
            return { id: item.id, name: product.name, size: item.size, quantity: item.quantity, price: product.price };
        });
        const total = snapshot.reduce((sum, item) => sum + item.price * item.quantity, 0);
        const wave = waveNumber(env);
        const whatsapp = whatsappNumber(env);
        let message = "Bonjour DETERMINATION ! Je souhaite commander :\n\n";
        snapshot.forEach(item => {
            const sizeLabel = item.size === "Unique" ? "Taille unique" : "Taille " + item.size;
            message += `${item.name} | ${sizeLabel} | Quantité ${item.quantity} | ${formatPrice(item.price * item.quantity)}\n`;
        });
        message += `\nTOTAL : ${formatPrice(total)}`;
        message += "\n\n---\n";
        message += `Nom : ${trimmedName}\n`;
        if (trimmedAddress) message += `Adresse : ${trimmedAddress}\n`;
        if (trimmedLocation) message += `Localisation : ${trimmedLocation}\n`;
        message += "\n---\n";
        message += "PAIEMENT VIA WAVE :\n";
        message += `Numéro Wave : ${wave}\n`;
        message += `Montant à payer : ${formatPrice(total)}\n`;
        message += "Après le paiement, envoyez le reçu sur ce WhatsApp.\n\n";
        message += "Merci de confirmer ma commande.";
        orders.push({
            id: orderId,
            createdAt: new Date().toISOString(),
            status: "En attente",
            name: trimmedName,
            address: trimmedAddress,
            location: trimmedLocation,
            items: snapshot,
            total
        });
        await saveOrders(env, orders);
        await saveCart(env, session.sid, []);
        return json(200, {
            success: true,
            whatsappUrl: "https://wa.me/" + whatsapp + "?text=" + encodeURIComponent(message),
            total,
            orderId,
            waveNumber: wave
        }, session.setCookie);
    }

    return json(404, { error: "Route introuvable" }, session.setCookie);
}

async function adminRoute(request, env, path, method, body) {
    const productMatch = path.match(/^\/admin\/products\/(\d+)$/);
    const orderMatch = path.match(/^\/admin\/orders\/(\d+)$/);

    if (method === "GET" && path === "/admin/products") {
        return json(200, await loadProducts(env));
    }

    if (method === "POST" && path === "/admin/products") {
        const products = await loadProducts(env);
        const trimmedName = typeof body.name === "string" ? body.name.trim() : "";
        const trimmedCategory = typeof body.category === "string" ? body.category.trim() : "";
        const parsedPrice = parsePositivePrice(body.price);
        const parsedStock = body.stock !== undefined && body.stock !== "" ? parseNonNegativeInt(body.stock) : 0;
        if (!trimmedName || !trimmedCategory || parsedPrice === null) {
            return json(400, { error: "Nom, catégorie et prix valide requis" });
        }
        if (parsedStock === null) return json(400, { error: "Stock invalide (entier >= 0 requis)" });
        const newId = products.length > 0 ? Math.max(...products.map(p => p.id)) + 1 : 1;
        const newProduct = {
            id: newId,
            name: trimmedName,
            price: parsedPrice,
            category: trimmedCategory,
            gender: typeof body.gender === "string" ? body.gender.trim() : "",
            image: normalizeImagePath(body.image),
            backImage: normalizeImagePath(body.backImage),
            tag: typeof body.tag === "string" ? body.tag.trim() : "",
            stock: parsedStock
        };
        products.push(newProduct);
        await saveProducts(env, products);
        return json(201, newProduct);
    }

    if (method === "PUT" && productMatch) {
        const id = parsePositiveId(productMatch[1]);
        const products = await loadProducts(env);
        const index = products.findIndex(p => p.id === id);
        if (index === -1) return json(404, { error: "Produit introuvable" });
        const current = products[index];
        const nextName = body.name !== undefined ? (typeof body.name === "string" ? body.name.trim() : "") : current.name;
        const nextCategory = body.category !== undefined ? (typeof body.category === "string" ? body.category.trim() : "") : current.category;
        const nextPrice = body.price !== undefined ? parsePositivePrice(body.price) : current.price;
        const nextStock = body.stock !== undefined ? parseNonNegativeInt(body.stock) : current.stock;
        if (!nextName || !nextCategory || nextPrice === null) {
            return json(400, { error: "Nom, catégorie et prix valide requis" });
        }
        if (nextStock === null) return json(400, { error: "Stock invalide (entier >= 0 requis)" });
        products[index] = {
            ...current,
            name: nextName,
            price: nextPrice,
            category: nextCategory,
            gender: body.gender !== undefined ? (typeof body.gender === "string" ? body.gender.trim() : "") : current.gender,
            image: body.image !== undefined ? normalizeImagePath(body.image) : current.image,
            backImage: body.backImage !== undefined ? normalizeImagePath(body.backImage) : current.backImage,
            tag: body.tag !== undefined ? (typeof body.tag === "string" ? body.tag.trim() : "") : current.tag,
            stock: nextStock
        };
        await saveProducts(env, products);
        return json(200, products[index]);
    }

    if (method === "DELETE" && productMatch) {
        const id = parsePositiveId(productMatch[1]);
        const products = await loadProducts(env);
        const index = products.findIndex(p => p.id === id);
        if (index === -1) return json(404, { error: "Produit introuvable" });
        const removed = products.splice(index, 1)[0];
        await saveProducts(env, products);
        return json(200, { success: true, removed });
    }

    if (method === "POST" && path === "/admin/upload") {
        if (!env.IMAGES && !env.DATA) return json(503, { error: "Stockage images non configuré" });
        let form;
        try {
            form = await request.formData();
        } catch (e) {
            return json(400, { error: "Fichier invalide" });
        }
        const file = form.get("image");
        if (!file || typeof file === "string") return json(400, { error: "Aucun fichier" });
        if (!IMAGE_TYPES.has(file.type)) return json(400, { error: "Seules les images JPEG, PNG, WebP et GIF sont acceptées" });
        if (file.size > 5 * 1024 * 1024) return json(400, { error: "Image trop volumineuse (5 Mo maximum)" });
        const match = String(file.name || "").toLowerCase().match(/\.(jpe?g|png|webp|gif)$/);
        const ext = match ? (match[1] === "jpeg" ? ".jpg" : "." + match[1]) : (file.type === "image/png" ? ".png" : file.type === "image/webp" ? ".webp" : file.type === "image/gif" ? ".gif" : ".jpg");
        const filename = Date.now() + "-" + Math.round(Math.random() * 1e9) + ext;
        const data = await file.arrayBuffer();
        if (env.IMAGES) {
            await env.IMAGES.put(filename, data, { httpMetadata: { contentType: file.type } });
        } else {
            await env.DATA.put("img:" + filename, data);
            await env.DATA.put("imgtype:" + filename, file.type);
        }
        return json(200, { filename, url: "/images/" + filename });
    }

    if (method === "GET" && path === "/admin/orders") {
        const orders = await loadOrders(env);
        return json(200, orders.slice().reverse());
    }

    if (method === "PATCH" && orderMatch) {
        const id = parsePositiveId(orderMatch[1]);
        const orders = await loadOrders(env);
        const order = orders.find(o => o.id === id);
        if (!order) return json(404, { error: "Commande introuvable" });
        const status = body.status;
        if (typeof status !== "string" || !ALLOWED_ORDER_STATUSES.has(status.trim())) {
            return json(400, { error: "Statut de commande invalide" });
        }
        order.status = status.trim();
        await saveOrders(env, orders);
        return json(200, order);
    }

    return json(404, { error: "Route introuvable" });
}
