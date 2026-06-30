// AUREUM JEWELRY SYSTEM - FRONTEND LOGIC (OFFLINE-FIRST)

const API_BASE = "http://127.0.0.1:5000/api";

// --- THEME SYSTEM (instant, before DOM content to avoid flash) ---
(function initThemeEarly() {
    const saved = localStorage.getItem('aureum_theme');
    if (saved === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
})();

// Variables globales del Estado
let currentUser = null;
let cart = [];
let weeklyChart = null;
let paymentChart = null;
let storeSettings = {};
let posProductsCatalog = [];

// Inicialización al cargar la página
document.addEventListener("DOMContentLoaded", () => {
    initApp();
    setupEventListeners();
    startClock();
});

// --- FUNCIONES DE INICIALIZACIÓN ---
async function initApp() {
    // Cargar configuraciones de la tienda primero
    await loadStoreSettings();
    
    // Intentar recuperar sesión del usuario de localStorage
    const savedUser = localStorage.getItem("aureum_user");
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        showAppLayout();
    } else {
        showLoginScreen();
    }
}

async function loadStoreSettings() {
    try {
        const response = await fetch(`${API_BASE}/settings`);
        if (response.ok) {
            storeSettings = await response.json();
            applyStoreSettings();
        }
    } catch(err) {
        console.error("Error al cargar configuraciones:", err);
    }
}

function applyStoreSettings() {
    if (!storeSettings || !storeSettings.store_name) return;
    
    // Cambiar nombres de marca en el DOM
    const sidebarBrand = document.getElementById("brand-name-sidebar");
    if (sidebarBrand) sidebarBrand.textContent = storeSettings.store_name;
    
    const loginBrand = document.getElementById("brand-name-login");
    if (loginBrand) loginBrand.textContent = storeSettings.store_name;
    
    const windowTitle = document.getElementById("app-window-title");
    if (windowTitle) windowTitle.textContent = `${storeSettings.store_name} - Punto de Venta`;
    
    // Datos de impresión de tickets
    const ticketName = document.getElementById("print-ticket-store-name");
    if (ticketName) ticketName.textContent = storeSettings.store_name;
    const ticketSubtitle = document.getElementById("print-ticket-store-subtitle");
    if (ticketSubtitle) ticketSubtitle.textContent = storeSettings.store_subtitle;
    const ticketAddress = document.getElementById("print-ticket-store-address");
    if (ticketAddress) ticketAddress.textContent = storeSettings.store_address;
    const ticketPhone = document.getElementById("print-ticket-store-phone");
    if (ticketPhone) ticketPhone.textContent = storeSettings.store_phone;
    const ticketFooter = document.getElementById("print-ticket-store-footer");
    if (ticketFooter) ticketFooter.textContent = storeSettings.ticket_footer;
    
    // Datos de taller
    const orderName = document.getElementById("print-order-store-name");
    if (orderName) orderName.textContent = storeSettings.store_name;
    const orderSubtitle = document.getElementById("print-order-store-subtitle");
    if (orderSubtitle) orderSubtitle.textContent = storeSettings.store_subtitle;
    const orderAddress = document.getElementById("print-order-store-address");
    if (orderAddress) orderAddress.textContent = storeSettings.store_address;
    const orderPhone = document.getElementById("print-order-store-phone");
    if (orderPhone) orderPhone.textContent = storeSettings.store_phone;
    const orderFooter = document.getElementById("print-order-store-footer");
    if (orderFooter) orderFooter.textContent = storeSettings.order_footer || storeSettings.ticket_footer;
    
    // Etiqueta
    const labelTitle = document.getElementById("print-lbl-store-name");
    if (labelTitle) labelTitle.textContent = storeSettings.store_name;
}

function showLoginScreen() {
    document.getElementById("login-container").classList.remove("hidden");
    document.getElementById("app-container").classList.add("hidden");
}

function showAppLayout() {
    document.getElementById("login-container").classList.add("hidden");
    document.getElementById("app-container").classList.remove("hidden");
    
    // Configurar nombre de usuario
    document.getElementById("user-display-name").textContent = currentUser.name;
    document.getElementById("user-display-role").textContent = currentUser.role === 'admin' ? 'Administrador' : 'Cajero';
    
    // Ajustar visibilidad de menús según rol
    const adminElements = document.querySelectorAll(".admin-only");
    adminElements.forEach(el => {
        if (currentUser.role === 'admin') {
            el.classList.remove("hidden");
        } else {
            el.classList.add("hidden");
        }
    });

    // Cargar pestaña por defecto (POS)
    switchSection("section-pos", "Punto de Venta");
}

// --- CLOCK ---
function startClock() {
    const clockEl = document.getElementById("live-datetime");
    
    function updateClock() {
        const now = new Date();
        const options = { 
            weekday: 'long', 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric',
            hour: '2-digit', 
            minute: '2-digit', 
            second: '2-digit'
        };
        clockEl.textContent = now.toLocaleDateString('es-MX', options);
    }
    
    updateClock();
    setInterval(updateClock, 1000);
}

// --- NAVEGACIÓN SPA ---
function switchSection(sectionId, title) {
    // Cambiar títulos
    document.getElementById("section-title").textContent = title;
    
    // Ocultar todas las secciones y activar la seleccionada
    const sections = document.querySelectorAll(".app-section");
    sections.forEach(sec => sec.classList.remove("active"));
    document.getElementById(sectionId).classList.add("active");
    
    // Actualizar menú activo en sidebar
    const menuItems = document.querySelectorAll(".menu-item");
    menuItems.forEach(item => item.classList.remove("active"));
    
    const activeMenu = document.querySelector(`.menu-item[data-target="${sectionId}"]`);
    if (activeMenu) activeMenu.classList.add("active");
    
    // Cargar datos correspondientes de la sección
    if (sectionId === "section-pos") {
        document.getElementById("pos-search-input").focus();
        updateCartUI();
        loadPOSCatalog();
    } else if (sectionId === "section-inventario") {
        loadInventory();
    } else if (sectionId === "section-taller") {
        loadTaller();
    } else if (sectionId === "section-reportes") {
        loadReports();
    } else if (sectionId === "section-tickets") {
        loadTickets();
    } else if (sectionId === "section-kardex-view") {
        loadKardexGlobal();
    } else if (sectionId === "section-usuarios") {
        loadUsers();
    } else if (sectionId === "section-configuracion") {
        loadConfigForm();
    }
}

// --- CONFIGURACIÓN DE LISTENERS ---
function setupEventListeners() {
    // --- Login ---
    document.getElementById("login-form").addEventListener("submit", handleLogin);
    document.getElementById("btn-logout").addEventListener("click", handleLogout);
    
    // --- Menú Sidebar ---
    const menuItems = document.querySelectorAll(".menu-item");
    menuItems.forEach(item => {
        item.addEventListener("click", (e) => {
            e.preventDefault();
            const target = item.getAttribute("data-target");
            const title = item.textContent.trim();
            switchSection(target, title);
        });
    });

    // --- POS: Búsqueda y Escáner ---
    const searchInput = document.getElementById("pos-search-input");
    searchInput.addEventListener("input", debounce(handlePOSSearch, 300));
    searchInput.addEventListener("keypress", handlePOSBarcodeScan);
    
    // Ocultar dropdown de búsqueda si se hace click fuera
    document.addEventListener("click", (e) => {
        const searchDropdown = document.getElementById("pos-search-results");
        if (!searchInput.contains(e.target) && !searchDropdown.contains(e.target)) {
            searchDropdown.classList.add("hidden");
        }
    });

    // Filtros de categoría del catálogo POS
    const categoryPills = document.querySelectorAll(".category-pill");
    categoryPills.forEach(pill => {
        pill.addEventListener("click", () => {
            categoryPills.forEach(p => p.classList.remove("active"));
            pill.classList.add("active");
            
            const cat = pill.getAttribute("data-category");
            const query = document.getElementById("pos-search-input").value.trim();
            renderPOSCatalog(cat, query);
        });
    });

    // --- POS: Métodos de Pago y Cambio ---
    const payTabs = document.querySelectorAll(".pay-tab");
    payTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            payTabs.forEach(t => t.classList.remove("active"));
            tab.classList.add("active");
            
            const method = tab.getAttribute("data-method");
            togglePaymentInputs(method);
        });
    });

    // Recalcular cambios
    document.getElementById("pos-cash-received").addEventListener("input", calculatePOSChange);
    document.getElementById("pos-mixto-cash").addEventListener("input", calculateMixedPayment);
    
    // Botones de Vaciar y Cobrar
    document.getElementById("btn-clear-cart").addEventListener("click", () => {
        cart = [];
        updateCartUI();
    });
    document.getElementById("btn-complete-sale").addEventListener("click", processSale);

    // --- Modales (Cerrar / Cancelar) ---
    const closeBtns = document.querySelectorAll(".modal-close, .modal-cancel");
    closeBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            const modal = btn.closest(".modal-overlay");
            if (modal) modal.classList.add("hidden");
        });
    });

    // --- Inventario ---
    document.getElementById("inventario-search").addEventListener("input", filterInventory);
    document.getElementById("inventario-filter-category").addEventListener("change", filterInventory);
    document.getElementById("btn-new-product").addEventListener("click", openNewProductModal);
    document.getElementById("product-form").addEventListener("submit", saveProduct);
    document.getElementById("btn-gen-barcode").addEventListener("click", generateRandomBarcode);
    document.getElementById("product-barcode").addEventListener("input", updateModalBarcodePreview);
    document.getElementById("btn-save-print-product").addEventListener("click", saveProductAndPrint);

    // --- Taller (Fabricación) ---
    document.getElementById("taller-search").addEventListener("input", filterTaller);
    document.getElementById("taller-filter-status").addEventListener("change", filterTaller);
    document.getElementById("btn-new-order").addEventListener("click", openNewOrderModal);
    document.getElementById("order-form").addEventListener("submit", saveCustomOrder);
    
    // Gestión interna detalles orden taller
    document.getElementById("btn-update-status").addEventListener("click", updateOrderStatus);
    document.getElementById("payment-form").addEventListener("submit", saveOrderPayment);
    document.getElementById("btn-print-order-receipt").addEventListener("click", printOrderReceipt);

    // --- Usuarios ---
    document.getElementById("btn-new-user").addEventListener("click", openNewUserModal);
    document.getElementById("user-form").addEventListener("submit", saveUser);

    // --- Configuración ---
    document.getElementById("settings-form").addEventListener("submit", saveSettings);

    // --- Theme Toggle ---
    document.getElementById('btn-theme-toggle').addEventListener('click', toggleTheme);
    updateThemeUI();

    // Cart flotante click (M3 Shrine)
    const floatingCart = document.getElementById("floating-cart-preview");
    if (floatingCart) {
        floatingCart.addEventListener("click", () => {
            const checkoutCard = document.querySelector(".checkout-card");
            if (checkoutCard) {
                checkoutCard.scrollIntoView({ behavior: 'smooth' });
                // Efecto de pulso en la tarjeta
                checkoutCard.style.transform = "scale(1.03)";
                checkoutCard.style.boxShadow = "0 8px 30px rgba(93, 16, 73, 0.25)";
                checkoutCard.style.transition = "all 0.4s cubic-bezier(0.2, 0, 0, 1)";
                setTimeout(() => {
                    checkoutCard.style.transform = "";
                    checkoutCard.style.boxShadow = "";
                }, 800);
            }
        });
    }

    // --- Historial de Ventas (Tickets) ---
    document.getElementById("tickets-search").addEventListener("input", filterTickets);
    document.getElementById("tickets-filter-date").addEventListener("change", filterTickets);
    document.getElementById("btn-refresh-tickets").addEventListener("click", loadTickets);
}

