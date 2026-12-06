const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
});
app.use(express.json({ limit: '1mb' }));
app.use('/images', express.static(path.join(__dirname, 'images'), { dotfiles: 'ignore' }));

const PUBLIC_FILES = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/style.css': 'style.css',
    '/script.js': 'script.js',
    '/privacy.html': 'privacy.html',
    '/login.html': 'login.html',
    '/admin': 'login.html',
    '/admin.html': 'admin.html'
};

Object.entries(PUBLIC_FILES).forEach(([route, file]) => {
    app.get(route, (req, res) => {
        res.sendFile(path.join(__dirname, file));
    });
});

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'products.json');
const ORDERS_FILE = path.join(__dirname, 'orders.json');
const CARTS_FILE = path.join(__dirname, 'carts.json');
const WHATSAPP_NUMBER = (process.env.WHATSAPP_NUMBER || '221774620421').replace(/\D/g, '');
const WAVE_NUMBER = process.env.WAVE_NUMBER || WHATSAPP_NUMBER;
const isProd = process.env.NODE_ENV === 'production';
const ADMIN_USER = process.env.ADMIN_USER || (isProd ? '' : 'admin');
const ADMIN_PASS = process.env.ADMIN_PASS || (isProd ? '' : 'admin123');
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;
const ACCESSORY_CATEGORIES = new Set(['bonnet', 'sac-a-dos']);
const ALLOWED_SIZES = new Set(['S', 'M', 'L', 'XL', 'XXL']);
const ALLOWED_ORDER_STATUSES = new Set(['En attente', 'Confirmée', 'Livrée', 'Annulée']);
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const adminTokens = new Map();
const loginAttempts = new Map();
let products = [];
let orders = [];
let carts = {};

function readJson(file, fallback) {
    if (!fs.existsSync(file)) return fallback;
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
        return fallback;
    }
}

function writeJson(file, data) {
    const tmpFile = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2));
    fs.renameSync(tmpFile, file);
}

function defaultProducts() {
    return [
        { id: 1, name: "DETERMINATION ORIGINAL TEE NOIR", price: 12000, category: "tshirt", gender: "mixte", image: "images/tshirt-devant.png", backImage: "images/tshirt-derriere-2.png", tag: "", stock: 10 },
        { id: 2, name: "Urban Hoodie", price: 15000, category: "hoodie", gender: "mixte", image: "images/pull-gris.png", backImage: "images/pull-gris-2.png", tag: "", stock: 10 },
        { id: 13, name: "Urban Hoodie Classic", price: 15000, category: "hoodie", gender: "mixte", image: "images/pull.png", backImage: "images/pull2.png", tag: "", stock: 10 }
    ];
}

function loadStore() {
    products = readJson(DATA_FILE, defaultProducts());
    orders = readJson(ORDERS_FILE, []);
    carts = readJson(CARTS_FILE, {});
}

function saveProducts() {
    writeJson(DATA_FILE, products);
}

function saveOrders() {
    writeJson(ORDERS_FILE, orders);
}

function saveCarts() {
    writeJson(CARTS_FILE, carts);
}

function parseCookies(req) {
    const header = req.headers.cookie || '';
    const out = {};
    header.split(';').forEach(part => {
        const idx = part.indexOf('=');
        if (idx === -1) return;
        const key = part.slice(0, idx).trim();
        const value = part.slice(idx + 1).trim();
        if (key) out[key] = decodeURIComponent(value);
    });
    return out;
}

function getCartSession(req, res) {
    if (req.cartSid) return req.cartSid;
    const cookies = parseCookies(req);
    let sid = cookies.cart_sid;
    if (!sid || !/^[a-f0-9]{32}$/i.test(sid)) {
        sid = crypto.randomBytes(16).toString('hex');
        res.setHeader('Set-Cookie', `cart_sid=${sid}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`);
    }
    req.cartSid = sid;
    return sid;
}

function sessionCart(req, res, create = false) {
    const sid = getCartSession(req, res);
    if (!Array.isArray(carts[sid])) {
        if (!create) return [];
        carts[sid] = [];
    }
    return carts[sid];
}

function syncCart(cart) {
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

function extractToken(req) {
    const header = req.headers.authorization || '';
    return header.replace(/^Bearer\s+/i, '').trim();
}

function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const hashA = crypto.createHash('sha256').update(a).digest();
    const hashB = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(hashA, hashB);
}

function requireAuth(req, res, next) {
    const token = extractToken(req);
    const session = adminTokens.get(token);
    if (!token || !session || session.expiresAt < Date.now()) {
        if (token) adminTokens.delete(token);
        return res.status(401).json({ error: 'Non autorisé' });
    }
    next();
}

