let products = Array.isArray(window.ShopNestProducts) ? window.ShopNestProducts : [];

const allowedCategories = new Set([
  "Fashion",
  "Beauty",
  "Electronics",
  "Home & Living",
  "Digital Products",
  "International Deals",
]);
const productGrid = document.querySelector("#product-grid");
const searchForm = document.querySelector("#product-search");
const searchInput = document.querySelector("#search-input");
const filterButtons = document.querySelectorAll(".filter-chip");
const categoryLinks = document.querySelectorAll("[data-category]");
const currencyFilter = document.querySelector("#currency-filter");
const priceSort = document.querySelector("#price-sort");
const productDialog = document.querySelector("#product-dialog");
const productDetailContent = document.querySelector("#product-detail-content");
const dialogCloseButton = document.querySelector(".dialog-close");
const menuButton = document.querySelector(".menu-button");
const navLinks = document.querySelector("#nav-links");
const year = document.querySelector("#year");

let activeFilter = "All";
let searchQuery = "";
let activeCurrency = "All";
let activeSort = "featured";

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

function isValidProduct(product) {
  if (
    !product ||
    typeof product.id !== "string" ||
    typeof product.title !== "string" ||
    typeof product.description !== "string" ||
    typeof product.merchant !== "string" ||
    typeof product.destination !== "string" ||
    !allowedCategories.has(product.category) ||
    !Number.isFinite(product.price) ||
    product.price < 0 ||
    !["NGN", "USD"].includes(product.currency) ||
    typeof product.image !== "string" ||
    typeof product.imageAlt !== "string"
  ) {
    return false;
  }

  try {
    return new URL(product.affiliateUrl).protocol === "https:";
  } catch {
    return false;
  }
}

function loadStoredProducts() {
  try {
    const stored = localStorage.getItem("shopnest.demo.products");
    if (stored === null) {
      return products;
    }

    const parsedProducts = JSON.parse(stored);
    if (!Array.isArray(parsedProducts)) {
      throw new TypeError("Saved catalogue data must be a product list.");
    }

    const validProducts = parsedProducts.filter(isValidProduct);
    if (validProducts.length !== parsedProducts.length) {
      console.error("Some saved ShopNest products were invalid and were not displayed.");
    }

    return validProducts;
  } catch (error) {
    console.error("Could not load the saved ShopNest catalogue; using demonstration products.", error);
    return products;
  }
}

products = loadStoredProducts();

function formatPrice(product) {
  const locale = product.currency === "NGN" ? "en-NG" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: product.currency,
    currencyDisplay: "code",
    maximumFractionDigits: product.currency === "NGN" ? 0 : 2,
  }).format(product.price);
}

function renderProduct(product) {
  return `
    <article class="product-card">
      <div class="product-image">
        <img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.imageAlt)}" loading="lazy" />
        <span class="demo-badge">Demo product</span>
      </div>
      <div class="product-card-content">
        <p class="product-category">${escapeHTML(product.category)}</p>
        <h3>${escapeHTML(product.title)}</h3>
        <p class="product-description">${escapeHTML(product.description)}</p>
        <div class="product-card-footer">
          <span class="product-price">${escapeHTML(formatPrice(product))}</span>
          <span class="product-merchant">${escapeHTML(product.merchant)}</span>
        </div>
        <div class="product-card-actions">
          <button class="product-detail-button" type="button" data-view-product="${escapeHTML(product.id)}">
            View details
          </button>
          <a class="product-buy-button" href="${escapeHTML(product.affiliateUrl)}" target="_blank" rel="noopener noreferrer">
            Demo seller link <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p class="affiliate-note">Demo link only · No live affiliate tracking or checkout</p>
      </div>
    </article>
  `;
}

function sortProducts(items) {
  if (activeSort === "featured") {
    return items;
  }

  return items.sort((first, second) => {
    if (activeCurrency === "All" && first.currency !== second.currency) {
      return first.currency.localeCompare(second.currency);
    }

    const priceOrder = first.price - second.price;
    return activeSort === "price-asc" ? priceOrder : -priceOrder;
  });
}

