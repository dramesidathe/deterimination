// ==================================
// DETERMINATION - BOUTIQUE
// ==================================

let WHATSAPP_NUMBER = "221774620421";
let WAVE_NUMBER = "221774620421";
const API_URL = "/api";

let cart = [];
let activeCategory = "tout";
let activeSort = "default";
let products = [];
const selectedSizes = {};
const PRODUCT_SIZES = ["S", "M", "L", "XL", "XXL"];

function getSelectedSize(product) {
    if (!product) return "M";
    if (isAccessory(product)) return "Unique";
    return selectedSizes[product.id] || "M";
}

const productGrid = document.getElementById("product-grid");
const cartPanel = document.getElementById("cart-panel");
const overlay = document.getElementById("overlay");
const cartItems = document.getElementById("cart-items");
const cartCount = document.getElementById("cart-count");
const cartTotal = document.getElementById("cart-total");

function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast${type === "success" ? " toast--success" : type === "error" ? " toast--error" : ""}`;
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("show"));
    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 250);
    }, 3200);
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatPrice(price) {
    return Number(price || 0).toLocaleString("fr-FR") + " FCFA";
}

function imageUrl(path) {
    if (!path) return "";
    if (path.startsWith("http") || path.startsWith("/")) return path;
    return "/images/" + path.replace(/^images\//, "");
}

function isAccessory(product) {
    return product.category === "bonnet" || product.category === "sac-a-dos";
}

function sizeLabel(size) {
    return size === "Unique" ? "Taille unique" : "Taille : " + size;
}

function matchesCategory(product, category) {
    if (category === "tout") return true;
    if (category === "basic") {
        return product.category.includes("basic") || product.category === "long-sleeved";
    }
    return product.category === category;
}

async function api(path, options = {}) {
    const { headers, ...rest } = options;
    const response = await fetch(`${API_URL}${path}`, {
        credentials: "same-origin",
        ...rest,
        headers: { "Content-Type": "application/json", ...(headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data.error || "Erreur serveur");
    }
    return data;
}

async function loadProducts() {
    try {
        products = await api("/products");
        displayProducts();
    } catch (error) {
        console.error("Erreur chargement produits:", error);
        if (productGrid) {
            productGrid.innerHTML = "<p>Impossible de charger les produits. Vérifiez que le serveur est démarré.</p>";
        }
    }
}

function displayProducts() {
    if (!productGrid) return;

    const searchInputEl = document.getElementById("search-input");
    const search = searchInputEl ? searchInputEl.value.toLowerCase().trim() : "";

    const filteredProducts = products.filter(product => {
        const matchesSearch = product.name.toLowerCase().includes(search);
        return matchesSearch && matchesCategory(product, activeCategory);
    });

    if (activeSort === "price-asc") {
        filteredProducts.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (activeSort === "price-desc") {
        filteredProducts.sort((a, b) => Number(b.price) - Number(a.price));
    }

    const countEl = document.getElementById("product-count");
    if (countEl) {
        const n = filteredProducts.length;
        countEl.textContent = `${n} ${n > 1 ? "PIÈCES" : "PIÈCE"}`;
    }

    if (filteredProducts.length === 0) {
        productGrid.innerHTML = `
            <div class="empty-products">
                <p>Aucun produit trouvé.</p>
                <button type="button" class="reset-filters-btn" id="reset-filters-btn">Réinitialiser les filtres</button>
            </div>
        `;
        const resetBtn = document.getElementById("reset-filters-btn");
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                activeCategory = "tout";
                activeSort = "default";
                const sortEl = document.getElementById("sort-select");
                if (sortEl) sortEl.value = "default";
                if (searchInputEl) searchInputEl.value = "";
                document.querySelectorAll(".category-btn").forEach(btn => {
                    btn.classList.toggle("active", btn.dataset.category === "tout");
                });
                displayProducts();
            });
        }
        return;
    }

    productGrid.innerHTML = filteredProducts.map(product => {
        const metaText = product.category ? String(product.category).toUpperCase() : "";
        const stockNum = Number(product.stock ?? 0);
        const outOfStock = product.stock !== undefined && stockNum <= 0;
        const lowStock = !outOfStock && stockNum > 0 && stockNum <= 3;
        const hasDistinctBack = Boolean(product.backImage && product.backImage !== product.image);
        const name = escapeHtml(product.name);
        const tag = escapeHtml(product.tag);
        const currentSize = getSelectedSize(product);

        const sizeSelectorHtml = isAccessory(product)
            ? `<div class="size-unique-pill">Taille unique</div>`
            : `<div class="size-pills" role="group" aria-label="Tailles pour ${name}">
                ${PRODUCT_SIZES.map(s => `
                    <button type="button"
                        class="size-pill${currentSize === s ? " active" : ""}"
                        data-pick-size="${s}"
                        data-product-id="${product.id}"
                        ${outOfStock ? "disabled" : ""}>${s}</button>
                `).join("")}
               </div>`;

        return `
            <article class="product-card${outOfStock ? " is-out" : ""}">
                <div class="product-image" data-quickview="${product.id}">
                    ${product.image ? `
                        <img class="front-image"
                             src="${escapeHtml(imageUrl(product.image))}"
                             alt="${name} - devant"
                             onerror="this.remove()">
                    ` : ""}

                    ${product.backImage ? `
                        <img class="back-image"
                             src="${escapeHtml(imageUrl(product.backImage))}"
                             alt="${name} - derrière"
                             onerror="this.remove()">
                    ` : ""}

                    ${(product.tag || outOfStock || lowStock) ? `
                        <div class="product-tags">
                            ${product.tag ? `<span class="product-tag">${tag}</span>` : ""}
                            ${outOfStock ? `<span class="product-tag product-tag--danger">RUPTURE DE STOCK</span>` : ""}
                            ${lowStock ? `<span class="product-tag product-tag--warning">PLUS QUE ${stockNum}</span>` : ""}
                        </div>
                    ` : ""}

                    ${hasDistinctBack ? `<span class="flip-hint" aria-hidden="true">RECTO / VERSO</span>` : ""}

                    <button class="add-button" type="button" data-add="${product.id}" ${outOfStock ? "disabled" : ""}>
                        ${outOfStock ? "RUPTURE DE STOCK" : "AJOUTER AU PANIER +"}
                    </button>
                </div>

                <div class="product-info">
                    <div class="product-meta-row">
                        ${metaText ? `<small>${escapeHtml(metaText)}</small>` : `<span></span>`}
                        <span class="stock-dot ${outOfStock ? "stock-dot--out" : lowStock ? "stock-dot--low" : "stock-dot--ok"}" title="${outOfStock ? "Rupture de stock" : lowStock ? `Plus que ${stockNum}` : "En stock"}"></span>
                    </div>
                    <h3 class="product-title-link" data-quickview="${product.id}">${name}</h3>
                    <div class="product-price-row">
                        <p class="product-price">${formatPrice(product.price)}</p>
                        <button type="button" class="qv-link" data-quickview="${product.id}">Aperçu ↗</button>
                    </div>
                    ${sizeSelectorHtml}
                </div>
            </article>
        `;
    }).join("");
}

async function loadCart() {
    try {
        cart = await api("/cart");
        renderCart();
    } catch (error) {
        console.error("Erreur chargement panier:", error);
    }
}

function renderCart() {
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

    cartItems.innerHTML = cart.map(item => {
        const product = products.find(p => p.id === item.id);
        const totalInCart = cart
            .filter(c => c.id === item.id)
            .reduce((sum, c) => sum + c.quantity, 0);
        const maxReached = product && product.stock !== undefined && totalInCart >= Number(product.stock);
        return `
        <div class="cart-item">
             ${item.image ? `<img src="${escapeHtml(imageUrl(item.image))}" alt="${escapeHtml(item.name)}" onerror="this.remove()">` : ""}

            <div class="cart-item-info">
                <h3>${escapeHtml(item.name)}</h3>
                <p>${escapeHtml(sizeLabel(item.size))}</p>
                <p>${formatPrice(item.price)}</p>

                <div class="quantity-controls">
                    <button type="button" data-minus="${item.id}" data-item-size="${escapeHtml(item.size)}" aria-label="Diminuer la quantité">−</button>
                    <span>${item.quantity}</span>
                    <button type="button" data-plus="${item.id}" data-item-size="${escapeHtml(item.size)}" aria-label="Augmenter la quantité" ${maxReached ? "disabled" : ""}>+</button>
                </div>

                <button type="button" class="remove-item" data-remove="${item.id}" data-item-size="${escapeHtml(item.size)}">
                    Supprimer
                </button>
            </div>
        </div>
    `;
    }).join("");
}

async function addToCart(productId, size) {
    try {
        cart = await api("/cart/add", {
            method: "POST",
            body: JSON.stringify({ id: productId, size, quantity: 1 })
        });
        renderCart();
        openCart();
        showToast("Article ajouté au panier.", "success");
    } catch (error) {
        console.error("Erreur ajout panier:", error);
        showToast(error.message || "Erreur lors de l'ajout au panier.", "error");
    }
}

async function changeQuantity(id, size, delta) {
    try {
        const item = cart.find(p => p.id === id && p.size === size);
        if (!item) return;
        cart = await api("/cart/update", {
            method: "POST",
            body: JSON.stringify({ id, size, quantity: item.quantity + delta })
        });
        renderCart();
    } catch (error) {
        console.error("Erreur modification quantité:", error);
        showToast(error.message || "Impossible de modifier la quantité.", "error");
    }
}

async function removeFromCart(id, size) {
    try {
        cart = await api("/cart/remove", {
            method: "POST",
            body: JSON.stringify({ id, size })
        });
        renderCart();
        showToast("Article retiré du panier.");
    } catch (error) {
        console.error("Erreur suppression:", error);
        showToast(error.message || "Impossible de supprimer l'article.", "error");
    }
}

function openCart() {
    if (cartPanel) cartPanel.classList.add("open");
    if (overlay) overlay.classList.add("show");
}

function closeCart() {
    if (cartPanel) cartPanel.classList.remove("open");
    if (overlay) overlay.classList.remove("show");
}

document.querySelectorAll(".category-btn").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".category-btn").forEach(btn => btn.classList.remove("active"));
        button.classList.add("active");
        activeCategory = button.dataset.category || "tout";
        displayProducts();
    });
});

const searchInput = document.getElementById("search-input");
const searchToggle = document.getElementById("search-toggle");

if (searchInput) {
    searchInput.addEventListener("input", displayProducts);
}

if (searchToggle) {
    searchToggle.addEventListener("click", () => {
        const searchArea = document.getElementById("search-area");
        const isOpen = searchArea ? searchArea.classList.toggle("show") : false;
        searchToggle.setAttribute("aria-expanded", String(isOpen));
        if (isOpen && searchInput) searchInput.focus();
    });
}

if (productGrid) {
    productGrid.addEventListener("click", event => {
        const sizePill = event.target.closest("[data-pick-size]");
        if (sizePill) {
            const pid = Number(sizePill.dataset.productId);
            selectedSizes[pid] = sizePill.dataset.pickSize;
            const group = sizePill.closest(".size-pills");
            if (group) {
                group.querySelectorAll(".size-pill").forEach(btn => {
                    btn.classList.toggle("active", btn === sizePill);
                });
            }
            return;
        }

        const addBtn = event.target.closest("[data-add]");
        if (addBtn) {
            if (addBtn.disabled) return;
            const productId = Number(addBtn.dataset.add);
            const product = products.find(p => p.id === productId);
            const size = getSelectedSize(product);

            const originalHtml = addBtn.innerHTML;
            addBtn.innerHTML = "AJOUTÉ ✓";
            addBtn.classList.add("added");
            setTimeout(() => {
                addBtn.innerHTML = originalHtml;
                addBtn.classList.remove("added");
            }, 1000);

            const cartBtn = document.getElementById("cart-toggle");
            if (cartBtn) {
                cartBtn.classList.add("shake");
                setTimeout(() => cartBtn.classList.remove("shake"), 400);
            }

            addToCart(productId, size);
            return;
        }

        const qvTarget = event.target.closest("[data-quickview]");
        if (qvTarget) {
            openQuickView(Number(qvTarget.dataset.quickview));
        }
    });
}

const sortSelect = document.getElementById("sort-select");
if (sortSelect) {
    sortSelect.addEventListener("change", () => {
        activeSort = sortSelect.value || "default";
        displayProducts();
    });
}

document.querySelectorAll(".view-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        const cols = btn.dataset.cols;
        document.querySelectorAll(".view-btn").forEach(b => {
            const isActive = b === btn;
            b.classList.toggle("active", isActive);
            b.setAttribute("aria-pressed", String(isActive));
        });
        if (productGrid) {
            productGrid.classList.toggle("product-grid--2col", cols === "2");
        }
    });
});

const qvModal = document.getElementById("qv-modal");
const qvOverlay = document.getElementById("qv-overlay");
const qvBody = document.getElementById("qv-body");
const qvCloseBtn = document.getElementById("qv-close");

function closeQuickView() {
    if (qvModal) qvModal.classList.remove("show");
    if (qvOverlay) qvOverlay.classList.remove("show");
}

function openQuickView(productId) {
    const product = products.find(p => p.id === productId);
    if (!product || !qvModal || !qvBody) return;

    const name = escapeHtml(product.name);
    const front = imageUrl(product.image);
    const back = imageUrl(product.backImage);
    const hasBack = Boolean(back && back !== front);
    const stockNum = Number(product.stock ?? 0);
    const outOfStock = stockNum <= 0;
    const lowStock = !outOfStock && stockNum <= 3;
    const currentSize = getSelectedSize(product);

    const stockLabel = outOfStock
        ? `<span class="qv-stock qv-stock--out">Rupture de stock</span>`
        : lowStock
            ? `<span class="qv-stock qv-stock--low">Plus que ${stockNum} en stock</span>`
            : `<span class="qv-stock qv-stock--ok">En stock (${stockNum})</span>`;

    qvBody.innerHTML = `
        <div class="qv-gallery">
            <div class="qv-main-img">
                ${front ? `<img id="qv-active-img" src="${escapeHtml(front)}" alt="${name}">` : ""}
            </div>
            ${hasBack ? `
                <div class="qv-thumbs">
                    <button type="button" class="qv-thumb active" data-qv-src="${escapeHtml(front)}" aria-label="Vue devant">
                        <img src="${escapeHtml(front)}" alt="${name} - devant">
                        <span>Devant</span>
                    </button>
                    <button type="button" class="qv-thumb" data-qv-src="${escapeHtml(back)}" aria-label="Vue derrière">
                        <img src="${escapeHtml(back)}" alt="${name} - derrière">
                        <span>Derrière</span>
                    </button>
                </div>
            ` : ""}
        </div>
        <div class="qv-details">
            <div class="qv-meta">
                <span>${escapeHtml(String(product.category || "").toUpperCase())}</span>
                ${stockLabel}
            </div>
            <h2 id="qv-title">${name}</h2>
            <p class="qv-price">${formatPrice(product.price)}</p>
            ${isAccessory(product) ? `<div class="size-unique-pill">Taille unique</div>` : `
                <div class="qv-sizes-block">
                    <span class="qv-sizes-label">Choisir une taille</span>
                    <div class="size-pills qv-size-pills">
                        ${PRODUCT_SIZES.map(s => `
                            <button type="button"
                                class="size-pill${currentSize === s ? " active" : ""}"
                                data-qv-size="${s}"
                                ${outOfStock ? "disabled" : ""}>${s}</button>
                        `).join("")}
                    </div>
                </div>
            `}
            <button type="button" class="checkout-button qv-add-btn" id="qv-add-btn" ${outOfStock ? "disabled" : ""}>
                ${outOfStock ? "RUPTURE DE STOCK" : "AJOUTER AU PANIER +"}
            </button>
        </div>
    `;

    qvBody.querySelectorAll("[data-qv-src]").forEach(btn => {
        btn.addEventListener("click", () => {
            const img = document.getElementById("qv-active-img");
            if (img) img.src = btn.dataset.qvSrc;
            qvBody.querySelectorAll(".qv-thumb").forEach(t => t.classList.toggle("active", t === btn));
        });
    });

    qvBody.querySelectorAll("[data-qv-size]").forEach(btn => {
        btn.addEventListener("click", () => {
            const s = btn.dataset.qvSize;
            selectedSizes[product.id] = s;
            qvBody.querySelectorAll("[data-qv-size]").forEach(b => b.classList.toggle("active", b === btn));
            displayProducts();
        });
    });

    const qvAddBtn = document.getElementById("qv-add-btn");
    if (qvAddBtn) {
        qvAddBtn.addEventListener("click", () => {
            if (outOfStock) return;
            const size = getSelectedSize(product);
            closeQuickView();
            addToCart(product.id, size);
        });
    }

    qvModal.classList.add("show");
    if (qvOverlay) qvOverlay.classList.add("show");
}

if (qvCloseBtn) qvCloseBtn.addEventListener("click", closeQuickView);
if (qvOverlay) qvOverlay.addEventListener("click", closeQuickView);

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

        if (button.hasAttribute("data-plus")) await changeQuantity(id, size, 1);
        if (button.hasAttribute("data-minus")) await changeQuantity(id, size, -1);
        if (button.hasAttribute("data-remove")) await removeFromCart(id, size);
    });
}

const cartToggle = document.getElementById("cart-toggle");
const closeCartBtn = document.getElementById("close-cart");

if (cartToggle) cartToggle.addEventListener("click", openCart);
if (closeCartBtn) closeCartBtn.addEventListener("click", closeCart);
if (overlay) overlay.addEventListener("click", closeCart);

const checkoutBtn = document.getElementById("checkout-button");
const customerForm = document.getElementById("customer-form");
const confirmOrderBtn = document.getElementById("confirm-order");
const cancelOrderBtn = document.getElementById("cancel-order");

if (checkoutBtn) {
    checkoutBtn.addEventListener("click", () => {
        if (cart.length === 0) return;
        checkoutBtn.style.display = "none";
        customerForm.style.display = "flex";
    });
}

if (cancelOrderBtn) {
    cancelOrderBtn.addEventListener("click", () => {
        customerForm.style.display = "none";
        checkoutBtn.style.display = "block";
    });
}

const useLocationBtn = document.getElementById("use-location");

function setLocationCapturedUI(captured) {
    const locationBtnLabel = document.getElementById("location-btn-label");
    const locationHint = document.getElementById("location-hint");
    const addressLabel = document.getElementById("address-label");
    const addressInput = document.getElementById("customer-address");

    if (useLocationBtn) useLocationBtn.classList.toggle("is-captured", captured);
    if (locationBtnLabel) {
        locationBtnLabel.textContent = captured ? "Position GPS capturée ✓" : "Partager ma position GPS";
    }
    if (locationHint) {
        locationHint.classList.toggle("is-captured", captured);
        locationHint.textContent = captured
            ? "Position capturée — tu peux confirmer sans adresse."
            : "Avec la position GPS, l'adresse devient facultative.";
    }
    if (addressLabel) {
        addressLabel.textContent = captured ? "Complément d'adresse (facultatif)" : "Adresse de livraison";
    }
    if (addressInput) {
        addressInput.placeholder = captured ? "Précisions / repère (facultatif)" : "Quartier, rue, repère...";
    }
}

if (confirmOrderBtn) {
    confirmOrderBtn.addEventListener("click", async () => {
        if (cart.length === 0) return;

        const nameInput = document.getElementById("customer-name");
        const addressInput = document.getElementById("customer-address");
        const locationInput = document.getElementById("customer-location");

        const name = nameInput.value.trim();
        const address = addressInput.value.trim();
        const location = locationInput ? locationInput.value.trim() : "";

        if (!name) {
            showToast("Remplis ton nom complet avant de commander.", "error");
            nameInput.focus();
            return;
        }
        if (!address && !location) {
            showToast("Partage ta position GPS ou saisis ton adresse de livraison.", "error");
            addressInput.focus();
            return;
        }

        confirmOrderBtn.disabled = true;
        const originalText = confirmOrderBtn.textContent;
        confirmOrderBtn.textContent = "Envoi en cours...";

        try {
            const data = await api("/orders", {
                method: "POST",
                body: JSON.stringify({ name, address, location })
            });
            if (data.whatsappUrl) window.open(data.whatsappUrl, "_blank", "noopener");
            cart = [];
            renderCart();
            closeCart();
            nameInput.value = "";
            addressInput.value = "";
            if (locationInput) locationInput.value = "";
            setLocationCapturedUI(false);
            customerForm.style.display = "none";
            checkoutBtn.style.display = "block";
            await loadProducts();
            const waveNum = data.waveNumber || WAVE_NUMBER;
            showToast(`Commande #${data.orderId} enregistrée ! Payez via Wave au ${waveNum}.`, "success");
        } catch (error) {
            console.error("Erreur commande:", error);
            showToast(error.message || "Erreur lors de la commande.", "error");
        } finally {
            confirmOrderBtn.disabled = false;
            confirmOrderBtn.textContent = originalText;
        }
    });
}