// --- THEME TOGGLE ---
function toggleTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('aureum_theme', 'light');
    } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('aureum_theme', 'dark');
    }
    updateThemeUI();
}

function updateThemeUI() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const icon = document.getElementById('theme-icon');
    const label = document.getElementById('theme-label');
    if (icon) icon.textContent = isDark ? '☀️' : '🌙';
    if (label) label.textContent = isDark ? 'Modo Claro' : 'Modo Oscuro';
    // Also update login screen toggle
    const iconLogin = document.getElementById('theme-icon-login');
    const labelLogin = document.getElementById('theme-label-login');
    if (iconLogin) iconLogin.textContent = isDark ? '☀️' : '🌙';
    if (labelLogin) labelLogin.textContent = isDark ? 'Modo Claro' : 'Modo Oscuro';
}

// --- MÉTODOS DE LOGIN Y LOGOUT ---
async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById("login-username").value;
    const password = document.getElementById("login-password").value;
    const errorEl = document.getElementById("login-error");
    
    errorEl.classList.add("hidden");
    
    try {
        const response = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        
        const data = await response.json();
        if (data.success) {
            currentUser = data.user;
            localStorage.setItem("aureum_user", JSON.stringify(currentUser));
            showAppLayout();
        } else {
            errorEl.textContent = data.error || "Error de inicio de sesión";
            errorEl.classList.remove("hidden");
        }
    } catch (err) {
        console.error("Error conexión login:", err);
        errorEl.textContent = "Error al conectar con el servidor local de Python.";
        errorEl.classList.remove("hidden");
    }
}

async function handleLogout() {
    try {
        await fetch(`${API_BASE}/logout`, { method: 'POST' });
    } catch(err) {
        console.error("Error al salir:", err);
    }
    currentUser = null;
    localStorage.removeItem("aureum_user");
    showLoginScreen();
}

