// ==================================
// DETERMINATION - BOUTIQUE
// ==================================

// NUMÉRO WHATSAPP
const WHATSAPP_NUMBER = "221774620421";
const API_URL = "http://localhost:3000/api";

// ÉTAT DU SITE
let cart = [];
let activeCategory = "tout";
let products = [];

// ÉLÉMENTS HTML
const productGrid = document.getElementById("product-grid");
const cartPanel = document.getElementById("cart-panel");
const overlay = document.getElementById("overlay");
const cartItems = document.getElementById("cart-items");
const cartCount = document.getElementById("cart-count");
const cartTotal = document.getElementById("cart-total");

// FORMAT DES PRIX
function formatPrice(price) {
    return Number(price || 0).toLocaleString("fr-FR") + " FCFA";
}

// CHEMIN DES IMAGES
function imageUrl(path) {
    if (!path) return "";
    if (path.startsWith("http")) return path;
    return "http://localhost:3000/images/" + path.replace(/^images\//, "");
}

// CHARGEMENT DES PRODUITS DEPUIS LE BACK END
async function loadProducts() {
    try {
        const response = await fetch(`${API_URL}/products`);
        products = await response.json();
        displayProducts();
    } catch (error) {
        console.error("Erreur chargement produits:", error);
        productGrid.innerHTML = "<p>Impossible de charger les produits. Vérifiez que le serveur est démarré.</p>";
    }
}

// AFFICHER LES PRODUITS
function displayProducts() {
    if (!productGrid) return;

    const searchInputEl = document.getElementById("search-input");
    const search = searchInputEl ? searchInputEl.value.toLowerCase().trim() : "";

    const filteredProducts = products.filter(product => {
        const matchesSearch = product.name.toLowerCase().includes(search);
        const matchesCategory =
            activeCategory === "tout" ||
            product.category === activeCategory ||
            (activeCategory === "basic" && (product.category.includes("basic") || product.category === "long-sleeved")) ||
            product.gender === activeCategory;

        return matchesSearch && matchesCategory;
    });

    if (filteredProducts.length === 0) {
        productGrid.innerHTML = "<p>Aucun produit trouvé.</p>";
        return;
    }

    productGrid.innerHTML = filteredProducts.map(product => {
        const metaText = [product.category, product.gender]
            .filter(Boolean)
            .map(v => v.toUpperCase())
            .join(" · ");

        return `
            <article class="product-card">
                <div class="product-image">
                    ${product.image ? `
                        <img class="front-image"
                             src="${imageUrl(product.image)}"
                             alt="${product.name} - devant"
                             onerror="this.remove()">
                    ` : ""}

                    ${product.backImage ? `
                        <img class="back-image"
                             src="${imageUrl(product.backImage)}"
                             alt="${product.name} - derrière"
                             onerror="this.remove()">
                    ` : ""}

                    ${product.tag ? `
                        <span class="product-tag">${product.tag}</span>
                    ` : ""}

                    ${product.stock !== undefined && product.stock <= 0 ? `
                        <span class="product-tag" style="background:#ff4444;color:white;">RUPTURE DE STOCK</span>
                    ` : ""}

                    <button class="add-button" type="button" data-add="${product.id}" ${product.stock !== undefined && product.stock <= 0 ? 'disabled' : ''}>
                        ${product.stock !== undefined && product.stock <= 0 ? 'RUPTURE DE STOCK' : 'AJOUTER AU PANIER +'}
                    </button>
                </div>

                <div class="product-info">
                    ${metaText ? `<small>${metaText}</small>` : ""}
                    <h3>${product.name}</h3>
                    <p>${formatPrice(product.price)}</p>

                    ${product.category === "bonnet" || product.category === "sac-a-dos" ? "" : `
                    <label>
                        <select class="size-select"
                            data-size="${product.id}"
                            aria-label="Choisir une taille pour ${product.name}">
                            <option value="S">Taille S</option>
                            <option value="M" selected>Taille M</option>
                            <option value="L">Taille L</option>
                            <option value="XL">Taille XL</option>
                            <option value="XXL">Taille XXL</option>
                        </select>
                    </label>
`}

                </div>
            </article>
        `;
    }).join("");
}

// CHARGEMENT DU PANIER DEPUIS LE BACK END
async function loadCart() {
    try {
        const response = await fetch(`${API_URL}/cart`);
        cart = await response.json();
        updateCart();
    } catch (error) {
        console.error("Erreur chargement panier:", error);
    }
}

// AJOUT AU PANIER
async function addToCart(productId, size) {
    try {
        const response = await fetch(`${API_URL}/cart/add`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: productId, size, quantity: 1 })
        });
        cart = await response.json();
        updateCart();
        openCart();
    } catch (error) {
        console.error("Erreur ajout panier:", error);
        alert("Erreur lors de l'ajout au panier. Vérifiez que le serveur est démarré.");
    }
}