function renderCatalog() {
  if (!productGrid) {
    return;
  }

  const visibleProducts = sortProducts(
    products.filter((product) => {
      if (product.enabled === false) {
        return false;
      }

      const matchesCategory =
        activeFilter === "All" || product.category === activeFilter;
      const matchesCurrency =
        activeCurrency === "All" || product.currency === activeCurrency;
      const searchText = [
        product.title,
        product.description,
        product.merchant,
        product.category,
        product.currency,
        product.destination,
      ]
        .join(" ")
        .toLocaleLowerCase();

      return (
        matchesCategory &&
        matchesCurrency &&
        searchText.includes(searchQuery.toLocaleLowerCase())
      );
    }),
  );
  const validProducts = visibleProducts.filter(isValidProduct);
  const invalidCount = visibleProducts.length - validProducts.length;
  const productMarkup = validProducts.map(renderProduct).join("");
  const errorMarkup = invalidCount
    ? `<p class="catalog-error" role="status">${invalidCount} demo listing${invalidCount === 1 ? "" : "s"} could not be displayed because its product details or link are invalid.</p>`
    : "";

  if (productMarkup || errorMarkup) {
    productGrid.innerHTML = productMarkup + errorMarkup;
    return;
  }

  const message = searchQuery
    ? `No demo products match “${escapeHTML(searchQuery)}”. Try another search or choose a category.`
    : "There are no demo products in this selection.";
  productGrid.innerHTML = `
    <div class="empty-state">
      <span class="empty-state-icon" aria-hidden="true">⌕</span>
      <h3>No matching products</h3>
      <p>${message}</p>
    </div>
  `;
}

function openProductDetails(productId) {
  const product = products.find((item) => item.id === productId);
  if (!product || !isValidProduct(product) || !productDialog || !productDetailContent) {
    return;
  }

  const details = Array.isArray(product.details)
    ? product.details.map((detail) => `<li>${escapeHTML(detail)}</li>`).join("")
    : "";
  productDetailContent.innerHTML = `
    <div class="product-detail-layout">
      <div class="product-detail-image">
        <img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.imageAlt)}" />
      </div>
      <div class="product-detail-copy">
        <p class="section-kicker">${escapeHTML(product.category)} · Demonstration product</p>
        <h2 id="product-dialog-title">${escapeHTML(product.title)}</h2>
        <p>${escapeHTML(product.description)}</p>
        <p class="product-detail-price">${escapeHTML(formatPrice(product))}</p>
        <dl class="product-detail-meta">
          <div><dt>Example merchant</dt><dd>${escapeHTML(product.merchant)}</dd></div>
          <div><dt>Example destination</dt><dd>${escapeHTML(product.destination)}</dd></div>
          <div><dt>Currency</dt><dd>${escapeHTML(product.currency)} (not converted)</dd></div>
        </dl>
        ${details ? `<ul class="product-detail-list">${details}</ul>` : ""}
        <p class="detail-disclosure">
          Demonstration only. This link is not a real affiliate link. No order, payment or commission is processed.
        </p>
        <a class="product-buy-button detail-buy-button" href="${escapeHTML(product.affiliateUrl)}" target="_blank" rel="noopener noreferrer">
          Open demo seller link <span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
  `;

  if (!productDialog.open) {
    productDialog.showModal();
  }
}

function setFilter(category) {
  activeFilter = allowedCategories.has(category) ? category : "All";
  filterButtons.forEach((button) => {
    const isActive = button.dataset.filter === activeFilter;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  renderCatalog();
}

if (year) {
  year.textContent = new Date().getFullYear();
}

if (searchForm && searchInput) {
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    searchQuery = searchInput.value.trim();
    renderCatalog();
  });

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value.trim();
    renderCatalog();
  });
}

if (currencyFilter) {
  currencyFilter.addEventListener("change", () => {
    activeCurrency = currencyFilter.value;
    renderCatalog();
  });
}

if (priceSort) {
  priceSort.addEventListener("change", () => {
    activeSort = priceSort.value;
    renderCatalog();
  });
}

filterButtons.forEach((button) => {
  button.setAttribute("aria-pressed", String(button.dataset.filter === activeFilter));
  button.addEventListener("click", () => setFilter(button.dataset.filter));
});

categoryLinks.forEach((link) => {
  link.addEventListener("click", () => {
    setFilter(link.dataset.category);
    if (searchInput) {
      searchInput.value = "";
      searchQuery = "";
      renderCatalog();
    }
  });
});

if (productGrid) {
  productGrid.addEventListener("click", (event) => {
    const detailButton = event.target.closest("[data-view-product]");
    if (detailButton) {
      openProductDetails(detailButton.dataset.viewProduct);
    }
  });
}

if (dialogCloseButton && productDialog) {
  dialogCloseButton.addEventListener("click", () => productDialog.close());
  productDialog.addEventListener("click", (event) => {
    if (event.target === productDialog) {
      productDialog.close();
    }
  });
}

if (menuButton && navLinks) {
  menuButton.addEventListener("click", () => {
    const isOpen = menuButton.getAttribute("aria-expanded") !== "true";
    menuButton.setAttribute("aria-expanded", String(isOpen));
    menuButton.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    navLinks.classList.toggle("is-open", isOpen);
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("is-open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation menu");
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (productDialog && productDialog.open) {
        productDialog.close();
      }
      navLinks.classList.remove("is-open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation menu");
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 640) {
      navLinks.classList.remove("is-open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open navigation menu");
    }
  });
}

window.addEventListener("storage", (event) => {
  if (event.key === "shopnest.demo.products" || event.key === null) {
    products = loadStoredProducts();
    renderCatalog();
  }
});

renderCatalog();