// --- BÚSQUEDA Y CARRITO DE VENTAS (POS) ---
async function handlePOSSearch() {
    const query = document.getElementById("pos-search-input").value.trim();
    const dropdown = document.getElementById("pos-search-results");
    
    // Filtrar catálogo principal en tiempo real
    const activePill = document.querySelector(".category-pill.active");
    const activeCat = activePill ? activePill.getAttribute("data-category") : 'todas';
    renderPOSCatalog(activeCat, query);
    
    if (query.length < 2) {
        dropdown.classList.add("hidden");
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/products`);
        const products = await response.json();
        
        // Filtrar productos
        const filtered = products.filter(p => 
            p.name.toLowerCase().includes(query.toLowerCase()) || 
            p.barcode.includes(query) ||
            (p.metal && p.metal.toLowerCase().includes(query.toLowerCase())) ||
            p.category.toLowerCase().includes(query.toLowerCase())
        );
        
        if (filtered.length === 0) {
            dropdown.innerHTML = `<div style="padding:10px;color:#9ca3af;font-size:0.9rem;text-align:center;">No hay resultados</div>`;
            dropdown.classList.remove("hidden");
            return;
        }
        
        dropdown.innerHTML = "";
        filtered.slice(0, 8).forEach(prod => {
            const itemDiv = document.createElement("div");
            itemDiv.className = "search-result-item";
            itemDiv.innerHTML = `
                <div>
                    <strong>${prod.name}</strong>
                    <div class="prod-meta">${prod.barcode} | ${prod.metal || 'Sin metal'} | ${prod.weight_gr} gr</div>
                </div>
                <div style="text-align:right;">
                    <strong style="color:#d4af37;">$${formatMoney(prod.price)}</strong>
                    <div style="font-size:0.8rem;color:${prod.stock > 0 ? '#10b981' : '#ef4444'};">Stock: ${prod.stock}</div>
                </div>
            `;
            itemDiv.addEventListener("click", () => {
                addProductToCart(prod);
                dropdown.classList.add("hidden");
                document.getElementById("pos-search-input").value = "";
                // Limpiar filtros del catálogo al seleccionar por búsqueda
                const allPills = document.querySelectorAll(".category-pill");
                allPills.forEach(p => p.classList.remove("active"));
                const allPill = document.querySelector('.category-pill[data-category="todas"]');
                if (allPill) allPill.classList.add("active");
                renderPOSCatalog('todas', '');
            });
            dropdown.appendChild(itemDiv);
        });
        
        dropdown.classList.remove("hidden");
    } catch (err) {
        console.error("Error buscando productos:", err);
    }
}

// Lector de código de barras
async function handlePOSBarcodeScan(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        const barcode = e.target.value.trim();
        if (!barcode) return;
        
        try {
            const response = await fetch(`${API_BASE}/products/barcode/${barcode}`);
            if (response.ok) {
                const product = await response.json();
                addProductToCart(product);
                e.target.value = "";
            } else {
                alert(`Producto con código "${barcode}" no encontrado.`);
            }
        } catch (err) {
            console.error("Error al leer código:", err);
        }
    }
}

function addProductToCart(product) {
    if (product.stock <= 0) {
        alert(`¡Atención! "${product.name}" no tiene stock disponible.`);
    }
    
    const existing = cart.find(item => item.product_id === product.id);
    if (existing) {
        if (existing.quantity >= product.stock) {
            alert(`No puedes agregar más de este artículo. Stock máximo alcanzado (${product.stock}).`);
            return;
        }
        existing.quantity += 1;
    } else {
        cart.push({
            product_id: product.id,
            name: product.name,
            barcode: product.barcode,
            price: product.price,
            quantity: 1,
            weight_gr: product.weight_gr,
            metal: product.metal,
            max_stock: product.stock
        });
    }
    updateCartUI();
}

function updateCartUI() {
    const body = document.getElementById("cart-items-body");
    body.innerHTML = "";
    
    if (cart.length === 0) {
        body.innerHTML = `
            <tr class="empty-row">
                <td colspan="4" class="text-center">El carrito está vacío. Haga click en un producto para agregarlo.</td>
            </tr>
        `;
        document.getElementById("pos-total-display").textContent = "$0.00";
        resetPaymentInputs();
        updateFloatingCartUI();
        return;
    }
    
    let total = 0;
    cart.forEach(item => {
        const subtotal = item.quantity * item.price;
        total += subtotal;
        
        const row = document.createElement("tr");
        row.innerHTML = `
            <td>
                <strong>${item.name}</strong>
                <div style="font-size:0.75rem;color:var(--text-muted);">
                    ${item.metal || 'N/A'} | ${item.weight_gr}g | $${formatMoney(item.price)} c/u
                </div>
            </td>
            <td class="text-center">
                <div class="qty-control">
                    <button class="qty-btn" onclick="adjustQty(${item.product_id}, -1)">-</button>
                    <span class="qty-value">${item.quantity}</span>
                    <button class="qty-btn" onclick="adjustQty(${item.product_id}, 1)">+</button>
                </div>
            </td>
            <td class="text-right"><strong>$${formatMoney(subtotal)}</strong></td>
            <td class="text-center">
                <button class="btn btn-sm btn-danger" onclick="removeFromCart(${item.product_id})" style="padding: 2px 6px;">🗑️</button>
            </td>
        `;
        body.appendChild(row);
    });
    
    document.getElementById("pos-total-display").textContent = `$${formatMoney(total)}`;
    
    // Recalcular montos de pago
    const activeTab = document.querySelector(".pay-tab.active");
    const activeMethod = activeTab ? activeTab.getAttribute("data-method") : 'efectivo';
    togglePaymentInputs(activeMethod);
    
    // Actualizar cart flotante M3
    updateFloatingCartUI();
}

window.adjustQty = function(productId, amount) {
    const item = cart.find(i => i.product_id === productId);
    if (!item) return;
    
    const newQty = item.quantity + amount;
    if (newQty <= 0) {
        removeFromCart(productId);
    } else if (newQty > item.max_stock) {
        alert(`Stock máximo alcanzado (${item.max_stock} unidades).`);
    } else {
        item.quantity = newQty;
        updateCartUI();
    }
};

window.removeFromCart = function(productId) {
    cart = cart.filter(i => i.product_id !== productId);
    updateCartUI();
};

// --- PAGOS Y COBROS (POS) ---
function togglePaymentInputs(method) {
    document.getElementById("pay-efectivo-inputs").classList.add("hidden");
    document.getElementById("pay-tarjeta-inputs").classList.add("hidden");
    document.getElementById("pay-mixto-inputs").classList.add("hidden");
    
    const total = getCartTotal();
    
    if (method === 'efectivo') {
        document.getElementById("pay-efectivo-inputs").classList.remove("hidden");
        const cashInput = document.getElementById("pos-cash-received");
        cashInput.value = total > 0 ? total.toFixed(2) : "";
        calculatePOSChange();
    } else if (method === 'tarjeta') {
        document.getElementById("pay-tarjeta-inputs").classList.remove("hidden");
    } else if (method === 'mixto') {
        document.getElementById("pay-mixto-inputs").classList.remove("hidden");
        // Reiniciar mixto
        document.getElementById("pos-mixto-cash").value = (total / 2).toFixed(2);
        calculateMixedPayment();
    }
}

function resetPaymentInputs() {
    document.getElementById("pos-cash-received").value = "";
    document.getElementById("pos-change-display").textContent = "$0.00";
    document.getElementById("pos-mixto-cash").value = "";
    document.getElementById("pos-mixto-card").value = "";
    document.getElementById("pos-card-folio").value = "";
    document.getElementById("pos-mixto-folio").value = "";
    document.getElementById("pos-customer-name").value = "";
}

function getCartTotal() {
    return cart.reduce((sum, item) => sum + (item.quantity * item.price), 0);
}

function calculatePOSChange() {
    const total = getCartTotal();
    const cash = parseFloat(document.getElementById("pos-cash-received").value) || 0;
    const change = Math.max(0, cash - total);
    document.getElementById("pos-change-display").textContent = `$${formatMoney(change)}`;
}

function calculateMixedPayment() {
    const total = getCartTotal();
    const cashPart = parseFloat(document.getElementById("pos-mixto-cash").value) || 0;
    
    // Tarjeta toma la diferencia
    const cardPart = Math.max(0, total - cashPart);
    document.getElementById("pos-mixto-card").value = cardPart.toFixed(2);
}

function showFolioWarning(method) {
    let folioInput = null;
    let warningSpan = null;
    
    if (method === 'tarjeta') {
        folioInput = document.getElementById("pos-card-folio");
        warningSpan = document.getElementById("folio-warning-card");
    } else if (method === 'mixto') {
        folioInput = document.getElementById("pos-mixto-folio");
        warningSpan = document.getElementById("folio-warning-mixto");
    }
    if (!folioInput) return;
    
    // Resaltar campo en rojo
    folioInput.style.borderColor = "#ba1a1a";
    folioInput.style.boxShadow = "0 0 0 3px rgba(186,26,26,0.18)";
    folioInput.style.animation = "shakeInput 0.4s ease";
    folioInput.focus();
    setTimeout(() => { folioInput.style.animation = ""; }, 500);
    
    // Mostrar texto de advertencia
    if (warningSpan) {
        warningSpan.style.display = "flex";
    }
}

function hideFolioWarning() {
    ["pos-card-folio", "pos-mixto-folio"].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.style.borderColor = "";
            el.style.boxShadow = "";
        }
    });
    const wCard = document.getElementById("folio-warning-card");
    const wMixto = document.getElementById("folio-warning-mixto");
    if (wCard) wCard.style.display = "none";
    if (wMixto) wMixto.style.display = "none";
}

// Procesar la Venta final
async function processSale() {
    if (cart.length === 0) {
        alert("El carrito está vacío.");
        return;
    }
    
    const total = getCartTotal();
    const activeTab = document.querySelector(".pay-tab.active");
    const method = activeTab ? activeTab.getAttribute("data-method") : 'efectivo';
    
    let cashReceived = 0;
    let cardReceived = 0;
    let changeGiven = 0;
    
    // Validar montos de pago
    if (method === 'efectivo') {
        cashReceived = parseFloat(document.getElementById("pos-cash-received").value) || total;
        if (cashReceived < total) {
            showFolioWarning('efectivo');
            alert("El efectivo recibido es menor al total a pagar.");
            return;
        }
        changeGiven = cashReceived - total;
    } else if (method === 'tarjeta') {
        cardReceived = total;
    } else if (method === 'mixto') {
        const cashPart = parseFloat(document.getElementById("pos-mixto-cash").value) || 0;
        const cardPart = parseFloat(document.getElementById("pos-mixto-card").value) || 0;
        
        if (cashPart + cardPart < total - 0.01) {
            alert("La suma de pagos no cubre el total.");
            return;
        }
        
        cashReceived = cashPart;
        cardReceived = cardPart;
        changeGiven = 0;
    }
    
    // Capturar folio de terminal (requerido para tarjeta y mixto)
    let cardFolio = "";
    if (method === 'tarjeta') {
        cardFolio = document.getElementById("pos-card-folio").value.trim();
        if (!cardFolio) {
            showFolioWarning('tarjeta');
            return;
        }
    } else if (method === 'mixto') {
        cardFolio = document.getElementById("pos-mixto-folio").value.trim();
        if (!cardFolio) {
            showFolioWarning('mixto');
            return;
        }
    }
    
    const customerName = document.getElementById("pos-customer-name").value.trim() || "Público General";
    
    const saleData = {
        user_id: currentUser.id,
        items: cart.map(i => ({ product_id: i.product_id, quantity: i.quantity, price: i.price })),
        total: total,
        payment_method: method,
        cash_received: cashReceived,
        card_received: cardReceived,
        change_given: changeGiven,
        customer_name: customerName,
        card_folio: cardFolio
    };
    
    try {
        const response = await fetch(`${API_BASE}/sales`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(saleData)
        });
        
        const res = await response.json();
        if (res.success) {
            // Imprimir el ticket
            await printTicket(res.sale_id);
            
            // Limpiar POS
            cart = [];
            updateCartUI();
            resetPaymentInputs();
            hideFolioWarning();
        } else {
            alert("Error al guardar la venta: " + res.error);
        }
    } catch(err) {
        console.error("Error procesando venta:", err);
        alert("Error de comunicación al registrar la venta.");
    }
}

// Imprimir Ticket de Venta
async function printTicket(saleId) {
    try {
        const response = await fetch(`${API_BASE}/sales/${saleId}`);
        if (!response.ok) return;
        
        const sale = await response.json();
        
        // Llenar datos de impresión
        document.getElementById("print-ticket-id").textContent = String(sale.id).padStart(5, '0');
        document.getElementById("print-ticket-date").textContent = formatDate(sale.date);
        document.getElementById("print-ticket-cashier").textContent = sale.cashier_name;
        document.getElementById("print-ticket-customer").textContent = sale.customer_name;
        
        const itemsBody = document.getElementById("print-ticket-items-body");
        itemsBody.innerHTML = "";
        
        sale.items.forEach(item => {
            const row = document.createElement("tr");
            row.innerHTML = `
                <td class="align-left">
                    <strong class="ticket-item-name">${item.product_name}</strong><br>
                    <span class="ticket-item-details">
                        ${item.metal ? item.metal : ''} ${item.weight_gr > 0 ? ' | ' + item.weight_gr + ' gr' : ''}
                    </span>
                </td>
                <td class="align-center" style="vertical-align: middle;">${item.quantity}</td>
                <td class="align-right" style="vertical-align: middle;">$${formatMoney(item.unit_price)}</td>
                <td class="align-right" style="vertical-align: middle;">$${formatMoney(item.subtotal)}</td>
            `;
            itemsBody.appendChild(row);
        });
        
        document.getElementById("print-ticket-total").textContent = `$${formatMoney(sale.total)}`;
        
        // Detalle de pago dinámico en base al método
        const paymentDetailsDiv = document.getElementById("print-ticket-payment-details");
        let paymentHtml = "";
        
        if (sale.payment_method === 'efectivo') {
            const received = sale.cash_received > 0 ? sale.cash_received : sale.total;
            paymentHtml = `
                <p><strong>Método de Pago:</strong> Efectivo</p>
                <p><strong>Efectivo Recibido:</strong> $${formatMoney(received)}</p>
                <p><strong>Cambio:</strong> $${formatMoney(sale.change_given)}</p>
            `;
        } else if (sale.payment_method === 'tarjeta') {
            const folio = sale.card_folio ? sale.card_folio : '-';
            paymentHtml = `
                <p><strong>Método de Pago:</strong> Tarjeta Bancaria</p>
                <p><strong>Monto Cobrado:</strong> $${formatMoney(sale.total)}</p>
                <p><strong>No. Autorización:</strong> <strong>${folio}</strong></p>
            `;
        } else if (sale.payment_method === 'mixto') {
            const cashPart = sale.cash_received;
            const cardPart = sale.card_received > 0 ? sale.card_received : (sale.total - cashPart);
            const folio = sale.card_folio ? sale.card_folio : '-';
            paymentHtml = `
                <p><strong>Método de Pago:</strong> Pago Mixto</p>
                <p><strong>Pago Efectivo:</strong> $${formatMoney(cashPart)}</p>
                <p><strong>Pago Tarjeta:</strong> $${formatMoney(cardPart)}</p>
                <p><strong>No. Autorización:</strong> <strong>${folio}</strong></p>
            `;
        }
        paymentDetailsDiv.innerHTML = paymentHtml;
        
        // Ajustar overlays de impresión (ocultar todos y mostrar solo el activo)
        document.querySelectorAll('.print-only').forEach(el => el.classList.remove('active-print'));
        document.getElementById("print-ticket-overlay").classList.add('active-print');
        
        // Disparar ventana de impresión (silenciosa o estándar)
        setTimeout(async () => {
            const autoPrintEnabled = localStorage.getItem("aureum_auto_print") !== "false";
            const defaultPrinter = localStorage.getItem("aureum_default_printer") || "";
            
            if (autoPrintEnabled && window.electronAPI) {
                try {
                    const printOptions = {
                        silent: true,
                        printBackground: true
                    };
                    if (defaultPrinter) {
                        printOptions.deviceName = defaultPrinter;
                    }
                    const result = await window.electronAPI.printSilent(printOptions);
                    if (!result.success) {
                        console.warn("Impresión silenciosa falló, mostrando diálogo estándar:", result.error);
                        window.print();
                    }
                } catch(e) {
                    console.error("Error al realizar impresión silenciosa:", e);
                    window.print();
                }
            } else {
                window.print();
            }
        }, 300);
        
    } catch (err) {
        console.error("Error imprimiendo ticket:", err);
    }
}


// --- INVENTARIO (CRUD y Filtros) ---
let cachedInventory = [];

async function loadInventory() {
    try {
        const response = await fetch(`${API_BASE}/products`);
        cachedInventory = await response.json();
        filterInventory();
    } catch (err) {
        console.error("Error al cargar inventario:", err);
    }
}

function filterInventory() {
    const query = document.getElementById("inventario-search").value.trim().toLowerCase();
    const category = document.getElementById("inventario-filter-category").value;
    const body = document.getElementById("inventario-products-body");
    
    body.innerHTML = "";
    
    const filtered = cachedInventory.filter(p => {
        const matchesQuery = p.name.toLowerCase().includes(query) || 
                             p.barcode.includes(query) || 
                             (p.metal && p.metal.toLowerCase().includes(query)) ||
                             p.description.toLowerCase().includes(query);
                             
        const matchesCat = category === 'todas' || p.category === category;
        
        return matchesQuery && matchesCat;
    });
    
    if (filtered.length === 0) {
        body.innerHTML = `<tr><td colspan="9" class="text-center" style="padding: 2rem;">No se encontraron productos en el inventario.</td></tr>`;
        return;
    }
    
    filtered.forEach(p => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><code>${p.barcode}</code></td>
            <td><strong>${p.name}</strong></td>
            <td>${p.category}</td>
            <td>${p.metal || '-'}</td>
            <td>${p.weight_gr ? p.weight_gr + ' gr' : '-'}</td>
            <td class="text-right"><strong>$${formatMoney(p.price)}</strong></td>
            <td class="text-center"><span style="font-weight:bold;color:${p.stock > 0 ? '#10b981' : '#ef4444'};">${p.stock}</span></td>
            <td class="text-center">
                <button class="btn btn-sm btn-outline" style="padding:2px 8px;font-size:0.75rem;" onclick="printProductLabel(${p.id})">🏷️ Imprimir</button>
            </td>
            <td class="text-center">
                <button class="btn btn-sm btn-outline" style="margin-right:5px;" onclick="openEditProductModal(${p.id})">✏️</button>
                <button class="btn btn-sm btn-outline" style="margin-right:5px;" onclick="openKardexModal(${p.id})" title="Ver Kardex (Movimientos)">📦 Kardex</button>
                <button class="btn btn-sm btn-danger" onclick="deleteProduct(${p.id})">🗑️</button>
            </td>
        `;
        body.appendChild(row);
    });
}