if (useLocationBtn) {
    useLocationBtn.addEventListener("click", () => {
        if (!navigator.geolocation) {
            showToast("La géolocalisation n'est pas supportée par ton navigateur.", "error");
            return;
        }
        const locationBtnLabel = document.getElementById("location-btn-label");
        if (locationBtnLabel) locationBtnLabel.textContent = "Recherche en cours...";
        useLocationBtn.disabled = true;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const { latitude, longitude } = pos.coords;
                document.getElementById("customer-location").value = `https://www.google.com/maps?q=${latitude},${longitude}`;
                setLocationCapturedUI(true);
                useLocationBtn.disabled = false;
                showToast("Position GPS capturée. Tu peux confirmer directement !", "success");
            },
            () => {
                showToast("Impossible de récupérer ta position. Saisis ton adresse manuellement.", "error");
                setLocationCapturedUI(Boolean(document.getElementById("customer-location")?.value));
                useLocationBtn.disabled = false;
            },
            { enableHighAccuracy: true }
        );
    });
}

const menuToggle = document.getElementById("menu-toggle");
if (menuToggle) {
    menuToggle.addEventListener("click", () => {
        const nav = document.querySelector(".navigation");
        const isOpen = nav ? nav.classList.toggle("show") : false;
        menuToggle.setAttribute("aria-expanded", String(isOpen));
    });
}

