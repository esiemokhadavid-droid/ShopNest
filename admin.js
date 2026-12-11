(() => {
  "use strict";

  const PRODUCT_STORAGE_KEY = "shopnest.demo.products";
  const SETTINGS_STORAGE_KEY = "shopnest.demo.settings";
  const categories = [
    "Fashion",
    "Beauty",
    "Electronics",
    "Home & Living",
    "Digital Products",
    "International Deals",
  ];
  const demoClickCounts = {
    "demo-linen-tote": 26,
    "demo-shea-body-butter": 22,
    "demo-wireless-headphones": 31,
    "demo-ceramic-mug": 14,
    "demo-digital-planner": 18,
    "demo-travel-sneakers": 17,
  };
  const defaultSettings = {
    brandName: "ShopNest",
    tagline: "Discover. Shop. Save.",
    supportEmail: "",
    partnerEmail: "",
  };

  const notice = document.querySelector("#admin-notice");
  const productDialog = document.querySelector("#product-dialog");
  const productForm = document.querySelector("#product-form");
  const productFormError = document.querySelector("#product-form-error");
  const imageFileInput = document.querySelector("#product-image-file");
  const imagePreview = document.querySelector("#image-preview");
  const imagePreviewEmpty = document.querySelector("#image-preview-empty");
  const tableBody = document.querySelector("#product-table-body");
  const tableEmpty = document.querySelector("#table-empty");
  const productSearch = document.querySelector("#product-search");
  const categoryFilter = document.querySelector("#category-filter");
  const statusFilter = document.querySelector("#status-filter");
  const affiliateLinkList = document.querySelector("#affiliate-link-list");
  const sidebar = document.querySelector("#admin-sidebar");
  const sidebarToggle = document.querySelector("#sidebar-toggle");
  const sidebarScrim = document.querySelector("#sidebar-scrim");
  const settingsForm = document.querySelector("#settings-form");

  let uploadedImageData = "";
  let editingProduct = null;
  let products = loadProducts();
  let settings = loadSettings();

  function showNotice(message, isError) {
    notice.textContent = message;
    notice.hidden = false;
    notice.classList.toggle("is-error", Boolean(isError));
  }

  function clearNotice() {
    notice.hidden = true;
    notice.textContent = "";
    notice.classList.remove("is-error");
  }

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

  function formatPrice(product) {
    const locale = product.currency === "NGN" ? "en-NG" : "en-US";
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: product.currency,
      currencyDisplay: "code",
      maximumFractionDigits: product.currency === "NGN" ? 0 : 2,
    }).format(product.price);
  }

  function normalizeProduct(product) {
    return {
      ...product,
      productType:
        product.productType ||
        (product.category === "Digital Products" ? "digital" : "physical"),
      enabled: product.enabled !== false,
      isDemo: true,
    };
  }

  function isValidProduct(product) {
    if (
      !product ||
      typeof product.id !== "string" ||
      typeof product.title !== "string" ||
      !product.title.trim() ||
      typeof product.description !== "string" ||
      !product.description.trim() ||
      !categories.includes(product.category) ||
      !Number.isFinite(product.price) ||
      product.price < 0 ||
      !["NGN", "USD"].includes(product.currency) ||
      typeof product.merchant !== "string" ||
      !product.merchant.trim() ||
      typeof product.destination !== "string" ||
      !product.destination.trim() ||
      !["physical", "digital"].includes(product.productType) ||
      typeof product.enabled !== "boolean" ||
      typeof product.image !== "string" ||
      !product.image.trim() ||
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

  function loadProducts() {
    const defaults = Array.isArray(window.ShopNestProducts)
      ? window.ShopNestProducts.map(normalizeProduct)
      : [];

    try {
      const stored = localStorage.getItem(PRODUCT_STORAGE_KEY);
      if (stored === null) {
        return defaults;
      }

      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed)) {
        throw new TypeError("Saved catalogue data must be a product list.");
      }

      const normalized = parsed.map(normalizeProduct);
      const valid = normalized.filter(isValidProduct);
      if (valid.length !== normalized.length) {
        showNotice("Some saved product entries were invalid and were omitted. Review the catalogue before continuing.", true);
      }
      return valid;
    } catch (error) {
      console.error("Could not read the saved ShopNest catalogue.", error);
      showNotice("Saved catalogue data could not be read. The demo products are shown; local changes may not be available.", true);
      return defaults;
    }
  }

  function loadSettings() {
    try {
      const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (stored === null) {
        return { ...defaultSettings };
      }

      const parsed = JSON.parse(stored);
      return {
        brandName: typeof parsed.brandName === "string" ? parsed.brandName : defaultSettings.brandName,
        tagline: typeof parsed.tagline === "string" ? parsed.tagline : defaultSettings.tagline,
        supportEmail: typeof parsed.supportEmail === "string" ? parsed.supportEmail : "",
        partnerEmail: typeof parsed.partnerEmail === "string" ? parsed.partnerEmail : "",
      };
    } catch (error) {
      console.error("Could not read the saved ShopNest settings.", error);
      showNotice("Saved settings could not be read. Default preview settings are shown.", true);
      return { ...defaultSettings };
    }
  }

  function persistProducts(nextProducts) {
    if (!Array.isArray(nextProducts) || nextProducts.some((product) => !isValidProduct(product))) {
      showNotice("Product details are incomplete or invalid. Check the URL, category, price and required fields.", true);
      return false;
    }

    try {
      localStorage.setItem(PRODUCT_STORAGE_KEY, JSON.stringify(nextProducts));
    } catch (error) {
      console.error("Could not save the ShopNest catalogue to localStorage.", error);
      showNotice("Could not save products in this browser. Storage may be full or unavailable; try a smaller image or remove an item.", true);
      return false;
    }

    products = nextProducts;
    clearNotice();
    renderAll();
    return true;
  }

  function renderMetrics() {
    document.querySelector("#metric-products").textContent = String(products.length);
    document.querySelector("#metric-categories").textContent = String(categories.length);
    document.querySelector("#link-count").textContent = String(products.length);
  }

  function renderRecentProducts() {
    const recentProducts = products.slice(-4).reverse();
    document.querySelector("#recent-products").innerHTML =
      recentProducts.length > 0
        ? recentProducts
            .map(
              (product) => `
                <div class="recent-row">
                  <span class="recent-image"><img src="${escapeHTML(product.image)}" alt="" loading="lazy" /></span>
                  <span><strong>${escapeHTML(product.title)}</strong><small>${escapeHTML(product.category)} · ${product.enabled ? "Enabled" : "Disabled"}</small></span>
                  <span class="recent-price">${escapeHTML(formatPrice(product))}</span>
                </div>
              `,
            )
            .join("")
        : `<p class="table-empty">Add your first demo product to get started.</p>`;
  }

  function getFilteredProducts() {
    const query = productSearch.value.trim().toLocaleLowerCase();
    const category = categoryFilter.value;
    const status = statusFilter.value;

    return products.filter((product) => {
      const matchesSearch = [
        product.title,
        product.description,
        product.merchant,
        product.category,
        product.currency,
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query);
      const matchesCategory = category === "All" || product.category === category;
      const matchesStatus =
        status === "All" ||
        (status === "Enabled" && product.enabled) ||
        (status === "Disabled" && !product.enabled);
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }

  function renderProductTable() {
    const filteredProducts = getFilteredProducts();
    tableBody.innerHTML = filteredProducts
      .map(
        (product) => `
          <tr>
            <td>
              <div class="table-product">
                <span class="table-product-image"><img src="${escapeHTML(product.image)}" alt="" loading="lazy" /></span>
                <span><strong>${escapeHTML(product.title)}</strong><small>Demo listing · ${escapeHTML(product.id)}</small></span>
              </div>
            </td>
            <td>${escapeHTML(product.category)}</td>
            <td><span class="type-pill">${product.productType === "digital" ? "Digital" : "Physical"}</span></td>
            <td>${escapeHTML(formatPrice(product))}</td>
            <td>${escapeHTML(product.merchant)}</td>
            <td><span class="status-pill${product.enabled ? "" : " is-disabled"}">${product.enabled ? "Enabled" : "Disabled"}</span></td>
            <td>
              <div class="table-actions">
                <button class="row-action" type="button" data-product-action="edit" data-product-id="${escapeHTML(product.id)}">Edit</button>
                <button class="row-action" type="button" data-product-action="toggle" data-product-id="${escapeHTML(product.id)}">${product.enabled ? "Disable" : "Enable"}</button>
                <button class="row-action is-danger" type="button" data-product-action="delete" data-product-id="${escapeHTML(product.id)}">Delete</button>
              </div>
            </td>
          </tr>
        `,
      )
      .join("");

    tableEmpty.hidden = filteredProducts.length !== 0;
    document.querySelector("#product-count").textContent =
      `${filteredProducts.length} of ${products.length} product${products.length === 1 ? "" : "s"}`;
  }

  function renderAffiliateLinks() {
    affiliateLinkList.innerHTML = products.length
      ? products
          .map(
            (product) => `
              <div class="affiliate-link-row">
                <div class="link-product">
                  <img src="${escapeHTML(product.image)}" alt="" loading="lazy" />
                  <span><strong>${escapeHTML(product.title)}</strong><small>${product.enabled ? "Enabled demo link" : "Disabled product"}</small></span>
                </div>
                <input class="link-url" type="text" value="${escapeHTML(product.affiliateUrl)}" readonly aria-label="Demo affiliate URL for ${escapeHTML(product.title)}" />
                <span class="link-clicks"><strong>${demoClickCounts[product.id] || 0}</strong>illustrative demo clicks</span>
                <button class="copy-button" type="button" data-copy-link="${escapeHTML(product.id)}">Copy URL</button>
              </div>
            `,
          )
          .join("")
      : `<p class="table-empty">Add a product to manage its outbound link.</p>`;
  }

  function renderAll() {
    renderMetrics();
    renderRecentProducts();
    renderProductTable();
    renderAffiliateLinks();
  }

  function showView(viewName) {
    const panel = document.querySelector(`[data-panel="${viewName}"]`);
    if (!panel) {
      return;
    }

    document.querySelectorAll("[data-panel]").forEach((viewPanel) => {
      const isActive = viewPanel === panel;
      viewPanel.hidden = !isActive;
      viewPanel.classList.toggle("is-visible", isActive);
    });
    document.querySelectorAll(".nav-item[data-view]").forEach((button) => {
      const isActive = button.dataset.view === viewName;
      button.classList.toggle("is-active", isActive);
      if (isActive) {
        button.setAttribute("aria-current", "page");
      } else {
        button.removeAttribute("aria-current");
      }
    });
    document.querySelector("#current-view-label").textContent =
      viewName.charAt(0).toUpperCase() + viewName.slice(1);
    closeSidebar();
  }

  function setImagePreview(source, altText) {
    if (!source) {
      imagePreview.removeAttribute("src");
      imagePreview.hidden = true;
      imagePreviewEmpty.hidden = false;
      return;
    }

    imagePreview.src = source;
    imagePreview.alt = altText || "Selected product preview";
    imagePreview.hidden = false;
    imagePreviewEmpty.hidden = true;
  }

  function clearProductFormError() {
    productFormError.hidden = true;
    productFormError.textContent = "";
  }

  function showProductFormError(message) {
    productFormError.textContent = message;
    productFormError.hidden = false;
  }

  function resetProductForm() {
    productForm.reset();
    productForm.elements.id.value = "";
    productForm.elements.enabled.checked = true;
    productForm.elements.productType.value = "physical";
    productForm.elements.currency.value = "NGN";
    productForm.elements.category.value = "Fashion";
    uploadedImageData = "";
    editingProduct = null;
    imageFileInput.value = "";
    setImagePreview("", "");
    clearProductFormError();
  }

  function openProductForm(product) {
    resetProductForm();
    editingProduct = product || null;
    document.querySelector("#product-form-title").textContent = product
      ? "Edit product"
      : "Add a product";
    productForm.querySelector('[type="submit"]').textContent = product
      ? "Save changes"
      : "Save product";

    if (product) {
      productForm.elements.id.value = product.id;
      productForm.elements.title.value = product.title;
      productForm.elements.description.value = product.description;
      productForm.elements.price.value = String(product.price);
      productForm.elements.currency.value = product.currency;
      productForm.elements.category.value = product.category;
      productForm.elements.productType.value = product.productType;
      productForm.elements.merchant.value = product.merchant;
      productForm.elements.destination.value = product.destination;
      productForm.elements.affiliateUrl.value = product.affiliateUrl;
      productForm.elements.enabled.checked = product.enabled;
      if (product.image.startsWith("data:image/")) {
        uploadedImageData = product.image;
      } else {
        productForm.elements.imageUrl.value = product.image;
      }
      setImagePreview(product.image, product.imageAlt);
    }

    productDialog.showModal();
  }

  function prepareImage(file) {
    return new Promise((resolve, reject) => {
      const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
      if (!allowedTypes.includes(file.type)) {
        reject(new Error("Choose a JPEG, PNG, WebP or GIF image."));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        reject(new Error("Image files must be 5 MB or smaller."));
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("The selected file could not be read as an image."));
      };
      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        try {
          const maxDimension = 1200;
          const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext("2d");
          if (!context) {
            throw new Error("Image processing is unavailable in this browser.");
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const imageData = canvas.toDataURL("image/webp", 0.8);
          if (imageData.length > 1_500_000) {
            throw new Error("The optimized image is still too large. Choose a smaller image.");
          }
          resolve(imageData);
        } catch (error) {
          reject(error);
        }
      };
      image.src = objectUrl;
    });
  }

  function createProductId(title) {
    const slug = title
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    return `demo-${slug || "product"}-${Date.now().toString(36)}`;
  }

  function closeSidebar() {
    sidebar.classList.remove("is-open");
    sidebarScrim.classList.remove("is-visible");
    sidebarToggle.setAttribute("aria-expanded", "false");
    sidebarToggle.setAttribute("aria-label", "Open navigation");
  }

  document.querySelectorAll(".nav-item[data-view]").forEach((button) => {
    button.addEventListener("click", () => showView(button.dataset.view));
  });

  document.querySelectorAll("[data-open-product]").forEach((button) => {
    button.addEventListener("click", () => openProductForm(null));
  });

  document.querySelectorAll("[data-navigate]").forEach((button) => {
    button.addEventListener("click", () => showView(button.dataset.navigate));
  });

  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => productDialog.close());
  });

  productDialog.addEventListener("click", (event) => {
    if (event.target === productDialog) {
      productDialog.close();
    }
  });

  productDialog.addEventListener("close", resetProductForm);

  productSearch.addEventListener("input", renderProductTable);
  categoryFilter.addEventListener("change", renderProductTable);
  statusFilter.addEventListener("change", renderProductTable);

  tableBody.addEventListener("click", (event) => {
    const button = event.target.closest("[data-product-action]");
    if (!button) {
      return;
    }

    const product = products.find((item) => item.id === button.dataset.productId);
    if (!product) {
      showNotice("That product is no longer in the catalogue. Refresh the table and try again.", true);
      return;
    }

    if (button.dataset.productAction === "edit") {
      openProductForm(product);
      return;
    }

    if (button.dataset.productAction === "toggle") {
      const nextProducts = products.map((item) =>
        item.id === product.id ? { ...item, enabled: !item.enabled } : item,
      );
      if (persistProducts(nextProducts)) {
        showNotice(`${product.title} is now ${product.enabled ? "disabled" : "enabled"} in the demo storefront.`);
      }
      return;
    }

    if (button.dataset.productAction === "delete") {
      const confirmed = window.confirm(
        `Delete "${product.title}" from this browser's demo catalogue? This cannot be undone.`,
      );
      if (!confirmed) {
        return;
      }

      if (persistProducts(products.filter((item) => item.id !== product.id))) {
        showNotice(`${product.title} was removed from the local demo catalogue.`);
      }
    }
  });

  imageFileInput.addEventListener("change", async () => {
    const file = imageFileInput.files && imageFileInput.files[0];
    if (!file) {
      return;
    }
    clearProductFormError();
    try {
      uploadedImageData = await prepareImage(file);
      productForm.elements.imageUrl.value = "";
      setImagePreview(uploadedImageData, file.name);
    } catch (error) {
      uploadedImageData = "";
      showProductFormError(error.message);
    }
  });

  productForm.elements.imageUrl.addEventListener("input", () => {
    if (productForm.elements.imageUrl.value.trim()) {
      uploadedImageData = "";
      setImagePreview(productForm.elements.imageUrl.value.trim(), "Product image preview");
    }
  });

  productForm.addEventListener("submit", (event) => {
    event.preventDefault();
    clearProductFormError();

    const formData = new FormData(productForm);
    const title = String(formData.get("title")).trim();
    const imageUrl = String(formData.get("imageUrl")).trim();
    const image = uploadedImageData || imageUrl || (editingProduct && editingProduct.image);
    if (!image) {
      showProductFormError("Add a product image URL or upload an image.");
      return;
    }
    if (!image.startsWith("data:image/")) {
      try {
        if (new URL(image).protocol !== "https:") {
          showProductFormError("Product image URLs must use HTTPS.");
          return;
        }
      } catch {
        showProductFormError("Enter a valid HTTPS product image URL or upload an image.");
        return;
      }
    }

    const product = {
      id: editingProduct ? editingProduct.id : createProductId(title),
      title,
      category: String(formData.get("category")),
      description: String(formData.get("description")).trim(),
      price: Number(formData.get("price")),
      currency: String(formData.get("currency")),
      merchant: String(formData.get("merchant")).trim(),
      destination: String(formData.get("destination")).trim(),
      image,
      imageAlt:
        uploadedImageData && imageFileInput.files[0]
          ? imageFileInput.files[0].name
          : editingProduct && editingProduct.image === image
            ? editingProduct.imageAlt
            : title,
      details: editingProduct ? editingProduct.details : ["Demonstration listing"],
      affiliateUrl: String(formData.get("affiliateUrl")).trim(),
      productType: String(formData.get("productType")),
      enabled: formData.get("enabled") === "on",
      isDemo: true,
    };

    if (!isValidProduct(product)) {
      showProductFormError("Check all product fields. The affiliate URL must be a valid HTTPS address.");
      return;
    }

    const nextProducts = editingProduct
      ? products.map((item) => (item.id === editingProduct.id ? product : item))
      : [...products, product];
    const successMessage = editingProduct
      ? `${product.title} was updated in this browser's demo catalogue.`
      : `${product.title} was added to this browser's demo catalogue.`;

    if (persistProducts(nextProducts)) {
      productDialog.close();
      showNotice(successMessage);
    }
  });

  affiliateLinkList.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy-link]");
    if (!button) {
      return;
    }

    const product = products.find((item) => item.id === button.dataset.copyLink);
    if (!product) {
      showNotice("That demo link could not be found.", true);
      return;
    }

    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      showNotice("Clipboard access is unavailable here. Select the URL field and copy it manually.", true);
      const input = button.closest(".affiliate-link-row").querySelector(".link-url");
      input.focus();
      input.select();
      return;
    }

    try {
      await navigator.clipboard.writeText(product.affiliateUrl);
      showNotice("Demo URL copied. It is not a live affiliate link.");
    } catch (error) {
      console.error("Could not copy the demo affiliate URL.", error);
      showNotice("Could not access the clipboard. Select the URL field and copy it manually.", true);
      const input = button.closest(".affiliate-link-row").querySelector(".link-url");
      input.focus();
      input.select();
    }
  });

  settingsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(settingsForm);
    const nextSettings = {
      brandName: String(formData.get("brandName")).trim(),
      tagline: String(formData.get("tagline")).trim(),
      supportEmail: String(formData.get("supportEmail")).trim(),
      partnerEmail: String(formData.get("partnerEmail")).trim(),
    };

    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
      settings = nextSettings;
      showNotice("Branding and contact details were saved in this browser only.");
    } catch (error) {
      console.error("Could not save ShopNest settings to localStorage.", error);
      showNotice("Could not save settings in this browser. Storage may be full or unavailable.", true);
    }
  });

  function applySettings() {
    settingsForm.elements.brandName.value = settings.brandName;
    settingsForm.elements.tagline.value = settings.tagline;
    settingsForm.elements.supportEmail.value = settings.supportEmail;
    settingsForm.elements.partnerEmail.value = settings.partnerEmail;
  }

  document.querySelector("#reset-demo").addEventListener("click", () => {
    if (!window.confirm("Reset local demo products and settings to their original examples?")) {
      return;
    }

    try {
      localStorage.removeItem(PRODUCT_STORAGE_KEY);
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
      products = window.ShopNestProducts.map(normalizeProduct);
      settings = { ...defaultSettings };
      applySettings();
      renderAll();
      showNotice("Demo products and settings have been reset in this browser.");
    } catch (error) {
      console.error("Could not reset ShopNest demo data.", error);
      showNotice("Could not reset local demo data. Check browser storage permissions and try again.", true);
    }
  });

  sidebarToggle.addEventListener("click", () => {
    const isOpen = !sidebar.classList.contains("is-open");
    sidebar.classList.toggle("is-open", isOpen);
    sidebarScrim.classList.toggle("is-visible", isOpen);
    sidebarToggle.setAttribute("aria-expanded", String(isOpen));
    sidebarToggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  });
  sidebarScrim.addEventListener("click", closeSidebar);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSidebar();
    }
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 700) {
      closeSidebar();
    }
  });

  applySettings();
  renderAll();
})();