function openNewProductModal() {
    document.getElementById("product-modal-title").textContent = "Nuevo Producto";
    document.getElementById("product-id").value = "";
    document.getElementById("product-barcode").value = "";
    document.getElementById("product-barcode").disabled = false;
    document.getElementById("btn-gen-barcode").classList.remove("hidden");
    document.getElementById("product-name").value = "";
    document.getElementById("product-category").value = "Anillos";
    document.getElementById("product-metal").value = "";
    document.getElementById("product-weight").value = "0";
    document.getElementById("product-price").value = "";
    document.getElementById("product-stock").value = "1";
    document.getElementById("product-description").value = "";
    
    document.getElementById("modal-product").classList.remove("hidden");
    updateModalBarcodePreview();
}

function openEditProductModal(productId) {
    const prod = cachedInventory.find(p => p.id === productId);
    if (!prod) return;
    
    document.getElementById("product-modal-title").textContent = "Editar Producto";
    document.getElementById("product-id").value = prod.id;
    document.getElementById("product-barcode").value = prod.barcode;
    document.getElementById("product-barcode").disabled = true; // No permitir cambiar código de barra al editar
    document.getElementById("btn-gen-barcode").classList.add("hidden");
    document.getElementById("product-name").value = prod.name;
    document.getElementById("product-category").value = prod.category;
    document.getElementById("product-metal").value = prod.metal || "";
    document.getElementById("product-weight").value = prod.weight_gr || 0;
    document.getElementById("product-price").value = prod.price;
    document.getElementById("product-stock").value = prod.stock;
    document.getElementById("product-description").value = prod.description || "";
    
    document.getElementById("modal-product").classList.remove("hidden");
    updateModalBarcodePreview();
}

async function saveProduct(e) {
    e.preventDefault();
    const id = document.getElementById("product-id").value;
    const barcode = document.getElementById("product-barcode").value.trim();
    const name = document.getElementById("product-name").value.trim();
    const category = document.getElementById("product-category").value;
    const metal = document.getElementById("product-metal").value.trim();
    const weight_gr = parseFloat(document.getElementById("product-weight").value) || 0;
    const price = parseFloat(document.getElementById("product-price").value);
    const stock = parseInt(document.getElementById("product-stock").value) || 0;
    const description = document.getElementById("product-description").value.trim();
    
    const prodData = { barcode, name, category, metal, weight_gr, price, stock, description };
    
    const url = id ? `${API_BASE}/products/${id}` : `${API_BASE}/products`;
    const method = id ? 'PUT' : 'POST';
    
    try {
        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(prodData)
        });
        
        const res = await response.json();
        if (res.success) {
            document.getElementById("modal-product").classList.add("hidden");
            loadInventory();
            alert("Producto guardado con éxito.");
        } else {
            alert("Error al guardar producto: " + (res.error || "Código duplicado"));
        }
    } catch (err) {
        console.error("Error guardando producto:", err);
    }
}

async function deleteProduct(productId) {
    if (!confirm("¿Está seguro de eliminar este producto del inventario? Esta acción es irreversible.")) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/products/${productId}`, { method: 'DELETE' });
        const res = await response.json();
        if (res.success) {
            loadInventory();
        } else {
            alert("No se pudo eliminar: " + res.error);
        }
    } catch(err) {
        console.error("Error al borrar:", err);
    }
}

function generateRandomBarcode() {
    // Generar número de 12 dígitos aleatorio
    let num = "";
    for (let i = 0; i < 12; i++) {
        num += Math.floor(Math.random() * 10);
    }
    document.getElementById("product-barcode").value = num;
    updateModalBarcodePreview();
}

// Actualizar vista previa del código de barras en el modal
function updateModalBarcodePreview() {
    const barcode = document.getElementById("product-barcode").value.trim();
    const barcodeSvg = document.getElementById("modal-barcode-preview");
    if (!barcodeSvg) return;
    
    barcodeSvg.innerHTML = "";
    if (!barcode) return;
    
    try {
        JsBarcode(barcodeSvg, barcode, {
            format: "CODE128",
            width: 1.5,
            height: 25,
            displayValue: true,
            fontSize: 10,
            background: "#ffffff",
            lineColor: "#000000",
            margin: 0
        });
    } catch(e) {
        barcodeSvg.innerHTML = `<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#ba1a1a" font-size="10">Código no válido</text>`;
    }
}

// Guardar producto e inmediatamente imprimir su etiqueta
async function saveProductAndPrint() {
    const form = document.getElementById("product-form");
    if (!form.reportValidity()) {
        return;
    }
    
    const id = document.getElementById("product-id").value;
    const barcode = document.getElementById("product-barcode").value.trim();
    const name = document.getElementById("product-name").value.trim();
    const category = document.getElementById("product-category").value;
    const metal = document.getElementById("product-metal").value.trim();
    const weight_gr = parseFloat(document.getElementById("product-weight").value) || 0;
    const price = parseFloat(document.getElementById("product-price").value);
    const stock = parseInt(document.getElementById("product-stock").value) || 0;
    const description = document.getElementById("product-description").value.trim();
    
    const prodData = { barcode, name, category, metal, weight_gr, price, stock, description };
    const url = id ? `${API_BASE}/products/${id}` : `${API_BASE}/products`;
    const method = id ? 'PUT' : 'POST';
    
    try {
        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(prodData)
        });
        
        const res = await response.json();
        if (res.success) {
            document.getElementById("modal-product").classList.add("hidden");
            await loadInventory();
            
            const printId = id ? parseInt(id) : res.id;
            printProductLabel(printId);
        } else {
            alert("Error al guardar producto: " + (res.error || "Código duplicado"));
        }
    } catch (err) {
        console.error("Error guardando y/o imprimiendo producto:", err);
    }
}

// Imprimir etiqueta individual
function printProductLabel(productId) {
    const p = cachedInventory.find(prod => prod.id === productId);
    if (!p) return;
    
    document.getElementById("print-lbl-name").textContent = p.name;
    document.getElementById("print-lbl-metal").textContent = p.metal || "Ley N/A";
    document.getElementById("print-lbl-weight").textContent = p.weight_gr > 0 ? `${p.weight_gr.toFixed(2)} gr` : "";
    document.getElementById("print-lbl-price").textContent = `$${formatMoney(p.price)}`;
    
    // Renderizar código de barra usando JsBarcode
    // Limpiar canvas anterior
    const barcodeSvg = document.getElementById("print-lbl-barcode");
    barcodeSvg.innerHTML = "";
    
    try {
        JsBarcode(barcodeSvg, p.barcode, {
            format: "CODE128",
            width: 1.5,
            height: 25,
            displayValue: true,
            fontSize: 10,
            background: "#ffffff",
            lineColor: "#000000",
            margin: 0
        });
    } catch(e) {
        console.error("Error generando código de barras en etiqueta:", e);
    }
    
    // Ajustar overlays de impresión (ocultar todos y mostrar solo el activo)
    document.querySelectorAll('.print-only').forEach(el => el.classList.remove('active-print'));
    document.getElementById("print-label-overlay").classList.add('active-print');
    
    setTimeout(() => {
        window.print();
    }, 300);
}