// MISE À JOUR DU PANIER (affichage)
async function updateCart() {
    try {
        const response = await fetch(`${API_URL}/cart`);
        cart = await response.json();
    } catch (error) {
        console.error("Erreur refresh panier:", error);
        return;
    }

    const totalQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);
    const totalPrice = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

    if (cartCount) cartCount.textContent = totalQuantity;
    if (cartTotal) cartTotal.textContent = formatPrice(totalPrice);

    const checkoutBtn = document.getElementById("checkout-button");
    if (checkoutBtn) checkoutBtn.disabled = cart.length === 0;

    if (!cartItems) return;

    if (cart.length === 0) {
        cartItems.innerHTML = '<p class="empty-cart">Ton panier est vide.</p>';
        return;
    }

    cartItems.innerHTML = cart.map(item => `
        <div class="cart-item">
             ${item.image ? `<img src="${imageUrl(item.image)}" alt="${item.name}" onerror="this.remove()">` : ""}

            <div class="cart-item-info">
                <h3>${item.name}</h3>
                <p>Taille : ${item.size}</p>
                <p>${formatPrice(item.price)}</p>

                <div class="quantity-controls">
                    <button type="button" data-minus="${item.id}" data-item-size="${item.size}">−</button>
                    <span>${item.quantity}</span>
                    <button type="button" data-plus="${item.id}" data-item-size="${item.size}">+</button>
                </div>

                <button type="button" class="remove-item" data-remove="${item.id}" data-item-size="${item.size}">
                    Supprimer
                </button>
            </div>
        </div>
    `).join("");
}

// MODIFIER LES QUANTITÉS
async function changeQuantity(id, size, delta) {
    try {
        const item = cart.find(p => p.id === id && p.size === size);
        if (!item) return;

        const newQuantity = item.quantity + delta;
        const response = await fetch(`${API_URL}/cart/update`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, size, quantity: newQuantity })
        });
        cart = await response.json();
        updateCart();
    } catch (error) {
        console.error("Erreur modification quantité:", error);
    }
}

async function removeFromCart(id, size) {
    try {
        const response = await fetch(`${API_URL}/cart/remove`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, size })
        });
        cart = await response.json();
        updateCart();
    } catch (error) {
        console.error("Erreur suppression:", error);
    }
}

// OUVRIR LE PANIER
function openCart() {
    if (cartPanel) cartPanel.classList.add("open");
    if (overlay) overlay.classList.add("show");
}

// FERMER LE PANIER
function closeCart() {
    if (cartPanel) cartPanel.classList.remove("open");
    if (overlay) overlay.classList.remove("show");
}

// FILTRES
document.querySelectorAll(".category-btn").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".category-btn")
            .forEach(btn => btn.classList.remove("active"));

        button.classList.add("active");
        activeCategory = button.dataset.category || "tout";
        displayProducts();
    });
});

// LIENS HOMME ET FEMME DU MENU
document.querySelectorAll("[data-category-link]").forEach(link => {
    link.addEventListener("click", () => {
        activeCategory = link.dataset.categoryLink || "tout";

        document.querySelectorAll(".category-btn").forEach(btn => {
            btn.classList.toggle(
                "active",
                btn.dataset.category === activeCategory
            );
        });

        displayProducts();
    });
});

// RECHERCHE
const searchInput = document.getElementById("search-input");
const searchToggle = document.getElementById("search-toggle");

if (searchInput) {
    searchInput.addEventListener("input", displayProducts);
}

if (searchToggle) {
    searchToggle.addEventListener("click", () => {
        const searchArea = document.getElementById("search-area");
        if (searchArea) searchArea.classList.toggle("show");
        if (searchInput) searchInput.focus();
    });
}

// AJOUTER AU PANIER (clic sur le bouton produit)
if (productGrid) {
    productGrid.addEventListener("click", event => {
        const button = event.target.closest("[data-add]");
        if (!button) return;

        const productId = Number(button.dataset.add);
        const sizeSelect = document.querySelector(`[data-size="${productId}"]`);
        const size = sizeSelect ? sizeSelect.value : "M";

        // Animation
        const originalHtml = button.innerHTML;
        button.innerHTML = "AJOUTÉ ✓";
        button.classList.add("added");
        setTimeout(() => {
            button.innerHTML = originalHtml;
            button.classList.remove("added");
        }, 1000);

        const cartBtn = document.getElementById("cart-toggle");
        if (cartBtn) {
            cartBtn.classList.add("shake");
            setTimeout(() => cartBtn.classList.remove("shake"), 400);
        }

        addToCart(productId, size);
    });
}

