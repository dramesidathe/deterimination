const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));
app.use('/images', express.static(path.join(__dirname, 'images')));

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'products.json');

// ---------- UPLOAD IMAGES ----------
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, 'images'));
    },
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const ext = path.extname(file.originalname);
        cb(null, unique + ext);
    }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

app.post('/admin/upload', requireAuth, upload.single('image'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Aucun fichier' });
    res.json({ filename: req.file.filename, url: '/images/' + req.file.filename });
});

// ---------- PERSISTENCE ----------
function loadProducts() {
    if (!fs.existsSync(DATA_FILE)) {
        return defaultProducts();
    }
    try {
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        return JSON.parse(data);
    } catch (e) {
        return defaultProducts();
    }
}

function saveProducts(products) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(products, null, 2));
}

function defaultProducts() {
    return [
        { id: 1, name: "DETERMINATION ORIGINAL TEE", price: 11000, category: "tshirt", gender: "", image: "images/tshirt-devant.png", backImage: "images/tshirt-derriere (2).png", tag: "", stock: 10 },
        { id: 2, name: "Urban Hoodie", price: 15000, category: "hoodie", gender: "", image: "images/pull gris.png", backImage: "images/pull gris (2).png", tag: "", stock: 10 },
        { id: 13, name: "Urban Hoodie", price: 15000, category: "hoodie", gender: "", image: "images/pull.png", backImage: "images/pull2.png", tag: "", stock: 10 },
        { id: 3, name: "Women's Basic", price: 6000, category: "long-sleeved", gender: "", image: "images/basic-rose.png", backImage: "images/basic-rose.png", tag: "ESSENTIAL", stock: 10 },
        { id: 4, name: "Women's Basic", price: 6000, category: "long-sleeved", gender: "", image: "images/basic-noir.png", backImage: "images/basic-noir.png", tag: "ESSENTIAL", stock: 10 },
        { id: 11, name: "Women's Basic Rose", price: 5000, category: "short-sleeved basic", gender: "", image: "images/basic-rose manche courte.png", backImage: "images/basic-rose manche courte.png", tag: "ESSENTIAL", stock: 10 },
        { id: 12, name: "Women's Basic Rose", price: 5000, category: "short-sleeved basic", gender: "", image: "images/basic-noir manche courte.png", backImage: "images/basic-noir manche courte.png", tag: "ESSENTIAL", stock: 10 },
        { id: 5, name: "Women's Basic", price: 5000, category: "short-sleeved basic", gender: "", image: "images/basic-noir manche courte(2).png", backImage: "images/basic-noir manche courte(2).png", tag: "PREMIUM", stock: 10 },
        { id: 6, name: "Women's Basic", price: 5000, category: "short-sleeved basic", gender: "", image: "images/basic-blanchemanche courte(2).png", backImage: "images/basic-blanchemanche courte(2).png", tag: "", stock: 10 },
        { id: 7, name: "Oversized t-shirt", price: 9000, category: "tshirt", gender: "", image: "images/tshirt-rouge.png", backImage: "images/tshirt-rouge.png", tag: "", stock: 10 },
        { id: 8, name: "Oversized t-shirt", price: 9000, category: "tshirt", gender: "", image: "images/tshirt-blanc.png", backImage: "images/tshirt-blanc.png", tag: "", stock: 10 },
        { id: 9, name: "Oversized t-shirt", price: 9000, category: "tshirt", gender: "", image: "images/tshirt-gris.png", backImage: "images/tshirt-gris.png", tag: "", stock: 10 },
        { id: 10, name: "Oversized T-shirt", price: 9000, category: "tshirt", gender: "", image: "images/tshirt-bleu.png", backImage: "images/tshirt-bleu.png", tag: "", stock: 10 },
        { id: 14, name: "Slim Fit T-shirt Rose", price: 7000, category: "tshirt", gender: "", image: "images/Slim_Fit_rose.png", backImage: "images/Slim_Fit_rose.png", tag: "SLIM FIT", stock: 10 },
        { id: 15, name: "Slim Fit T-shirt Blanc", price: 7000, category: "tshirt", gender: "", image: "images/Slim_Fit_blanc.png", backImage: "images/Slim_Fit_blanc.png", tag: "SLIM FIT", stock: 10 },
        { id: 16, name: "Slim Fit T-shirt Gris", price: 7000, category: "tshirt", gender: "", image: "images/Slim_Fit_gris.png", backImage: "images/Slim_Fit_gris.png", tag: "SLIM FIT", stock: 10 },
        { id: 17, name: "Slim Fit T-shirt Noir", price: 7000, category: "tshirt", gender: "", image: "images/Slim_Fit_noir.png", backImage: "images/Slim_Fit_noir.png", tag: "SLIM FIT", stock: 10 },
        { id: 18, name: "Slim Fit T-shirt Bleu", price: 7000, category: "tshirt", gender: "", image: "images/Slim_Fit_Bleu.png", backImage: "images/Slim_Fit_Bleu.png", tag: "SLIM FIT", stock: 10 },
        { id: 19, name: "Sac à Dos", price: 8000, category: "sac-a-dos", gender: "", image: "images/Sac à dos.png", backImage: "images/Sac à dos.png", tag: "", stock: 10 },
        { id: 20, name: "Bonnet Noir", price: 5000, category: "bonnet", gender: "", image: "images/Bonnet noir.png", backImage: "images/Bonnet noir.png", tag: "", stock: 10 }
    ];
}