function formatPrice(price) {
    return Number(price || 0).toLocaleString('fr-FR') + ' FCFA';
}

function isAccessory(product) {
    return ACCESSORY_CATEGORIES.has(product.category);
}

function resolveSize(product, size) {
    if (isAccessory(product)) return 'Unique';
    if (size === undefined || size === null || size === '') return 'M';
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
    return cart
        .filter(item => item.id === productId)
        .reduce((sum, item) => sum + item.quantity, 0);
}

function normalizeImagePath(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed || trimmed.includes('..')) return '';
    if (trimmed.startsWith('images/') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/images/')) {
        return trimmed;
    }
    return 'images/' + trimmed.replace(/^\/+/, '');
}

loadStore();

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, 'images')),
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const ext = path.extname(file.originalname).toLowerCase() || '.png';
        cb(null, unique + ext);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (IMAGE_TYPES.has(file.mimetype)) return cb(null, true);
        cb(new Error('Seules les images JPEG, PNG, WebP et GIF sont acceptées'));
    }
});

app.get('/api/config', (req, res) => {
    res.json({ whatsappNumber: WHATSAPP_NUMBER, waveNumber: WAVE_NUMBER });
});

app.get('/api/products', (req, res) => {
    res.json(products.map(publicProduct));
});

app.post('/admin/login', (req, res) => {
    const { username, password } = req.body || {};
    if (!ADMIN_USER || !ADMIN_PASS) {
        return res.status(503).json({ error: 'Admin non configuré. Définissez ADMIN_USER et ADMIN_PASS.' });
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const record = loginAttempts.get(clientIp);
    if (record && record.resetAt > now && record.count >= MAX_LOGIN_ATTEMPTS) {
        return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' });
    }

    if (safeEqual(username, ADMIN_USER) && safeEqual(password, ADMIN_PASS)) {
        loginAttempts.delete(clientIp);
        for (const [k, v] of adminTokens.entries()) {
            if (v.expiresAt < now) adminTokens.delete(k);
        }
        const token = crypto.randomBytes(32).toString('hex');
        adminTokens.set(token, { expiresAt: now + TOKEN_TTL_MS });
        return res.json({ success: true, token });
    }

    const nextCount = record && record.resetAt > now ? record.count + 1 : 1;
    const resetAt = record && record.resetAt > now ? record.resetAt : now + LOGIN_WINDOW_MS;
    loginAttempts.set(clientIp, { count: nextCount, resetAt });
    res.status(401).json({ error: 'Identifiants incorrects' });
});

app.post('/admin/logout', (req, res) => {
    adminTokens.delete(extractToken(req));
    res.json({ success: true });
});

app.get('/admin/products', requireAuth, (req, res) => {
    res.json(products);
});

app.post('/admin/products', requireAuth, (req, res) => {
    const { name, price, category, gender, image, backImage, tag, stock } = req.body || {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedCategory = typeof category === 'string' ? category.trim() : '';
    const parsedPrice = parsePositivePrice(price);
    const parsedStock = stock !== undefined && stock !== '' ? parseNonNegativeInt(stock) : 0;

    if (!trimmedName || !trimmedCategory || parsedPrice === null) {
        return res.status(400).json({ error: 'Nom, catégorie et prix valide requis' });
    }
    if (parsedStock === null) {
        return res.status(400).json({ error: 'Stock invalide (entier >= 0 requis)' });
    }

    const newId = products.length > 0 ? Math.max(...products.map(p => p.id)) + 1 : 1;
    const newProduct = {
        id: newId,
        name: trimmedName,
        price: parsedPrice,
        category: trimmedCategory,
        gender: typeof gender === 'string' ? gender.trim() : '',
        image: normalizeImagePath(image),
        backImage: normalizeImagePath(backImage),
        tag: typeof tag === 'string' ? tag.trim() : '',
        stock: parsedStock
    };
    products.push(newProduct);
    saveProducts();
    res.status(201).json(newProduct);
});

app.put('/admin/products/:id', requireAuth, (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Identifiant invalide' });
    const index = products.findIndex(p => p.id === id);
    if (index === -1) return res.status(404).json({ error: 'Produit introuvable' });

    const { name, price, category, gender, image, backImage, tag, stock } = req.body || {};
    const nextName = name !== undefined ? (typeof name === 'string' ? name.trim() : '') : products[index].name;
    const nextCategory = category !== undefined ? (typeof category === 'string' ? category.trim() : '') : products[index].category;
    const nextPrice = price !== undefined ? parsePositivePrice(price) : products[index].price;
    const nextStock = stock !== undefined ? parseNonNegativeInt(stock) : products[index].stock;

    if (!nextName || !nextCategory || nextPrice === null) {
        return res.status(400).json({ error: 'Nom, catégorie et prix valide requis' });
    }
    if (nextStock === null) {
        return res.status(400).json({ error: 'Stock invalide (entier >= 0 requis)' });
    }

    products[index] = {
        ...products[index],
        name: nextName,
        price: nextPrice,
        category: nextCategory,
        gender: gender !== undefined ? (typeof gender === 'string' ? gender.trim() : '') : products[index].gender,
        image: image !== undefined ? normalizeImagePath(image) : products[index].image,
        backImage: backImage !== undefined ? normalizeImagePath(backImage) : products[index].backImage,
        tag: tag !== undefined ? (typeof tag === 'string' ? tag.trim() : '') : products[index].tag,
        stock: nextStock
    };
    saveProducts();
    res.json(products[index]);
});

app.delete('/admin/products/:id', requireAuth, (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Identifiant invalide' });
    const index = products.findIndex(p => p.id === id);
    if (index === -1) return res.status(404).json({ error: 'Produit introuvable' });
    const removed = products.splice(index, 1)[0];
    saveProducts();
    res.json({ success: true, removed });
});

app.post('/admin/upload', requireAuth, (req, res) => {
    upload.single('image')(req, res, (err) => {
        if (err) {
            const msg = err.code === 'LIMIT_FILE_SIZE'
                ? 'Image trop volumineuse (5 Mo maximum)'
                : (err.message || 'Upload refusé');
            return res.status(400).json({ error: msg });
        }
        if (!req.file) return res.status(400).json({ error: 'Aucun fichier' });
        res.json({ filename: req.file.filename, url: '/images/' + req.file.filename });
    });
});

app.get('/admin/orders', requireAuth, (req, res) => {
    res.json(orders.slice().reverse());
});

app.patch('/admin/orders/:id', requireAuth, (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (id === null) return res.status(400).json({ error: 'Identifiant invalide' });
    const order = orders.find(o => o.id === id);
    if (!order) return res.status(404).json({ error: 'Commande introuvable' });

    const { status } = req.body || {};
    if (typeof status !== 'string' || !ALLOWED_ORDER_STATUSES.has(status.trim())) {
        return res.status(400).json({ error: 'Statut de commande invalide' });
    }
    order.status = status.trim();
    saveOrders();
    res.json(order);
});

app.get('/api/cart', (req, res) => {
    const sid = getCartSession(req, res);
    const existing = Array.isArray(carts[sid]) ? carts[sid] : [];
    if (existing.length === 0) return res.json([]);
    const { synced, changed } = syncCart(existing);
    if (changed) {
        if (synced.length === 0) delete carts[sid];
        else carts[sid] = synced;
        saveCarts();
    }
    res.json(synced);
});

app.post('/api/cart/add', (req, res) => {
    const { id, quantity = 1, size: rawSize } = req.body || {};
    const productId = parsePositiveId(id);
    const product = productId ? products.find(p => p.id === productId) : null;
    if (!product) return res.status(404).json({ error: 'Produit introuvable' });

    const size = resolveSize(product, rawSize);
    if (!size) return res.status(400).json({ error: 'Taille invalide' });

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) {
        return res.status(400).json({ error: 'Quantité invalide' });
    }

    const cart = sessionCart(req, res, true);
    const available = productStock(product);
    const already = cartQtyForProduct(cart, product.id);

    if (available <= 0) {
        return res.status(400).json({ error: 'Produit en rupture de stock' });
    }
    if (already + qty > available) {
        return res.status(400).json({ error: 'Stock insuffisant' });
    }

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
    saveCarts();
    res.json(cart);
});

app.post('/api/cart/update', (req, res) => {
    const { id, size, quantity } = req.body || {};
    const productId = parsePositiveId(id);
    if (!productId || typeof size !== 'string' || !size.trim()) {
        return res.status(400).json({ error: 'Paramètres invalides' });
    }

    const nextQty = Number(quantity);
    if (!Number.isInteger(nextQty)) {
        return res.status(400).json({ error: 'Quantité invalide' });
    }

    const sid = getCartSession(req, res);
    const cart = sessionCart(req, res);
    const item = cart.find(i => i.id === productId && i.size === size);
    if (!item) return res.status(404).json({ error: 'Article introuvable' });

    const product = products.find(p => p.id === item.id);
    if (nextQty <= 0) {
        const nextCart = cart.filter(i => !(i.id === item.id && i.size === item.size));
        if (nextCart.length === 0) delete carts[sid];
        else carts[sid] = nextCart;
        saveCarts();
        return res.json(nextCart);
    }

    const others = cart
        .filter(i => i.id === item.id && i.size !== item.size)
        .reduce((sum, i) => sum + i.quantity, 0);
    const available = product ? productStock(product) : item.quantity;
    if (others + nextQty > available) {
        return res.status(400).json({ error: 'Stock insuffisant' });
    }

    item.quantity = nextQty;
    if (product) {
        item.price = product.price;
        item.name = product.name;
        item.image = product.image;
    }
    saveCarts();
    res.json(cart);
});

app.post('/api/cart/remove', (req, res) => {
    const { id, size } = req.body || {};
    const productId = parsePositiveId(id);
    if (!productId || typeof size !== 'string') {
        return res.status(400).json({ error: 'Paramètres invalides' });
    }
    const sid = getCartSession(req, res);
    const nextCart = (carts[sid] || []).filter(i => !(i.id === productId && i.size === size));
    if (nextCart.length === 0) delete carts[sid];
    else carts[sid] = nextCart;
    saveCarts();
    res.json(nextCart);
});

app.post('/api/orders', (req, res) => {
    const { name, address, location } = req.body || {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedAddress = typeof address === 'string' ? address.trim() : '';
    const trimmedLocation = typeof location === 'string' ? location.trim() : '';

    if (!trimmedName || (!trimmedAddress && !trimmedLocation)) {
        return res.status(400).json({ error: 'Nom et adresse ou localisation requis' });
    }

    const sid = getCartSession(req, res);
    const cart = carts[sid] || [];
    if (cart.length === 0) {
        return res.status(400).json({ error: 'Panier vide' });
    }

    for (const item of cart) {
        const product = products.find(p => p.id === item.id);
        if (!product) return res.status(400).json({ error: 'Produit introuvable : ' + item.name });
        if (!Number.isInteger(item.quantity) || item.quantity < 1) {
            return res.status(400).json({ error: 'Quantité invalide pour ' + product.name });
        }
        if (cartQtyForProduct(cart, item.id) > productStock(product)) {
            return res.status(400).json({ error: 'Stock insuffisant pour ' + product.name });
        }
    }

    const deducted = new Set();
    for (const item of cart) {
        if (deducted.has(item.id)) continue;
        const product = products.find(p => p.id === item.id);
        product.stock = productStock(product) - cartQtyForProduct(cart, item.id);
        deducted.add(item.id);
    }
    saveProducts();

    const orderId = orders.length > 0 ? Math.max(...orders.map(o => o.id)) + 1 : 1;
    const snapshot = cart.map(item => {
        const product = products.find(p => p.id === item.id);
        return {
            id: item.id,
            name: product.name,
            size: item.size,
            quantity: item.quantity,
            price: product.price
        };
    });
    const total = snapshot.reduce((sum, item) => sum + item.price * item.quantity, 0);

    let message = 'Bonjour DETERMINATION ! Je souhaite commander :\n\n';
    snapshot.forEach(item => {
        const sizeLabel = item.size === 'Unique' ? 'Taille unique' : 'Taille ' + item.size;
        message += `${item.name} | ${sizeLabel} | Quantité ${item.quantity} | ${formatPrice(item.price * item.quantity)}\n`;
    });
    message += `\nTOTAL : ${formatPrice(total)}`;
    message += '\n\n---\n';
    message += `Nom : ${trimmedName}\n`;
    if (trimmedAddress) message += `Adresse : ${trimmedAddress}\n`;
    if (trimmedLocation) message += `Localisation : ${trimmedLocation}\n`;
    message += '\n---\n';
    message += 'PAIEMENT VIA WAVE :\n';
    message += `Numéro Wave : ${WAVE_NUMBER}\n`;
    message += `Montant à payer : ${formatPrice(total)}\n`;
    message += 'Après le paiement, envoyez le reçu sur ce WhatsApp.\n\n';
    message += 'Merci de confirmer ma commande.';

    const url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(message);

    orders.push({
        id: orderId,
        createdAt: new Date().toISOString(),
        status: 'En attente',
        name: trimmedName,
        address: trimmedAddress,
        location: trimmedLocation,
        items: snapshot,
        total
    });
    saveOrders();

    delete carts[sid];
    saveCarts();

    res.json({ success: true, whatsappUrl: url, total, orderId, waveNumber: WAVE_NUMBER });
});

app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({ error: 'JSON invalide' });
    }
    console.error(err);
    res.status(500).json({ error: 'Erreur interne du serveur' });
});

app.listen(PORT, () => {
    if (!ADMIN_USER || !ADMIN_PASS) {
        console.warn('ADMIN_USER / ADMIN_PASS non définis : connexion admin désactivée.');
    } else if (!process.env.ADMIN_PASS) {
        console.warn('Mot de passe admin par défaut. Définissez ADMIN_PASS avant une mise en ligne.');
    }
    console.log(`Serveur DETERMINATION sur http://localhost:${PORT}`);
});