// CONTRÔLES PANIER (quantité / supprimer)
if (cartItems) {
    cartItems.addEventListener("click", async event => {
        const button = event.target.closest("button");
        if (!button) return;

        const id = Number(
            button.dataset.plus ||
            button.dataset.minus ||
            button.dataset.remove
        );
        const size = button.dataset.itemSize;

        if (button.hasAttribute("data-plus")) {
            await changeQuantity(id, size, 1);
        }

        if (button.hasAttribute("data-minus")) {
            await changeQuantity(id, size, -1);
        }

        if (button.hasAttribute("data-remove")) {
            await removeFromCart(id, size);
        }
    });
}

// PANIER TOGGLE
const cartToggle = document.getElementById("cart-toggle");
const closeCartBtn = document.getElementById("close-cart");

if (cartToggle) cartToggle.addEventListener("click", openCart);
if (closeCartBtn) closeCartBtn.addEventListener("click", closeCart);
if (overlay) overlay.addEventListener("click", closeCart);

// COMMANDE WHATSAPP
const checkoutBtn = document.getElementById("checkout-button");
const customerForm = document.getElementById("customer-form");
const confirmOrderBtn = document.getElementById("confirm-order");
const cancelOrderBtn = document.getElementById("cancel-order");

if (checkoutBtn) {
    checkoutBtn.addEventListener("click", async () => {
        if (cart.length === 0) return;

        checkoutBtn.style.display = "none";
        customerForm.style.display = "block";
    });
}

if (cancelOrderBtn) {
    cancelOrderBtn.addEventListener("click", () => {
        customerForm.style.display = "none";
        checkoutBtn.style.display = "block";
    });
}

if (confirmOrderBtn) {
    confirmOrderBtn.addEventListener("click", async () => {
        if (cart.length === 0) return;

        const name = document.getElementById("customer-name").value.trim();
        const address = document.getElementById("customer-address").value.trim();
        const location = document.getElementById("customer-location") ? document.getElementById("customer-location").value.trim() : "";

        if (!name || !address) {
            alert("Remplis tous les champs avant de commander.");
            return;
        }

        try {
            const response = await fetch(`${API_URL}/orders`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, address, location })
            });
            const data = await response.json();

            if (data.success) {
                window.open(data.whatsappUrl, "_blank");
                updateCart();
                closeCart();
                alert("Commande envoyée ! Payez via Wave au 221774620421 et envoyez le reçu sur WhatsApp.");
            } else {
                alert(data.error || "Erreur lors de la commande.");
            }
        } catch (error) {
            console.error("Erreur commande:", error);
            alert("Erreur lors de la commande. Vérifiez que le serveur est démarré.");
        }
    });
}

// LOCALISATION
const useLocationBtn = document.getElementById("use-location");
if (useLocationBtn) {
    useLocationBtn.addEventListener("click", () => {
        if (!navigator.geolocation) {
            alert("La géolocalisation n'est pas supportée par ton navigateur.");
            return;
        }
        useLocationBtn.textContent = "Recherche...";
        useLocationBtn.disabled = true;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const { latitude, longitude } = pos.coords;
                const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
                document.getElementById("customer-location").value = mapsUrl;
                document.getElementById("location-hint").textContent = "Position capturée ✓";
                document.getElementById("location-hint").style.color = "#00c851";
                useLocationBtn.textContent = "📍 Position capturée";
                useLocationBtn.disabled = false;
            },
            (err) => {
                alert("Impossible de récupérer ta position. Saisis ton adresse manuellement.");
                useLocationBtn.textContent = "📍 Ma position";
                useLocationBtn.disabled = false;
            },
            { enableHighAccuracy: true }
        );
    });
}

// MENU MOBILE
const menuToggle = document.getElementById("menu-toggle");
if (menuToggle) {
    menuToggle.addEventListener("click", () => {
        const nav = document.querySelector(".navigation");
        if (nav) nav.classList.toggle("show");
    });
}

// FERMER LE MENU APRÈS UN CLIC
document.querySelectorAll(".navigation a").forEach(link => {
    link.addEventListener("click", () => {
        const nav = document.querySelector(".navigation");
        if (nav) nav.classList.remove("show");
    });
});

// BOUTON RETOUR EN HAUT
const scrollTopBtn = document.getElementById("scroll-top");
if (scrollTopBtn) {
    scrollTopBtn.classList.add("show");

    scrollTopBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
}

// LANCEMENT
loadProducts();
loadCart();
updateCart();