let products = loadProducts();
let cart = [];

// ---------- AUTH ----------
const ADMIN_USER = "admin";
const ADMIN_PASS = "admin123";
const adminTokens = new Set();

function requireAuth(req, res, next) {
    const token = req.headers['authorization'];
    if (!token || !adminTokens.has(token)) {
        return res.status(401).json({ error: 'Non autorisé' });
    }
    next();
}

function formatPrice(price) {
    return Number(price || 0).toLocaleString("fr-FR") + " FCFA";
}

// ---------- PRODUITS PUBLICS ----------
app.get('/api/products', (req, res) => {
    res.json(products);
});

// ---------- AUTH ----------
app.post('/admin/login', (req, res) => {
    const { username, password } = req.body;
    if (username === ADMIN_USER && password === ADMIN_PASS) {
        const token = 'token_' + Math.random().toString(36).substr(2);
        adminTokens.add(token);
        return res.json({ success: true, token });
    }
    res.status(401).json({ error: 'Identifiants incorrects' });
});

app.post('/admin/logout', (req, res) => {
    const token = req.headers['authorization'];
    adminTokens.delete(token);
    res.json({ success: true });
});

// ---------- ADMIN PRODUITS ----------
app.get('/admin/products', requireAuth, (req, res) => {
    res.json(products);
});

app.post('/admin/products', requireAuth, (req, res) => {
    const { name, price, category, gender, image, backImage, tag, stock } = req.body;
    if (!name || !price || !category) {
        return res.status(400).json({ error: 'Champs requis manquants' });
    }
    const newId = products.length > 0 ? Math.max(...products.map(p => p.id)) + 1 : 1;
    const newProduct = {
        id: newId,
        name,
        price: Number(price),
        category,
        gender: gender || '',
        image: image ? (image.startsWith('images/') || image.startsWith('http') ? image : 'images/' + image) : '',
        backImage: backImage ? (backImage.startsWith('images/') || backImage.startsWith('http') ? backImage : 'images/' + backImage) : '',
        tag: tag || '',
        stock: stock ? Number(stock) : 0
    };
    products.push(newProduct);
    saveProducts(products);
    res.status(201).json(newProduct);
});