document.querySelectorAll(".navigation a").forEach(link => {
    link.addEventListener("click", () => {
        const nav = document.querySelector(".navigation");
        if (nav) nav.classList.remove("show");
        if (menuToggle) menuToggle.setAttribute("aria-expanded", "false");
    });
});

document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (qvModal && qvModal.classList.contains("show")) {
        closeQuickView();
    }
    if (cartPanel && cartPanel.classList.contains("open")) {
        closeCart();
    }
    const searchArea = document.getElementById("search-area");
    if (searchArea && searchArea.classList.contains("show")) {
        searchArea.classList.remove("show");
        if (searchToggle) searchToggle.setAttribute("aria-expanded", "false");
    }
});

const headerEl = document.querySelector(".header");
const scrollTopBtn = document.getElementById("scroll-top");
const updateOnScroll = () => {
    const y = window.scrollY;
    if (headerEl) headerEl.classList.toggle("is-scrolled", y > 12);
    if (scrollTopBtn) scrollTopBtn.classList.toggle("show", y > 300);
};
window.addEventListener("scroll", updateOnScroll, { passive: true });
updateOnScroll();
if (scrollTopBtn) {
    scrollTopBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
}

async function loadConfig() {
    const waNumberEl = document.getElementById("contact-whatsapp-number");
    try {
        const cfg = await api("/config");
        if (cfg.whatsappNumber) {
            WHATSAPP_NUMBER = cfg.whatsappNumber;
            const waLink = document.getElementById("contact-whatsapp-link");
            if (waLink) waLink.href = `https://wa.me/${cfg.whatsappNumber}`;
            if (waNumberEl) waNumberEl.textContent = cfg.whatsappNumber;
        }
        if (cfg.waveNumber) {
            WAVE_NUMBER = cfg.waveNumber;
            const waveEl = document.getElementById("contact-wave-number");
            if (waveEl) waveEl.textContent = cfg.waveNumber;
        }
    } catch (e) {
        // Fallback silencieux sur les valeurs par défaut
    }
}