// --- TALLER / MANDAR A FABRICAR (ÓRDENES) ---
let cachedOrders = [];

async function loadTaller() {
    try {
        const response = await fetch(`${API_BASE}/custom_orders`);
        cachedOrders = await response.json();
        filterTaller();
    } catch (err) {
        console.error("Error al cargar taller:", err);
    }
}

function filterTaller() {
    const query = document.getElementById("taller-search").value.trim().toLowerCase();
    const status = document.getElementById("taller-filter-status").value;
    const body = document.getElementById("taller-orders-body");
    
    body.innerHTML = "";
    
    const filtered = cachedOrders.filter(o => {
        const matchesQuery = o.customer_name.toLowerCase().includes(query) || 
                             o.customer_phone.includes(query) ||
                             o.details.toLowerCase().includes(query) ||
                             (o.metal && o.metal.toLowerCase().includes(query));
                             
        const matchesStatus = status === 'todos' || o.status === status;
        
        return matchesQuery && matchesStatus;
    });
    
    if (filtered.length === 0) {
        body.innerHTML = `<tr><td colspan="11" class="text-center" style="padding: 2rem;">No se encontraron órdenes de fabricación.</td></tr>`;
        return;
    }
    
    filtered.forEach(o => {
        // Clase para badges
        let badgeClass = "badge-pending";
        if (o.status === "En Taller") badgeClass = "badge-workshop";
        else if (o.status === "Listo para Entrega") badgeClass = "badge-ready";
        else if (o.status === "Entregado") badgeClass = "badge-delivered";
        
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><code>#${String(o.id).padStart(4, '0')}</code></td>
            <td><strong>${o.customer_name}</strong></td>
            <td>${o.customer_phone}</td>
            <td style="max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${o.details}</td>
            <td>${o.metal || '-'}</td>
            <td>$${formatMoney(o.total_price)}</td>
            <td class="text-success">$${formatMoney(o.deposit)}</td>
            <td class="text-danger" style="font-weight:bold;">$${formatMoney(o.balance)}</td>
            <td>${formatSimpleDate(o.delivery_date)}</td>
            <td><span class="badge ${badgeClass}">${o.status}</span></td>
            <td>
                <button class="btn btn-sm btn-gold" onclick="openOrderDetailsModal(${o.id})">🔍 Detalle / Abonos</button>
            </td>
        `;
        body.appendChild(row);
    });
}

function openNewOrderModal() {
    document.getElementById("order-customer-name").value = "";
    document.getElementById("order-customer-phone").value = "";
    document.getElementById("order-metal").value = "";
    document.getElementById("order-weight").value = "0";
    
    // Poner fecha de compromiso por defecto en 7 días
    const d = new Date();
    d.setDate(d.getDate() + 7);
    document.getElementById("order-delivery-date").value = d.toISOString().split('T')[0];
    
    document.getElementById("order-details").value = "";
    document.getElementById("order-total-price").value = "";
    document.getElementById("order-deposit").value = "0";
    document.getElementById("order-payment-method").value = "efectivo";
    
    document.getElementById("modal-order").classList.remove("hidden");
}

async function saveCustomOrder(e) {
    e.preventDefault();
    const customer_name = document.getElementById("order-customer-name").value.trim();
    const customer_phone = document.getElementById("order-customer-phone").value.trim();
    const metal = document.getElementById("order-metal").value.trim();
    const weight_estimated = parseFloat(document.getElementById("order-weight").value) || 0;
    const delivery_date = document.getElementById("order-delivery-date").value;
    const details = document.getElementById("order-details").value.trim();
    const total_price = parseFloat(document.getElementById("order-total-price").value);
    const deposit = parseFloat(document.getElementById("order-deposit").value) || 0;
    const payment_method = document.getElementById("order-payment-method").value;
    
    if (deposit > total_price) {
        alert("El anticipo no puede ser mayor al precio acordado.");
        return;
    }
    
    const orderData = {
        customer_name,
        customer_phone,
        metal,
        weight_estimated,
        delivery_date,
        details,
        total_price,
        deposit,
        payment_method,
        user_id: currentUser.id // Auditoría de quién crea
    };
    
    try {
        const response = await fetch(`${API_BASE}/custom_orders`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        });
        
        const res = await response.json();
        if (res.success) {
            document.getElementById("modal-order").classList.add("hidden");
            loadTaller();
            alert("Orden de fabricación creada correctamente.");
            
            // Preguntar para imprimir el comprobante de anticipo inmediatamente
            if (confirm("¿Desea imprimir el comprobante de taller ahora?")) {
                printOrderReceiptFromId(res.order_id);
            }
        } else {
            alert("Error al crear la orden: " + res.error);
        }
    } catch (err) {
        console.error("Error guardando orden:", err);
    }
}

// Modal detallado de la orden de taller (donde se agregan abonos y se cambia de estado)
let currentViewingOrderId = null;

async function openOrderDetailsModal(orderId) {
    currentViewingOrderId = orderId;
    document.getElementById("payment-order-id").value = orderId;
    document.getElementById("payment-amount").value = "";
    
    try {
        const response = await fetch(`${API_BASE}/custom_orders/${orderId}`);
        const order = await response.json();
        
        // Poblar datos generales
        document.getElementById("detail-folio").textContent = String(order.id).padStart(4, '0');
        document.getElementById("detail-customer").textContent = order.customer_name;
        document.getElementById("detail-phone").textContent = order.customer_phone;
        document.getElementById("detail-order-date").textContent = formatDate(order.order_date);
        document.getElementById("detail-delivery-date").textContent = formatSimpleDate(order.delivery_date);
        document.getElementById("detail-metal").textContent = order.metal || "No especificado";
        document.getElementById("detail-weight").textContent = order.weight_estimated ? `${order.weight_estimated} gr` : "No especificado";
        document.getElementById("detail-details").textContent = order.details;
        
        // Financieros
        document.getElementById("detail-total").textContent = `$${formatMoney(order.total_price)}`;
        document.getElementById("detail-deposit").textContent = `$${formatMoney(order.deposit)}`;
        document.getElementById("detail-balance").textContent = `$${formatMoney(order.balance)}`;
        
        // Estado
        document.getElementById("detail-status-select").value = order.status;
        
        // Si el estado es "Entregado" u orden saldada, se restringen ciertas cosas
        if (order.status === 'Entregado' || order.balance <= 0) {
            document.getElementById("btn-register-payment").disabled = true;
            document.getElementById("payment-amount").disabled = true;
        } else {
            document.getElementById("btn-register-payment").disabled = false;
            document.getElementById("payment-amount").disabled = false;
            // Pre-cargar el abono con el saldo completo
            document.getElementById("payment-amount").value = order.balance.toFixed(2);
        }
        
        // Historial de pagos
        const paymentsBody = document.getElementById("order-payments-history-body");
        paymentsBody.innerHTML = "";
        
        if (order.payments.length === 0) {
            paymentsBody.innerHTML = `<tr><td colspan="3" class="text-center" style="padding:10px;color:#9ca3af;">Sin abonos registrados</td></tr>`;
        } else {
            order.payments.forEach(p => {
                const row = document.createElement("tr");
                row.innerHTML = `
                    <td>${formatDate(p.date)}</td>
                    <td style="text-transform: capitalize;">${p.payment_method}</td>
                    <td class="text-right" style="font-weight:bold;">$${formatMoney(p.amount)}</td>
                `;
                paymentsBody.appendChild(row);
            });
        }
        
        document.getElementById("modal-order-details").classList.remove("hidden");
    } catch(err) {
        console.error("Error al obtener detalles de la orden:", err);
    }
}

async function updateOrderStatus() {
    if (!currentViewingOrderId) return;
    const newStatus = document.getElementById("detail-status-select").value;
    
    try {
        const response = await fetch(`${API_BASE}/custom_orders/${currentViewingOrderId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        
        const res = await response.json();
        if (res.success) {
            alert("Estado de fabricación actualizado.");
            loadTaller();
            // Refrescar modal
            openOrderDetailsModal(currentViewingOrderId);
        } else {
            alert("Error al actualizar el estado: " + res.error);
        }
    } catch (err) {
        console.error("Error al actualizar estado:", err);
    }
}

async function saveOrderPayment(e) {
    e.preventDefault();
    if (!currentViewingOrderId) return;
    
    const amount = parseFloat(document.getElementById("payment-amount").value);
    const method = document.querySelector('input[name="payment-method-radio"]:checked').value;
    
    // Obtener saldo pendiente actual para verificar
    const balanceText = document.getElementById("detail-balance").textContent.replace(/[^0-9.-]+/g,"");
    const currentBalance = parseFloat(balanceText);
    
    if (amount > currentBalance + 0.01) {
        alert("El abono no puede exceder el saldo pendiente.");
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/custom_orders/${currentViewingOrderId}/payment`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ amount, payment_method: method })
        });
        
        const res = await response.json();
        if (res.success) {
            alert("Abono registrado con éxito.");
            loadTaller();
            
            // Si el abono liquida la orden, sugerir cambiar estado a Listo
            if (amount >= currentBalance - 0.01) {
                if (confirm("La orden ha sido liquidada. ¿Desea marcarla como 'Listo para Entrega'?")) {
                    document.getElementById("detail-status-select").value = "Listo para Entrega";
                    await updateOrderStatus();
                }
            }
            
            // Refrescar modal
            openOrderDetailsModal(currentViewingOrderId);
        } else {
            alert("Error al registrar abono: " + res.error);
        }
    } catch (err) {
        console.error("Error registrando abono:", err);
    }
}

function printOrderReceipt() {
    if (!currentViewingOrderId) return;
    printOrderReceiptFromId(currentViewingOrderId);
}

// Función central para imprimir el comprobante de taller
async function printOrderReceiptFromId(orderId) {
    try {
        const response = await fetch(`${API_BASE}/custom_orders/${orderId}`);
        if (!response.ok) return;
        const order = await response.json();
        
        // Llenar datos de la plantilla
        document.getElementById("print-order-id-txt").textContent = String(order.id).padStart(4, '0');
        document.getElementById("print-order-date-txt").textContent = formatDate(order.order_date);
        document.getElementById("print-order-delivery-txt").textContent = formatSimpleDate(order.delivery_date);
        document.getElementById("print-order-customer-txt").textContent = order.customer_name;
        document.getElementById("print-order-phone-txt").textContent = order.customer_phone;
        
        document.getElementById("print-order-details-txt").textContent = order.details;
        document.getElementById("print-order-metal-txt").textContent = order.metal || "No especificado";
        document.getElementById("print-order-weight-txt").textContent = order.weight_estimated || "0.00";
        
        document.getElementById("print-order-total-txt").textContent = `$${formatMoney(order.total_price)}`;
        document.getElementById("print-order-deposit-txt").textContent = `$${formatMoney(order.deposit)}`;
        document.getElementById("print-order-balance-txt").textContent = `$${formatMoney(order.balance)}`;
        document.getElementById("print-order-status-txt").textContent = order.status;
        
        // Cargar historial de pagos/abonos con sus métodos de pago en el ticket
        const paymentsListDiv = document.getElementById("print-order-payments-list");
        paymentsListDiv.innerHTML = "";
        if (order.payments && order.payments.length > 0) {
            let paymentsHtml = "<p style='text-align: left; font-weight: bold; margin-top: 2mm;'>Historial de Abonos:</p>";
            order.payments.forEach(p => {
                const methodLabel = p.payment_method === 'efectivo' ? 'Efectivo' : 'Tarjeta';
                paymentsHtml += `
                    <div class="financial-row" style="font-size: 9pt; font-weight: normal; margin-left: 2mm;">
                        <span>${formatDate(p.date)} (${methodLabel}):</span>
                        <span>$${formatMoney(p.amount)}</span>
                    </div>
                `;
            });
            paymentsListDiv.innerHTML = paymentsHtml;
        }
        
        // Ajustar vistas de impresión (ocultar todos y mostrar solo el activo)
        document.querySelectorAll('.print-only').forEach(el => el.classList.remove('active-print'));
        document.getElementById("print-order-overlay").classList.add('active-print');
        
        setTimeout(async () => {
            const autoPrintEnabled = localStorage.getItem("aureum_auto_print") !== "false";
            const defaultPrinter = localStorage.getItem("aureum_default_printer") || "";
            
            if (autoPrintEnabled && window.electronAPI) {
                try {
                    const printOptions = {
                        silent: true,
                        printBackground: true
                    };
                    if (defaultPrinter) {
                        printOptions.deviceName = defaultPrinter;
                    }
                    const result = await window.electronAPI.printSilent(printOptions);
                    if (!result.success) {
                        console.warn("Impresión silenciosa de orden falló, mostrando diálogo estándar:", result.error);
                        window.print();
                    }
                } catch(e) {
                    console.error("Error al realizar impresión silenciosa de orden:", e);
                    window.print();
                }
            } else {
                window.print();
            }
        }, 300);
        
    } catch(err) {
        console.error("Error al imprimir orden:", err);
    }
}


// --- SECCIÓN REPORTES ---
async function loadReports() {
    try {
        const response = await fetch(`${API_BASE}/reports/summary`, {
            headers: { 'X-User-Role': currentUser.role }
        });
        
        if (response.status === 403) {
            alert("No tienes permisos para ver reportes.");
            switchSection("section-pos", "Punto de Venta");
            return;
        }
        
        const summary = await response.json();
        
        // Llenar Tarjetas de Estadísticas
        document.getElementById("stat-today-sales").textContent = `$${formatMoney(summary.today_sales)}`;
        document.getElementById("stat-today-count").textContent = `${summary.today_sales_count} transacciones`;
        
        document.getElementById("stat-today-workshop").textContent = `$${formatMoney(summary.today_workshop)}`;
        document.getElementById("stat-today-business").textContent = `$${formatMoney(summary.today_business)}`;
        
        document.getElementById("stat-total-sales").textContent = `$${formatMoney(summary.total_sales)}`;
        document.getElementById("stat-total-count").textContent = `${summary.count_sales} transacciones`;
        
        document.getElementById("stat-total-workshop").textContent = `$${formatMoney(summary.total_workshop)}`;
        document.getElementById("stat-total-workshop-details").textContent = `Contratado: $${formatMoney(summary.total_workshop_contracted)} | Pendiente: $${formatMoney(summary.total_workshop_pending)}`;
        
        document.getElementById("stat-total-business").textContent = `$${formatMoney(summary.total_business_accumulated)}`;
        
        // --- Renderizar Gráfico Semanal (Line Chart) ---
        renderSalesChart(summary.last_7_days_sales, summary.last_7_days_workshop);
        
        // --- Renderizar Gráfico Métodos Pago (Doughnut Chart) ---
        renderPaymentMethodsChart(summary.payment_methods);
        
    } catch (err) {
        console.error("Error al cargar reportes:", err);
    }
}

function renderSalesChart(salesData, workshopData) {
    const ctx = document.getElementById('chart-sales-weekly').getContext('2d');
    
    // Consolidar etiquetas de los últimos 7 días
    // Creamos array de fechas locales para etiquetar
    const daysLabel = [];
    const salesValues = [];
    const workshopValues = [];
    
    // Generar los últimos 7 días como base
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dayStr = d.toISOString().split('T')[0];
        
        // Nombre del día abreviado
        const dayName = d.toLocaleDateString('es-MX', { weekday: 'short' });
        daysLabel.push(dayName + " " + d.getDate());
        
        // Buscar valor en ventas
        const saleDay = salesData.find(s => s.day === dayStr);
        salesValues.push(saleDay ? saleDay.val : 0);
        
        // Buscar valor en taller
        const workDay = workshopData.find(w => w.day === dayStr);
        workshopValues.push(workDay ? workDay.val : 0);
    }

    if (weeklyChart) {
        weeklyChart.destroy();
    }
    
    weeklyChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: daysLabel,
            datasets: [
                {
                    label: 'Ventas de Joyería ($)',
                    data: salesValues,
                    borderColor: '#d4af37',
                    backgroundColor: 'rgba(212, 175, 55, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.3
                },
                {
                    label: 'Ingresos Taller ($)',
                    data: workshopValues,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    tension: 0.3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: '#9ca3af', font: { family: 'Inter' } }
                }
            },
            scales: {
                x: {
                    grid: { color: '#2a2a32' },
                    ticks: { color: '#9ca3af' }
                },
                y: {
                    grid: { color: '#2a2a32' },
                    ticks: { color: '#9ca3af' },
                    beginAtZero: true
                }
            }
        }
    });
}

function renderPaymentMethodsChart(paymentData) {
    const ctx = document.getElementById('chart-payment-methods').getContext('2d');
    
    // Mapeo de métodos de pago
    const labels = [];
    const values = [];
    
    // Rellenar métodos
    const methods = {
        'efectivo': { label: 'Efectivo', color: '#10b981' },
        'tarjeta': { label: 'Tarjeta', color: '#3b82f6' },
        'mixto': { label: 'Mixto', color: '#d4af37' }
    };
    
    Object.keys(methods).forEach(key => {
        const item = paymentData.find(p => p.payment_method === key);
        labels.push(methods[key].label);
        values.push(item ? item.amount : 0);
    });

    if (paymentChart) {
        paymentChart.destroy();
    }
    
    paymentChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: values,
                backgroundColor: ['#10b981', '#3b82f6', '#d4af37'],
                borderColor: '#151519',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#9ca3af', font: { family: 'Inter' } }
                }
            }
        }
    });
}


// --- SECCIÓN USUARIOS (ADMIN ONLY) ---
let cachedUsers = [];

async function loadUsers() {
    try {
        const response = await fetch(`${API_BASE}/users`, {
            headers: { 'X-User-Role': currentUser.role }
        });
        
        if (response.status === 403) {
            alert("Acceso denegado.");
            switchSection("section-pos", "Punto de Venta");
            return;
        }
        
        cachedUsers = await response.json();
        const body = document.getElementById("usuarios-table-body");
        body.innerHTML = "";
        
        cachedUsers.forEach(u => {
            const row = document.createElement("tr");
            row.innerHTML = `
                <td><code>#${u.id}</code></td>
                <td><strong>${u.username}</strong></td>
                <td>${u.name}</td>
                <td><span style="text-transform: uppercase; font-size:0.8rem; font-weight:600; color:${u.role === 'admin' ? '#d4af37' : '#9ca3af'}">${u.role === 'admin' ? 'Administrador' : 'Cajero'}</span></td>
                <td class="text-center">
                    <span style="font-weight:bold; color:${u.active === 1 ? '#10b981' : '#ef4444'}">
                        ${u.active === 1 ? 'Activo' : 'Inactivo'}
                    </span>
                </td>
                <td class="text-center">
                    <button class="btn btn-sm btn-outline" onclick="openEditUserModal(${u.id})">✏️ Editar</button>
                </td>
            `;
            body.appendChild(row);
        });
        
    } catch (err) {
        console.error("Error cargando usuarios:", err);
    }
}

function openNewUserModal() {
    document.getElementById("user-modal-title").textContent = "Nuevo Usuario";
    document.getElementById("user-id").value = "";
    document.getElementById("user-username").value = "";
    document.getElementById("user-username").disabled = false;
    document.getElementById("user-name").value = "";
    document.getElementById("user-role").value = "cashier";
    document.getElementById("user-password").value = "";
    document.getElementById("user-password").required = true;
    document.getElementById("user-password-help").classList.add("hidden");
    document.getElementById("user-active-group").classList.add("hidden"); // Ocultar check activo para nuevo
    document.getElementById("user-active").checked = true;
    
    document.getElementById("modal-user").classList.remove("hidden");
}

function openEditUserModal(userId) {
    const user = cachedUsers.find(u => u.id === userId);
    if (!user) return;
    
    document.getElementById("user-modal-title").textContent = "Editar Usuario";
    document.getElementById("user-id").value = user.id;
    document.getElementById("user-username").value = user.username;
    document.getElementById("user-username").disabled = true; // No se puede cambiar el username
    document.getElementById("user-name").value = user.name;
    document.getElementById("user-role").value = user.role;
    
    // Contraseña no requerida al editar
    document.getElementById("user-password").value = "";
    document.getElementById("user-password").required = false;
    document.getElementById("user-password-help").classList.remove("hidden");
    
    // Mostrar campo activo
    document.getElementById("user-active-group").classList.remove("hidden");
    document.getElementById("user-active").checked = user.active === 1;
    
    document.getElementById("modal-user").classList.remove("hidden");
}

async function saveUser(e) {
    e.preventDefault();
    const id = document.getElementById("user-id").value;
    const username = document.getElementById("user-username").value.trim();
    const name = document.getElementById("user-name").value.trim();
    const role = document.getElementById("user-role").value;
    const password = document.getElementById("user-password").value.trim();
    const active = document.getElementById("user-active").checked ? 1 : 0;
    
    const userData = { username, name, role, active };
    if (password) {
        if (password.length < 6) {
            alert("La contraseña debe tener mínimo 6 caracteres.");
            return;
        }
        userData.password = password;
    }
    
    const url = id ? `${API_BASE}/users/${id}` : `${API_BASE}/users`;
    const method = id ? 'PUT' : 'POST';
    
    try {
        const response = await fetch(url, {
            method: method,
            headers: { 
                'Content-Type': 'application/json',
                'X-User-Role': currentUser.role
            },
            body: JSON.stringify(userData)
        });
        
        const res = await response.json();
        if (res.success) {
            document.getElementById("modal-user").classList.add("hidden");
            loadUsers();
            alert("Usuario guardado con éxito.");
        } else {
            alert("Error al guardar usuario: " + res.error);
        }
    } catch(err) {
        console.error("Error guardando usuario:", err);
    }
}


// --- SECCIÓN CONFIGURACIÓN ---
async function loadConfigForm() {
    if (currentUser.role !== 'admin') {
        alert("Acceso denegado.");
        switchSection("section-pos", "Punto de Venta");
        return;
    }
    
    document.getElementById("set-store-name").value = storeSettings.store_name || "";
    document.getElementById("set-store-subtitle").value = storeSettings.store_subtitle || "";
    document.getElementById("set-store-address").value = storeSettings.store_address || "";
    document.getElementById("set-store-phone").value = storeSettings.store_phone || "";
    document.getElementById("set-ticket-footer").value = storeSettings.ticket_footer || "";
    document.getElementById("set-order-footer").value = storeSettings.order_footer || "";
    
    // Configuración local de impresora
    const printerSelect = document.getElementById("set-default-printer");
    printerSelect.innerHTML = `<option value="">Cargando impresoras...</option>`;
    
    const savedPrinter = localStorage.getItem("aureum_default_printer") || "";
    const autoPrint = localStorage.getItem("aureum_auto_print") !== "false";
    document.getElementById("set-auto-print").checked = autoPrint;
    
    if (window.electronAPI) {
        try {
            const printers = await window.electronAPI.getPrinters();
            printerSelect.innerHTML = `<option value="">Predeterminada del Sistema</option>`;
            printers.forEach(p => {
                const opt = document.createElement("option");
                opt.value = p.name;
                opt.textContent = `${p.displayName || p.name} ${p.isDefault ? '(Predeterminada)' : ''}`;
                if (p.name === savedPrinter) {
                    opt.selected = true;
                }
                printerSelect.appendChild(opt);
            });
        } catch(err) {
            console.error("Error al obtener impresoras de Electron:", err);
            printerSelect.innerHTML = `<option value="">Error al cargar impresoras</option>`;
        }
    } else {
        printerSelect.innerHTML = `<option value="">No disponible (ejecutar en Electron)</option>`;
    }
}

async function saveSettings(e) {
    e.preventDefault();
    
    const store_name = document.getElementById("set-store-name").value.trim();
    const store_subtitle = document.getElementById("set-store-subtitle").value.trim();
    const store_address = document.getElementById("set-store-address").value.trim();
    const store_phone = document.getElementById("set-store-phone").value.trim();
    const ticket_footer = document.getElementById("set-ticket-footer").value.trim();
    const order_footer = document.getElementById("set-order-footer").value.trim();
    
    const settingsData = {
        store_name,
        store_subtitle,
        store_address,
        store_phone,
        ticket_footer,
        order_footer
    };
    
    try {
        const response = await fetch(`${API_BASE}/settings`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'X-User-Role': currentUser.role
            },
            body: JSON.stringify(settingsData)
        });
        
        const res = await response.json();
        if (res.success) {
            // Guardar configuraciones locales de impresora y auto-impresión
            const defaultPrinter = document.getElementById("set-default-printer").value;
            const autoPrint = document.getElementById("set-auto-print").checked;
            localStorage.setItem("aureum_default_printer", defaultPrinter);
            localStorage.setItem("aureum_auto_print", autoPrint ? "true" : "false");
            
            alert("Configuración guardada con éxito.");
            await loadStoreSettings(); // Recargar y aplicar
        } else {
            alert("Error al guardar configuración: " + res.error);
        }
    } catch(err) {
        console.error("Error al guardar configuración:", err);
        alert("Error de red al guardar configuración.");
    }
}


// --- AUXILIARES Y FORMATOS ---
function formatMoney(amount) {
    if (isNaN(amount) || amount === null) return "0.00";
    return Number(amount).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function formatDate(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;
    return date.toLocaleString('es-MX', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function formatSimpleDate(dateString) {
    if (!dateString) return "";
    // dateString es YYYY-MM-DD
    const parts = dateString.split('-');
    if (parts.length !== 3) return dateString;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// Retardo de busquedas (Debounce)
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// --- LOGICA DE CATÁLOGO DEL PUNTO DE VENTA (POS) ---
async function loadPOSCatalog() {
    try {
        const response = await fetch(`${API_BASE}/products`);
        if (response.ok) {
            posProductsCatalog = await response.json();
            
            // Renderizar respetando filtros actuales
            const activePill = document.querySelector(".category-pill.active");
            const activeCat = activePill ? activePill.getAttribute("data-category") : 'todas';
            const query = document.getElementById("pos-search-input").value.trim();
            renderPOSCatalog(activeCat, query);
        }
    } catch (err) {
        console.error("Error al cargar el catálogo del POS:", err);
    }
}

function renderPOSCatalog(filterCategory = 'todas', query = '') {
    const grid = document.getElementById("pos-catalog-grid");
    grid.innerHTML = "";
    
    const filtered = posProductsCatalog.filter(p => {
        const matchesCategory = filterCategory === 'todas' || p.category === filterCategory;
        const matchesQuery = !query || 
                             p.name.toLowerCase().includes(query.toLowerCase()) || 
                             p.barcode.includes(query) || 
                             (p.metal && p.metal.toLowerCase().includes(query.toLowerCase())) ||
                             p.category.toLowerCase().includes(query.toLowerCase());
        return matchesCategory && matchesQuery;
    });
    
    if (filtered.length === 0) {
        grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 2rem;">No hay productos disponibles</div>`;
        return;
    }
    
    filtered.forEach(p => {
        const card = document.createElement("div");
        card.className = `catalog-card ${p.stock <= 0 ? 'out-of-stock' : ''}`;
        
        let emoji = "💎";
        if (p.category === "Anillos") emoji = "💍";
        else if (p.category === "Cadenas") emoji = "⛓️";
        else if (p.category === "Pulseras") emoji = "📿";
        else if (p.category === "Relojes") emoji = "⌚";
        else if (p.category === "Dijes") emoji = "🧿";
        else if (p.category === "Aretes") emoji = "✨";
        
        card.innerHTML = `
            <div class="catalog-card-icon">${emoji}</div>
            <div class="catalog-card-body">
                <div class="catalog-card-name" title="${p.name}">${p.name}</div>
                <div class="catalog-card-meta">${p.metal || 'Sin metal'} | ${p.weight_gr ? p.weight_gr.toFixed(2) + 'g' : '0.00g'}</div>
                <div class="catalog-card-footer">
                    <span class="catalog-card-price">$${formatMoney(p.price)}</span>
                    <span class="catalog-card-stock ${p.stock > 0 ? 'text-success' : 'text-danger'}">
                        Stock: ${p.stock}
                    </span>
                </div>
            </div>
        `;
        
        if (p.stock > 0) {
            card.addEventListener("click", () => {
                addProductToCart(p);
            });
        }
        
        grid.appendChild(card);
    });
}

// Actualizar visualización del cart flotante interactivo (Shrine Style)
function updateFloatingCartUI() {
    const previewCapsule = document.getElementById("floating-cart-preview");
    if (!previewCapsule) return;
    
    if (cart.length === 0) {
        previewCapsule.classList.add("hidden");
        return;
    }
    
    previewCapsule.classList.remove("hidden");
    
    const countBadge = document.getElementById("floating-cart-preview-count");
    const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    countBadge.textContent = totalItemsCount;
    
    const itemsPreview = document.getElementById("floating-cart-preview-items");
    itemsPreview.innerHTML = "";
    
    // Mostramos un emoji representativo por cada item en el carrito (máximo 3)
    const uniqueItems = cart.slice(0, 3);
    uniqueItems.forEach(item => {
        const prod = posProductsCatalog.find(p => p.id === item.product_id);
        let emoji = "💎";
        if (prod) {
            if (prod.category === "Anillos") emoji = "💍";
            else if (prod.category === "Cadenas") emoji = "⛓️";
            else if (prod.category === "Pulseras") emoji = "📿";
            else if (prod.category === "Relojes") emoji = "⌚";
            else if (prod.category === "Dijes") emoji = "🧿";
            else if (prod.category === "Aretes") emoji = "✨";
        }
        
        const span = document.createElement("span");
        span.className = "floating-cart-item-emoji";
        span.textContent = emoji;
        itemsPreview.appendChild(span);
    });
    
    if (cart.length > 3) {
        const moreSpan = document.createElement("span");
        moreSpan.className = "floating-cart-item-more";
        moreSpan.textContent = `+${cart.length - 3}`;
        itemsPreview.appendChild(moreSpan);
    }
}

// --- SECCIÓN HISTORIAL DE VENTAS (TICKETS) ---
let cachedSales = [];

async function loadTickets() {
    try {
        const response = await fetch(`${API_BASE}/sales`);
        if (!response.ok) return;
        
        cachedSales = await response.json();
        renderTicketsTable(cachedSales);
    } catch (err) {
        console.error("Error al cargar historial de ventas:", err);
    }
}

function renderTicketsTable(sales) {
    const body = document.getElementById("tickets-table-body");
    body.innerHTML = "";
    
    if (sales.length === 0) {
        body.innerHTML = `
            <tr class="empty-row">
                <td colspan="7" class="text-center">No se encontraron ventas registradas.</td>
            </tr>
        `;
        return;
    }
    
    sales.forEach(sale => {
        const row = document.createElement("tr");
        const methodLabel = sale.payment_method === 'efectivo' ? '💵 Efectivo' : 
                            sale.payment_method === 'tarjeta' ? '💳 Tarjeta' : '🔄 Mixto';
        
        row.innerHTML = `
            <td><code>#${String(sale.id).padStart(5, '0')}</code></td>
            <td>${formatDate(sale.date)}</td>
            <td><strong>${sale.customer_name || 'Público General'}</strong></td>
            <td>${sale.cashier_name}</td>
            <td>${methodLabel}</td>
            <td class="text-right"><strong>$${formatMoney(sale.total)}</strong></td>
            <td class="text-center">
                <button class="btn btn-sm btn-outline" onclick="printTicket(${sale.id})">🖨️ Reimprimir</button>
            </td>
        `;
        body.appendChild(row);
    });
}

function filterTickets() {
    const query = document.getElementById("tickets-search").value.toLowerCase().trim();
    const filterDate = document.getElementById("tickets-filter-date").value;
    
    const filtered = cachedSales.filter(sale => {
        if (filterDate) {
            const saleDatePart = sale.date.split(" ")[0];
            if (saleDatePart !== filterDate) return false;
        }
        
        if (query) {
            const customer = (sale.customer_name || '').toLowerCase();
            const folio = String(sale.id);
            const cashier = (sale.cashier_name || '').toLowerCase();
            const method = sale.payment_method.toLowerCase();
            
            const match = customer.includes(query) || 
                          folio.includes(query) || 
                          cashier.includes(query) || 
                          method.includes(query);
            if (!match) return false;
        }
        
        return true;
    });
    
    renderTicketsTable(filtered);
}

// --- KARDEX (HISTORIAL DE MOVIMIENTOS) ---
async function openKardexModal(productId) {
    try {
        const response = await fetch(`${API_BASE}/products/${productId}/movements`, {
            headers: { 'X-User-Role': currentUser.role }
        });
        
        if (!response.ok) {
            alert("Error al cargar el Kardex del producto.");
            return;
        }
        
        const data = await response.json();
        const p = data.product;
        const movements = data.movements;
        
        // Llenar información del producto
        document.getElementById("kardex-product-name").textContent = p.name;
        document.getElementById("kardex-product-barcode").textContent = p.barcode;
        document.getElementById("kardex-product-category").textContent = p.category;
        
        const stockSpan = document.getElementById("kardex-product-stock");
        stockSpan.textContent = p.stock;
        stockSpan.style.color = p.stock > 0 ? '#10b981' : '#ef4444';
        
        // Llenar tabla de movimientos
        const body = document.getElementById("kardex-movements-body");
        body.innerHTML = "";
        
        if (movements.length === 0) {
            body.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center" style="padding: 1.5rem;">No se registran movimientos para este artículo.</td>
                </tr>
            `;
        } else {
            movements.forEach(m => {
                const row = document.createElement("tr");
                
                // Tipo badge
                const typeBadge = m.type === 'entrada' 
                    ? `<span class="badge" style="background-color: rgba(16, 185, 129, 0.15); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.3);">Entrada</span>` 
                    : `<span class="badge" style="background-color: rgba(239, 68, 68, 0.15); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.3);">Salida</span>`;
                
                // Ticket button
                let ticketCell = "-";
                if (m.sale_id) {
                    ticketCell = `
                        <button class="btn btn-sm btn-outline" style="padding: 2px 8px; font-size: 0.72rem;" onclick="printTicketFromKardex(${m.sale_id})">
                            📄 Ticket #${String(m.sale_id).padStart(5, '0')}
                        </button>
                    `;
                }
                
                row.innerHTML = `
                    <td>${formatDate(m.date)}</td>
                    <td>${typeBadge}</td>
                    <td>${m.concept}</td>
                    <td class="text-center"><strong>${m.quantity}</strong></td>
                    <td class="text-center">${ticketCell}</td>
                `;
                body.appendChild(row);
            });
        }
        
        // Mostrar modal
        document.getElementById("modal-kardex").classList.remove("hidden");
    } catch (err) {
        console.error("Error al abrir Kardex:", err);
    }
}

function printTicketFromKardex(saleId) {
    printTicket(saleId);
}

// --- KARDEX GLOBAL DE ARTÍCULOS ---
let cachedKardexMovements = [];

async function loadKardexGlobal() {
    const body = document.getElementById("kardex-global-body");
    body.innerHTML = `<tr><td colspan="7" class="text-center" style="padding: 2rem; color: var(--text-muted);">Cargando movimientos...</td></tr>`;
    
    try {
        const response = await fetch(`${API_BASE}/products/movements`, {
            headers: { 'X-User-Role': currentUser ? currentUser.role : '' }
        });
        
        if (!response.ok) {
            body.innerHTML = `<tr><td colspan="7" class="text-center" style="padding: 2rem; color: #ef4444;">Error al cargar los movimientos.</td></tr>`;
            return;
        }
        
        cachedKardexMovements = await response.json();
        renderKardexGlobalTable(cachedKardexMovements);
    } catch (err) {
        console.error("Error al cargar Kardex Global:", err);
        body.innerHTML = `<tr><td colspan="7" class="text-center" style="padding: 2rem; color: #ef4444;">No se pudo conectar al servidor.</td></tr>`;
    }
}

function filterKardexGlobal() {
    const query = (document.getElementById("kardex-global-search").value || "").toLowerCase().trim();
    const typeFilter = document.getElementById("kardex-global-type").value;
    const dateFilter = document.getElementById("kardex-global-date").value;
    
    const filtered = cachedKardexMovements.filter(m => {
        // Filtro por texto (nombre o código)
        if (query) {
            const name = (m.product_name || "").toLowerCase();
            const barcode = (m.product_barcode || "").toLowerCase();
            const concept = (m.concept || "").toLowerCase();
            if (!name.includes(query) && !barcode.includes(query) && !concept.includes(query)) return false;
        }
        
        // Filtro por tipo
        if (typeFilter && m.type !== typeFilter) return false;
        
        // Filtro por fecha
        if (dateFilter) {
            const movDate = (m.date || "").split(" ")[0];
            if (movDate !== dateFilter) return false;
        }
        
        return true;
    });
    
    renderKardexGlobalTable(filtered);
}

function clearKardexFilters() {
    document.getElementById("kardex-global-search").value = "";
    document.getElementById("kardex-global-type").value = "";
    document.getElementById("kardex-global-date").value = "";
    renderKardexGlobalTable(cachedKardexMovements);
}

function renderKardexGlobalTable(movements) {
    const body = document.getElementById("kardex-global-body");
    const countEl = document.getElementById("kardex-result-count");
    body.innerHTML = "";
    
    if (countEl) countEl.textContent = movements.length;
    
    if (movements.length === 0) {
        body.innerHTML = `
            <tr class="empty-row">
                <td colspan="7" class="text-center" style="padding: 2rem;">No se encontraron movimientos con los filtros aplicados.</td>
            </tr>
        `;
        return;
    }
    
    movements.forEach(m => {
        const row = document.createElement("tr");
        
        // Badge de tipo
        const typeBadge = m.type === 'entrada'
            ? `<span class="badge" style="background-color: rgba(16,185,129,0.15); color: #10b981; border: 1px solid rgba(16,185,129,0.3); padding: 2px 10px; border-radius: 100px; font-size: 0.78rem; font-weight: 600;">↑ Entrada</span>`
            : `<span class="badge" style="background-color: rgba(239,68,68,0.15); color: #ef4444; border: 1px solid rgba(239,68,68,0.3); padding: 2px 10px; border-radius: 100px; font-size: 0.78rem; font-weight: 600;">↓ Salida</span>`;
        
        // Botón de ticket si aplica
        let ticketCell = `<span style="color: var(--text-muted);">—</span>`;
        if (m.sale_id) {
            ticketCell = `<button class="btn btn-sm btn-outline" style="padding: 2px 10px; font-size: 0.76rem;" onclick="printTicket(${m.sale_id})">📄 #${String(m.sale_id).padStart(5, '0')}</button>`;
        }
        
        row.innerHTML = `
            <td style="white-space: nowrap; font-size: 0.83rem;">${formatDate(m.date)}</td>
            <td><strong style="color: var(--primary);">${m.product_name || '-'}</strong></td>
            <td><code style="font-size: 0.8rem;">${m.product_barcode || '-'}</code></td>
            <td>${typeBadge}</td>
            <td style="font-size: 0.88rem;">${m.concept || '-'}</td>
            <td class="text-center"><strong>${m.quantity}</strong></td>
            <td class="text-center">${ticketCell}</td>
        `;
        body.appendChild(row);
    });
}