app.put('/admin/products/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const index = products.findIndex(p => p.id === id);
    if (index === -1) return res.status(404).json({ error: 'Produit introuvable' });

    const { name, price, category, gender, image, backImage, tag, stock } = req.body;
    products[index] = {
        ...products[index],
        name: name !== undefined ? name : products[index].name,
        price: price !== undefined ? Number(price) : products[index].price,
        category: category !== undefined ? category : products[index].category,
        gender: gender !== undefined ? gender : products[index].gender,
        image: image !== undefined ? (image ? (image.startsWith('images/') || image.startsWith('http') ? image : 'images/' + image) : '') : products[index].image,
        backImage: backImage !== undefined ? (backImage ? (backImage.startsWith('images/') || backImage.startsWith('http') ? backImage : 'images/' + backImage) : '') : products[index].backImage,
        tag: tag !== undefined ? tag : products[index].tag,
        stock: stock !== undefined ? Number(stock) : products[index].stock
    };
    saveProducts(products);
    res.json(products[index]);
});

app.delete('/admin/products/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const index = products.findIndex(p => p.id === id);
    if (index === -1) return res.status(404).json({ error: 'Produit introuvable' });

    const removed = products.splice(index, 1)[0];
    saveProducts(products);
    res.json({ success: true, removed });
});

// ---------- PANIER ----------
app.get('/api/cart', (req, res) => {
    res.json(cart);
});

app.post('/api/cart/add', (req, res) => {
    const { id, size, quantity = 1 } = req.body;
    const product = products.find(p => p.id === id);
    if (!product) return res.status(404).json({ error: 'Produit introuvable' });

    const existing = cart.find(item => item.id === id && item.size === size);
    if (existing) {
        existing.quantity += quantity;
    } else {
        cart.push({ ...product, size, quantity });
    }
    res.json(cart);
});

app.post('/api/cart/update', (req, res) => {
    const { id, size, quantity } = req.body;
    const item = cart.find(i => i.id === id && i.size === size);
    if (!item) return res.status(404).json({ error: 'Article introuvable' });

    if (quantity <= 0) {
        cart = cart.filter(i => !(i.id === id && i.size === size));
    } else {
        item.quantity = quantity;
    }
    res.json(cart);
});

app.post('/api/cart/remove', (req, res) => {
    const { id, size } = req.body;
    cart = cart.filter(i => !(i.id === id && i.size === size));
    res.json(cart);
});

// ---------- COMMANDE ----------
app.post('/api/orders', (req, res) => {
    const { name, address, location } = req.body;
    if (!name || !address) {
        return res.status(400).json({ error: 'Champs manquants' });
    }
    if (cart.length === 0) {
        return res.status(400).json({ error: 'Panier vide' });
    }

    const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

    let message = "Bonjour DETERMINATION ! Je souhaite commander :\n\n";
    cart.forEach(item => {
        message += `${item.name} | Taille ${item.size} | Quantité ${item.quantity} | ${formatPrice(item.price * item.quantity)}\n`;
    });
    message += `\nTOTAL : ${formatPrice(total)}`;
    message += "\n\n---\n";
    message += `Nom : ${name}\n`;
    message += `Adresse : ${address}\n`;
    if (location) {
        message += `Localisation : ${location}\n`;
    }
    message += "\n---\n";
    message += `PAIEMENT VIA WAVE :\n`;
    message += `Numéro Wave : 221774620421\n`;
    message += `Montant à payer : ${formatPrice(total)}\n`;
    message += `Après le paiement, envoyez le reçu sur ce WhatsApp.\n\n`;
    message += "Merci de confirmer ma commande.";

    const url = "https://wa.me/221774620421?text=" + encodeURIComponent(message);

    cart = [];

    res.json({ success: true, whatsappUrl: url, total });
});

// ---------- STATIC ----------
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'login.html'));
});

app.listen(PORT, () => {
    console.log(`Serveur DETERMINATION sur http://localhost:${PORT}`);
});