function startHeroTee() {
    const video = document.getElementById("hero-tee-video");
    const canvas = document.getElementById("hero-tee-canvas");
    if (!video || !canvas) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const width = 608;
    const height = 608;
    const total = width * height;
    canvas.width = width;
    canvas.height = height;

    const bgLow = 22;
    const bgHigh = 64;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let lastTime = -1;

    function keyFrame() {
        if (video.readyState >= 2 && video.currentTime !== lastTime) {
            lastTime = video.currentTime;
            ctx.drawImage(video, 0, 0, width, height);
            const image = ctx.getImageData(0, 0, width, height);
            const data = image.data;
            visited.fill(0);

            let head = 0;
            let tail = 0;
            const seeds = [0, width - 1, total - width, total - 1];
            for (let s = 0; s < seeds.length; s++) {
                const idx = seeds[s];
                if (!visited[idx]) {
                    visited[idx] = 1;
                    queue[tail++] = idx;
                }
            }

            while (head < tail) {
                const i = queue[head++];
                const offset = i * 4;
                const r = data[offset];
                const g = data[offset + 1];
                const b = data[offset + 2];
                const luma = r > g ? (r > b ? r : b) : (g > b ? g : b);

                if (luma <= bgLow) {
                    data[offset + 3] = 0;
                    const x = i % width;
                    const y = (i / width) | 0;
                    if (x > 0 && !visited[i - 1]) { visited[i - 1] = 1; queue[tail++] = i - 1; }
                    if (x < width - 1 && !visited[i + 1]) { visited[i + 1] = 1; queue[tail++] = i + 1; }
                    if (y > 0 && !visited[i - width]) { visited[i - width] = 1; queue[tail++] = i - width; }
                    if (y < height - 1 && !visited[i + width]) { visited[i + width] = 1; queue[tail++] = i + width; }
                } else if (luma < bgHigh) {
                    const t = (luma - bgLow) / (bgHigh - bgLow);
                    const lift = (1 - t) * 0.7;
                    data[offset] = Math.min(255, (r + (225 - r) * lift) | 0);
                    data[offset + 1] = Math.min(255, (g + (225 - g) * lift) | 0);
                    data[offset + 2] = Math.min(255, (b + (225 - b) * lift) | 0);
                    data[offset + 3] = Math.round(t * 255);
                }
            }
            ctx.putImageData(image, 0, 0);
        }
    }

    function scheduleNext() {
        if (typeof video.requestVideoFrameCallback === "function") {
            video.requestVideoFrameCallback(() => {
                keyFrame();
                scheduleNext();
            });
        } else {
            requestAnimationFrame(() => {
                keyFrame();
                scheduleNext();
            });
        }
    }

    const play = () => video.play().catch(() => {});
    video.addEventListener("canplay", () => {
        play();
        keyFrame();
    }, { once: true });
    play();
    scheduleNext();
}

loadConfig();
loadProducts();
loadCart();
startHeroTee();
