"use client";
import React, { useState, useEffect, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import { FiEdit2, FiTrash2, FiRotateCcw } from "react-icons/fi";
import styles from "../ProductList/Inventory.module.css";
import quickStyles from "../ProductList/InventoryQuick.module.css";
import { API_BASE_URL } from "@/config/api";
import CustomDropdown from "@/components/Shared/CustomDropdown";

const STOCK_STATUS_OPTIONS = [
  { value: "All", label: "All Statuses" },
  { value: "inStock", label: "In Stock" },
  { value: "outOfStock", label: "Out of Stock" },
  { value: "qtyZero", label: "Qty = 0" },
  { value: "qtyPositive", label: "Qty > 0" },
];

const SORT_OPTIONS = [
  { value: "date-newest", label: "Date: Newest First" },
  { value: "date-oldest", label: "Date: Oldest First" },
  { value: "name-asc", label: "Name: A to Z" },
  { value: "name-desc", label: "Name: Z to A" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "qty-asc", label: "Quantity: Low to High" },
  { value: "qty-desc", label: "Quantity: High to Low" },
];

const PAGE_SIZE_OPTIONS = [
  { value: 5, label: "5" },
  { value: 10, label: "10" },
  { value: 20, label: "20" },
  { value: 50, label: "50" },
];

const ROW_STATUS_OPTIONS = [
  { value: "public", label: "Public" },
  { value: "draft", label: "Draft" },
];

export default function Inventory() {
  const [products, setProducts] = useState([]);
  const [deletedProducts, setDeletedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("active"); // "active", "quick", or "deleted"
  const [editId, setEditId] = useState(null);

  // QUICK STOCK & BULK SELECTION STATES (STAGED UNTIL END SAVE)
  const [pendingChanges, setPendingChanges] = useState({});
  const [savingBatch, setSavingBatch] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkQtyInput, setBulkQtyInput] = useState("0");
  const [statusBanner, setStatusBanner] = useState(null);
  const [tooltip, setTooltip] = useState({
    visible: false,
    text: "",
    x: 0,
    y: 0,
    placeBelow: false,
  });
  const [imagePreview, setImagePreview] = useState({
    visible: false,
    src: "",
    name: "",
    productDims: "",
    naturalW: 0,
    naturalH: 0,
    x: 0,
    y: 0,
  });

  // SEARCH, FILTER, SORT STATES
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [stockStatus, setStockStatus] = useState("All");
  const [sortBy, setSortBy] = useState("date-newest");

  // PAGINATION STATES
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // PREVIEW MODAL STATE
  const [previewProduct, setPreviewProduct] = useState(null);

  // POPUP CONFIRMATION STATES
  const [deletePopup, setDeletePopup] = useState({
    open: false,
    productId: null,
    productName: "",
  });

  const [permanentDeletePopup, setPermanentDeletePopup] = useState({
    open: false,
    productId: null,
    productName: "",
  });

  const [restorePopup, setRestorePopup] = useState({
    open: false,
    productId: null,
    productName: "",
  });

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price: "",
    quantity: "",
    weight: "",
    mainImage: "",
    subImages: [],
    categories: "",
    dimension: {
      length: "",
      width: "",
    },
    inStock: true,
    status: "public",
  });

  // FETCH PRODUCTS
  const fetchProducts = async () => {
    const res = await fetch(`${API_BASE_URL}/api/products/list?all=true`);
    const data = await res.json();
    setProducts(data.products || []);
  };

  // FETCH DELETED PRODUCTS
  const fetchDeletedProducts = async () => {
    const res = await fetch(`${API_BASE_URL}/api/products/deleted`);
    const data = await res.json();
    setDeletedProducts(data.products || []);
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchProducts(), fetchDeletedProducts()]).finally(() =>
      setLoading(false)
    );
  }, []);

  // EDIT (OPENS MODAL POPULATED WITH RECORD DATA)
  const handleEdit = (p) => {
    setEditId(p._id);
    const d = p.dimension || p.dimensions || {};
    setFormData({
      name: p.name ?? "",
      description: p.description ?? "",
      price: p.price ?? "",
      quantity: p.quantity ?? 0,
      weight: p.weight ?? "",
      mainImage: p.mainImage ?? "",
      subImages: Array.isArray(p.subImages) ? [...p.subImages] : [],
      categories: (p.categories || []).join(", "),
      dimension: {
        length: d.length ?? "",
        width: d.width ?? "",
      },
      inStock: p.inStock ?? true,
      status: p.status || "public",
    });
  };

  const handleCloseEditModal = () => {
    if (editSaving) return;
    setEditId(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleDimensionChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      dimension: { ...prev.dimension, [name]: value },
    }));
  };

  // SUB IMAGES
  const addSubImage = () => {
    setFormData((p) => ({ ...p, subImages: [...p.subImages, ""] }));
  };

  const toggleInStock = () => {
    setFormData((prev) => ({
      ...prev,
      inStock: !prev.inStock,
    }));
  };

  const updateSubImage = (i, v) => {
    const updated = [...formData.subImages];
    updated[i] = v;
    setFormData((p) => ({ ...p, subImages: updated }));
  };

  const removeSubImage = (i) => {
    setFormData((p) => ({
      ...p,
      subImages: p.subImages.filter((_, idx) => idx !== i),
    }));
  };

  // SAVE EDIT MODAL
  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (!editId) return;

    setEditSaving(true);
    try {
      const parsedPrice = Number(formData.price);
      const parsedQty = Number(formData.quantity);

      const payload = {
        ...formData,
        price: Number.isFinite(parsedPrice) ? parsedPrice : formData.price,
        quantity: Number.isFinite(parsedQty) ? Math.max(0, Math.floor(parsedQty)) : 0,
        categories: formData.categories
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
        subImages: formData.subImages.map((s) => s.trim()).filter(Boolean),
      };

      const res = await fetch(`${API_BASE_URL}/api/products/update/${editId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok && data.success && data.product) {
        setProducts((prev) =>
          prev.map((item) => (item._id === editId ? data.product : item))
        );
        setPendingChanges((prev) => {
          if (!prev[editId]) return prev;
          const next = { ...prev };
          delete next[editId];
          return next;
        });
        setEditId(null);
        showBanner("success", `Updated "${data.product.name}" successfully`);
      } else {
        showBanner("error", data.message || "Failed to update product");
      }
    } catch (err) {
      showBanner("error", `Network error: ${err.message}`);
    } finally {
      setEditSaving(false);
    }
  };

  const showBanner = (type, message) => {
    setStatusBanner({ type, message });
    setTimeout(() => {
      setStatusBanner((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // HELPER: COMPUTE EFFECTIVE STAGED VALUES FOR A PRODUCT
  const getEffectiveProduct = (p) => {
    const draft = pendingChanges[p._id];
    const origQtyStr = String(p.quantity ?? 0);
    const qtyDisplay = draft?.quantity !== undefined ? draft.quantity : origQtyStr;
    const isQtyDirty = draft?.quantity !== undefined && qtyDisplay !== origQtyStr;

    const origInStock = Boolean(p.inStock ?? true);
    const inStockValue = draft?.inStock !== undefined ? draft.inStock : origInStock;
    const isInStockDirty =
      draft?.inStock !== undefined && inStockValue !== origInStock;

    const parsedQty = Number(qtyDisplay);
    const isQtyZero =
      qtyDisplay !== "" && Number.isFinite(parsedQty) && parsedQty === 0;

    return {
      qtyDisplay,
      isQtyDirty,
      inStockValue,
      isInStockDirty,
      isDirty: isQtyDirty || isInStockDirty,
      isQtyZero,
    };
  };

  // STAGE LOCAL CHANGES (SAVED IN ONE BATCH AT THE END)
  const stageQtyChange = (p, rawValue) => {
    const origQtyStr = String(p.quantity ?? 0);
    setPendingChanges((prev) => {
      const next = { ...prev };
      const existing = { ...(next[p._id] || {}) };
      if (rawValue === origQtyStr) {
        delete existing.quantity;
      } else {
        existing.quantity = rawValue;
      }
      if (Object.keys(existing).length === 0) {
        delete next[p._id];
      } else {
        next[p._id] = existing;
      }
      return next;
    });
  };

  const stageSetZero = (p) => {
    stageQtyChange(p, "0");
  };

  const stageToggleInStock = (p) => {
    const origInStock = Boolean(p.inStock ?? true);
    setPendingChanges((prev) => {
      const next = { ...prev };
      const existing = { ...(next[p._id] || {}) };
      const currentEffective =
        existing.inStock !== undefined ? existing.inStock : origInStock;
      const toggled = !currentEffective;

      if (toggled === origInStock) {
        delete existing.inStock;
      } else {
        existing.inStock = toggled;
      }

      if (Object.keys(existing).length === 0) {
        delete next[p._id];
      } else {
        next[p._id] = existing;
      }
      return next;
    });
  };

  const dirtySummary = useMemo(() => {
    const updates = [];
    const invalidIds = [];

    for (const p of products) {
      const draft = pendingChanges[p._id];
      if (!draft) continue;

      const updateItem = { id: p._id };
      let hasChange = false;

      if (draft.quantity !== undefined) {
        const origQty = Number(p.quantity ?? 0);
        const parsed = Number(draft.quantity);
        if (draft.quantity === "" || !Number.isFinite(parsed) || parsed < 0) {
          invalidIds.push(p._id);
          continue;
        }
        const cleanQty = Math.floor(parsed);
        if (cleanQty !== origQty) {
          updateItem.quantity = cleanQty;
          hasChange = true;
        }
      }

      if (draft.inStock !== undefined) {
        const origInStock = Boolean(p.inStock ?? true);
        if (draft.inStock !== origInStock) {
          updateItem.inStock = draft.inStock;
          hasChange = true;
        }
      }

      if (hasChange) {
        updates.push(updateItem);
      }
    }

    return {
      updates,
      invalidIds,
      totalDirty: updates.length + invalidIds.length,
    };
  }, [products, pendingChanges]);

  const handleSaveAllPending = async () => {
    if (dirtySummary.invalidIds.length > 0) {
      showBanner(
        "error",
        "Please enter a valid non-negative quantity for all modified products."
      );
      return;
    }
    if (dirtySummary.updates.length === 0) return;

    setSavingBatch(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/products/bulk-stock`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates: dirtySummary.updates }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        const updateMap = new Map(
          dirtySummary.updates.map((u) => [u.id, u])
        );
        setProducts((prev) =>
          prev.map((item) => {
            const u = updateMap.get(item._id);
            if (!u) return item;
            return {
              ...item,
              ...(u.quantity !== undefined ? { quantity: u.quantity } : {}),
              ...(u.inStock !== undefined ? { inStock: u.inStock } : {}),
            };
          })
        );
        setPendingChanges({});
        setSelectedIds(new Set());
        showBanner(
          "success",
          `Saved updates for ${dirtySummary.updates.length} product${
            dirtySummary.updates.length === 1 ? "" : "s"
          }`
        );
      } else {
        showBanner("error", data.message || "Failed to save stock changes");
      }
    } catch (err) {
      showBanner("error", `Network error: ${err.message}`);
    } finally {
      setSavingBatch(false);
    }
  };

  const handleDiscardAllPending = () => {
    setPendingChanges({});
    showBanner("success", "Discarded unsaved stock changes");
  };

  // BULK SELECTION & BULK STAGING
  const toggleSelectId = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const stageBulkQty = (ids, targetQty, label) => {
    const parsed = Number(targetQty);
    if (targetQty === "" || !Number.isFinite(parsed) || parsed < 0) {
      showBanner("error", "Quantity must be 0 or greater");
      return;
    }
    if (!ids || ids.length === 0) {
      showBanner("error", "Select at least one product first");
      return;
    }

    const cleanQtyStr = String(Math.floor(parsed));
    const productMap = new Map(products.map((p) => [p._id, p]));

    setPendingChanges((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        const p = productMap.get(id);
        if (!p) return;
        const origQtyStr = String(p.quantity ?? 0);
        const existing = { ...(next[id] || {}) };
        if (cleanQtyStr === origQtyStr) {
          delete existing.quantity;
        } else {
          existing.quantity = cleanQtyStr;
        }
        if (Object.keys(existing).length === 0) {
          delete next[id];
        } else {
          next[id] = existing;
        }
      });
      return next;
    });

    setSelectedIds(new Set());
    showBanner(
      "success",
      `Staged Qty = ${cleanQtyStr} for ${label}. Click "Save Changes" at the bottom to apply.`
    );
  };

  // SOFT DELETE
  const triggerDelete = (id, name) => {
    setDeletePopup({ open: true, productId: id, productName: name });
  };

  const confirmDelete = async () => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/products/${deletePopup.productId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        fetchProducts();
        fetchDeletedProducts();
      } else {
        alert(`Failed to move to trash: ${data.message || res.statusText}`);
      }
    } catch (err) {
      alert(`Network error: ${err.message}`);
    } finally {
      setDeletePopup({ open: false, productId: null, productName: "" });
    }
  };

  // RESTORE
  const triggerRestore = (id, name) => {
    setRestorePopup({ open: true, productId: id, productName: name });
  };

  const confirmRestore = async () => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/products/restore/${restorePopup.productId}`,
        { method: "PUT" }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        fetchProducts();
        fetchDeletedProducts();
      } else {
        alert(`Failed to restore product: ${data.message || res.statusText}`);
      }
    } catch (err) {
      alert(`Network error: ${err.message}`);
    } finally {
      setRestorePopup({ open: false, productId: null, productName: "" });
    }
  };

  // PERMANENT DELETE
  const triggerPermanentDelete = (id, name) => {
    setPermanentDeletePopup({ open: true, productId: id, productName: name });
  };

  const confirmPermanentDelete = async () => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/products/permanent/${permanentDeletePopup.productId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (res.ok && data.success) {
        fetchDeletedProducts();
      } else {
        alert(`Failed to permanently delete product: ${data.message || res.statusText}`);
      }
    } catch (err) {
      alert(`Network error: ${err.message}`);
    } finally {
      setPermanentDeletePopup({
        open: false,
        productId: null,
        productName: "",
      });
    }
  };

  // EXTRACT ALL UNIQUE CATEGORIES
  const allCategories = useMemo(() => {
    const cats = new Set();
    products.forEach((p) => {
      if (p.categories && Array.isArray(p.categories)) {
        p.categories.forEach((c) => {
          if (c && c.trim()) {
            cats.add(c.trim());
          }
        });
      }
    });
    return Array.from(cats).sort();
  }, [products]);

  const cleanMarkdown = (desc) => {
    if (!desc) return "";
    return desc
      .replace(/^```markdown\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  };

  // STRIP MARKDOWN FOR PLAIN TEXT & TOOLTIP
  const stripMarkdownPlain = (md) => {
    if (!md) return "";
    const clean = cleanMarkdown(md);
    return clean
      .replace(/[#*`_~-]/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  };

  const showTooltip = (e, fullText) => {
    if (!fullText) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const viewportW = typeof window !== "undefined" ? window.innerWidth : 1200;
    const clampedX = Math.min(Math.max(rect.left + rect.width / 2, 180), viewportW - 180);
    const placeBelow = rect.top < 110;
    setTooltip({
      visible: true,
      text: fullText,
      x: clampedX,
      y: placeBelow ? rect.bottom + 8 : rect.top - 8,
      placeBelow,
    });
  };

  const hideTooltip = () => {
    setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  };

  const showImagePreview = (e, p) => {
    if (!p?.mainImage) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const viewportW = typeof window !== "undefined" ? window.innerWidth : 1200;
    const viewportH = typeof window !== "undefined" ? window.innerHeight : 800;
    const cardW = 264;
    const cardH = 290;

    const placeRight = rect.right + 12 + cardW <= viewportW - 12;
    const x = placeRight
      ? rect.right + 12
      : Math.max(12, rect.left - cardW - 12);
    const y = Math.min(Math.max(rect.top - 24, 12), Math.max(12, viewportH - cardH - 12));

    const d = p.dimension || p.dimensions || {};
    const productDims =
      d.length || d.width ? `${d.length || "?"}×${d.width || "?"} cm` : "";

    setImagePreview({
      visible: true,
      src: p.mainImage,
      name: p.name || "",
      productDims,
      naturalW: 0,
      naturalH: 0,
      x,
      y,
    });
  };

  const hideImagePreview = () => {
    setImagePreview((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  };

  const renderTruncatedText = (rawText, maxLen, className = "") => {
    const text = rawText === null || rawText === undefined ? "" : String(rawText);
    if (!text) return <span className={className}>—</span>;
    const isExceeded = text.length > maxLen;
    const display = isExceeded ? `${text.slice(0, maxLen).trimEnd()}...` : text;

    return (
      <span
        className={`${quickStyles.cellTextSingle} ${className} ${
          isExceeded ? quickStyles.truncatedTrigger : ""
        }`}
        onMouseEnter={isExceeded ? (e) => showTooltip(e, text) : undefined}
        onMouseLeave={isExceeded ? hideTooltip : undefined}
      >
        {display}
      </span>
    );
  };

  const renderCategoriesCell = (categories = []) => {
    const cleanCats = categories.filter((c) => c && c.trim());
    if (cleanCats.length === 0) return <span className={quickStyles.cellTextSingle}>—</span>;

    const fullCatsText = cleanCats.join(", ");
    const visibleCats = cleanCats.slice(0, 2);
    const hasHidden = cleanCats.length > 2;
    const hasLongTag = visibleCats.some((c) => c.length > 10);
    const isExceeded = hasHidden || hasLongTag || fullCatsText.length > 18;

    return (
      <div
        className={`${quickStyles.compactCategoriesWrap} ${
          isExceeded ? quickStyles.truncatedTrigger : ""
        }`}
        onMouseEnter={isExceeded ? (e) => showTooltip(e, fullCatsText) : undefined}
        onMouseLeave={isExceeded ? hideTooltip : undefined}
      >
        {visibleCats.map((cat, idx) => (
          <span key={`${cat}-${idx}`} className={styles.categoryTag}>
            {cat.length > 10 ? `${cat.slice(0, 10).trimEnd()}...` : cat}
          </span>
        ))}
        {hasHidden && (
          <span className={quickStyles.compactCategoryMore}>
            +{cleanCats.length - 2}
          </span>
        )}
      </div>
    );
  };

  // CLIENT-SIDE FILTERING & SORTING
  const filteredProducts = useMemo(() => {
    let result = viewMode === "deleted" ? [...deletedProducts] : [...products];

    // Search Query (Name / Description / Categories)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (p) =>
          (p.name && p.name.toLowerCase().includes(q)) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          (p.categories && p.categories.some((c) => c.toLowerCase().includes(q)))
      );
    }

    // Category Filter
    if (selectedCategory !== "All") {
      result = result.filter(
        (p) =>
          p.categories &&
          p.categories.some((c) => c.trim() === selectedCategory)
      );
    }

    // Stock Status Filter
    if (stockStatus !== "All") {
      if (stockStatus === "qtyZero") {
        result = result.filter((p) => Number(p.quantity || 0) === 0);
      } else if (stockStatus === "qtyPositive") {
        result = result.filter((p) => Number(p.quantity || 0) > 0);
      } else {
        const isInstock = stockStatus === "inStock";
        result = result.filter((p) => (p.inStock ?? true) === isInstock);
      }
    }

    // Sort Logic
    result.sort((a, b) => {
      switch (sortBy) {
        case "name-asc":
          return (a.name || "").localeCompare(b.name || "");
        case "name-desc":
          return (b.name || "").localeCompare(a.name || "");
        case "price-asc":
          return Number(a.price || 0) - Number(b.price || 0);
        case "price-desc":
          return Number(b.price || 0) - Number(a.price || 0);
        case "qty-asc":
          return Number(a.quantity || 0) - Number(b.quantity || 0);
        case "qty-desc":
          return Number(b.quantity || 0) - Number(a.quantity || 0);
        case "date-newest":
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        case "date-oldest":
          return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
        default:
          return 0;
      }
    });

    return result;
  }, [products, deletedProducts, viewMode, searchQuery, selectedCategory, stockStatus, sortBy]);

  // PAGINATION CALCULATIONS
  const totalItems = filteredProducts.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;

  // Reset page when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, stockStatus, itemsPerPage, viewMode]);

  const handleSwitchViewMode = (mode) => {
    setViewMode(mode);
    setEditId(null);
    setSelectedIds(new Set());
  };

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredProducts.slice(start, start + itemsPerPage);
  }, [filteredProducts, currentPage, itemsPerPage]);

  const pageIds = useMemo(() => paginatedProducts.map((p) => p._id), [paginatedProducts]);
  const filteredIds = useMemo(() => filteredProducts.map((p) => p._id), [filteredProducts]);
  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const allFilteredSelected =
    filteredIds.length > 0 && filteredIds.every((id) => selectedIds.has(id));

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredIds));
  };

  const renderQuickQtyCell = (p, showSetZeroInline = true) => {
    const { qtyDisplay, isQtyDirty, isQtyZero } = getEffectiveProduct(p);

    return (
      <div className={styles.quickQtyWrapper}>
        <input
          type="number"
          min="0"
          step="1"
          value={qtyDisplay}
          disabled={savingBatch}
          aria-label={`Quantity for ${p.name}`}
          onChange={(e) => stageQtyChange(p, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && isQtyDirty) {
              stageQtyChange(p, String(p.quantity ?? 0));
            }
          }}
          className={`${styles.quickQtyInput} ${
            isQtyDirty ? quickStyles.quickQtyInputDirty : ""
          }`}
        />
        {showSetZeroInline && (
          <button
            type="button"
            disabled={savingBatch || isQtyZero}
            onClick={() => stageSetZero(p)}
            className={`${styles.setZeroBtn} ${isQtyZero ? styles.setZeroBtnDone : ""}`}
            title={isQtyZero ? "Quantity is 0" : "Set quantity to 0"}
          >
            {isQtyZero ? "0" : "Set 0"}
          </button>
        )}
      </div>
    );
  };

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage((prev) => prev - 1);
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage((prev) => prev + 1);
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "80px 20px",
          gap: "20px",
        }}>
          <div style={{
            width: "48px",
            height: "48px",
            border: "3px solid rgba(16,185,129,0.2)",
            borderTop: "3px solid #10b981",
            borderRadius: "50%",
            animation: "inv-spin 0.8s linear infinite",
          }} />
          <p style={{ color: "#6b7280", fontSize: "0.95rem", margin: 0 }}>Loading inventory...</p>
          <style>{`@keyframes inv-spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      {/* 📑 TABS: ACTIVE vs QUICK STOCK vs TRASH */}
      <div className={styles.tabsHeader}>
        <button
          className={`${styles.tabBtn} ${viewMode === "active" ? styles.activeTab : ""}`}
          onClick={() => handleSwitchViewMode("active")}
        >
          Active Products ({products.length})
        </button>
        <button
          className={`${styles.tabBtn} ${viewMode === "quick" ? styles.activeTab : ""}`}
          onClick={() => handleSwitchViewMode("quick")}
        >
          Quick Stock ({products.length})
        </button>
        <button
          className={`${styles.tabBtn} ${viewMode === "deleted" ? styles.activeTab : ""}`}
          onClick={() => handleSwitchViewMode("deleted")}
        >
          Trash ({deletedProducts.length})
        </button>
      </div>

      {/* ✅ STATUS FEEDBACK BANNER */}
      {statusBanner && (
        <div
          className={`${styles.statusBanner} ${
            statusBanner.type === "error"
              ? styles.statusBannerError
              : styles.statusBannerSuccess
          }`}
        >
          <span>{statusBanner.message}</span>
          <button
            type="button"
            className={styles.statusBannerClose}
            onClick={() => setStatusBanner(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* 🛠️ PREMIUM CONTROLS & FILTERING DASHBOARD */}
      <div className={`${styles.controlsBar} ${quickStyles.controlsBarTop}`}>
        <div className={styles.searchWrapper}>
          <svg
            className={styles.searchIcon}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            type="text"
            placeholder="Search products by name, description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={styles.searchInput}
          />
          {searchQuery && (
            <button
              className={styles.clearSearchBtn}
              onClick={() => setSearchQuery("")}
            >
              ✕
            </button>
          )}
        </div>

        <div className={styles.filtersGroup}>
          <div className={styles.filterControl}>
            <label>Category</label>
            <CustomDropdown
              value={selectedCategory}
              options={[
                { value: "All", label: "All Categories" },
                ...allCategories.map((cat) => ({ value: cat, label: cat })),
              ]}
              onChange={(e) => setSelectedCategory(e?.target ? e.target.value : e)}
            />
          </div>

          <div className={styles.filterControl}>
            <label>Stock Status</label>
            <CustomDropdown
              value={stockStatus}
              options={STOCK_STATUS_OPTIONS}
              onChange={(e) => setStockStatus(e?.target ? e.target.value : e)}
            />
          </div>

          <div className={styles.filterControl}>
            <label>Sort By</label>
            <CustomDropdown
              value={sortBy}
              options={SORT_OPTIONS}
              onChange={(e) => setSortBy(e?.target ? e.target.value : e)}
            />
          </div>
        </div>
      </div>

      {/* 📊 RESULTS METRICS */}
      <div className={`${styles.metricsBar} ${quickStyles.metricsBarTop}`}>
        <div className={styles.metricsText}>
          Showing <strong>{totalItems > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0}</strong> -{" "}
          <strong>{Math.min(currentPage * itemsPerPage, totalItems)}</strong> of{" "}
          <strong>{totalItems}</strong> products found
          {selectedCategory !== "All" && (
            <span className={styles.activeFilterBadge}>
              Category: {selectedCategory}
            </span>
          )}
          {stockStatus !== "All" && (
            <span className={styles.activeFilterBadge}>
              Stock:{" "}
              {STOCK_STATUS_OPTIONS.find((o) => o.value === stockStatus)?.label ||
                stockStatus}
            </span>
          )}
        </div>

        <div className={styles.pageSizeSelector}>
          <label>Show</label>
          <CustomDropdown
            value={itemsPerPage}
            options={PAGE_SIZE_OPTIONS}
            onChange={(e) => setItemsPerPage(Number(e?.target ? e.target.value : e))}
            size="sm"
            align="right"
            showIcon={false}
          />
          <span>per page</span>
        </div>
      </div>

      {/* ⚡ BULK STOCK ACTION BAR */}
      {viewMode !== "deleted" && totalItems > 0 && (
        <div className={styles.bulkBar}>
          <div className={styles.bulkBarLeft}>
            <span className={styles.bulkCount}>
              {selectedIds.size > 0
                ? `${selectedIds.size} selected`
                : "Select rows or update all filtered"}
            </span>
            {allPageSelected && !allFilteredSelected && totalItems > pageIds.length && (
              <button
                type="button"
                className={styles.bulkLinkBtn}
                onClick={selectAllFiltered}
              >
                Select all {totalItems} filtered
              </button>
            )}
            {selectedIds.size > 0 && (
              <button
                type="button"
                className={styles.bulkLinkBtn}
                onClick={() => setSelectedIds(new Set())}
              >
                Clear
              </button>
            )}
          </div>

          <div className={styles.bulkBarActions}>
            {selectedIds.size > 0 ? (
              <>
                <button
                  type="button"
                  disabled={savingBatch}
                  className={styles.bulkZeroBtn}
                  onClick={() =>
                    stageBulkQty(
                      Array.from(selectedIds),
                      0,
                      `${selectedIds.size} selected product${selectedIds.size === 1 ? "" : "s"}`
                    )
                  }
                >
                  Set Selected Qty to 0
                </button>
                <div className={styles.bulkCustomGroup}>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={bulkQtyInput}
                    onChange={(e) => setBulkQtyInput(e.target.value)}
                    className={styles.bulkQtyInput}
                    aria-label="Bulk quantity value"
                  />
                  <button
                    type="button"
                    disabled={savingBatch}
                    className={styles.bulkApplyBtn}
                    onClick={() =>
                      stageBulkQty(
                        Array.from(selectedIds),
                        bulkQtyInput,
                        `${selectedIds.size} selected product${selectedIds.size === 1 ? "" : "s"}`
                      )
                    }
                  >
                    Apply Qty
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                disabled={savingBatch}
                className={styles.bulkZeroBtn}
                onClick={() =>
                  stageBulkQty(
                    filteredIds,
                    0,
                    `all ${filteredIds.length} filtered product${filteredIds.length === 1 ? "" : "s"}`
                  )
                }
              >
                Set All Filtered ({filteredIds.length}) to 0
              </button>
            )}
          </div>
        </div>
      )}

      {/* 📦 DATA TABLE */}
      <div className={styles.tableContainer}>
        {viewMode === "quick" ? (
          <table className={`${styles.table} ${styles.quickTable} ${quickStyles.fixedQuickTable}`}>
            <thead>
              <tr>
                <th className={`${styles.checkboxCol} ${quickStyles.colCheckbox}`}>
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectPage}
                    className={styles.rowCheckbox}
                    aria-label="Select all products on page"
                  />
                </th>
                <th className={quickStyles.colQuickProduct}>Product</th>
                <th className={quickStyles.colQuickQty}>Qty</th>
                <th className={quickStyles.colInStock}>In Stock</th>
                <th className={`${quickStyles.colQuickAction} ${quickStyles.stickyRightCol}`}>Quick Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedProducts.length > 0 ? (
                paginatedProducts.map((p) => {
                  const { inStockValue, isDirty, isQtyZero } = getEffectiveProduct(p);
                  return (
                    <tr
                      key={p._id}
                      className={`${selectedIds.has(p._id) ? `${styles.selectedRow} ${quickStyles.selectedRowCol}` : ""} ${
                        isDirty ? quickStyles.dirtyRow : ""
                      }`}
                    >
                      <td data-label="Select" className={`${styles.checkboxCol} ${quickStyles.colCheckbox}`}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(p._id)}
                          onChange={() => toggleSelectId(p._id)}
                          className={styles.rowCheckbox}
                          aria-label={`Select ${p.name}`}
                        />
                      </td>
                      <td data-label="Product" className={quickStyles.colQuickProduct}>
                        <div className={styles.quickProductCell}>
                          <img
                            src={p.mainImage}
                            className={`${styles.quickImage} ${quickStyles.hoverableImage}`}
                            alt={p.name}
                            onMouseEnter={(e) => showImagePreview(e, p)}
                            onMouseLeave={hideImagePreview}
                          />
                          <div className={styles.quickProductMeta}>
                            {renderTruncatedText(p.name, 34, styles.productName)}
                            <div className={styles.quickSubMeta}>
                              {renderTruncatedText(`₹${p.price}`, 10, styles.productPrice)}
                              <span
                                className={
                                  p.status === "draft"
                                    ? styles.badgeDraft
                                    : styles.badgePublished
                                }
                              >
                                {p.status === "draft" ? "Draft" : "Public"}
                              </span>
                              {isDirty && (
                                <span className={quickStyles.unsavedBadge}>Unsaved</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Qty" className={quickStyles.colQuickQty}>
                        {renderQuickQtyCell(p, false)}
                      </td>
                      <td data-label="In Stock" className={quickStyles.colInStock}>
                        <button
                          type="button"
                          disabled={savingBatch}
                          onClick={() => stageToggleInStock(p)}
                          className={`${styles.stockToggleBtn} ${
                            inStockValue ? styles.inStockBadge : styles.outOfStockBadge
                          }`}
                          title="Click to toggle In Stock status"
                        >
                          {inStockValue ? "In Stock" : "Out of Stock"}
                        </button>
                      </td>
                      <td data-label="Quick Action" className={`${quickStyles.colQuickAction} ${quickStyles.stickyRightCol}`}>
                        <button
                          type="button"
                          disabled={savingBatch || isQtyZero}
                          onClick={() => stageSetZero(p)}
                          className={`${styles.setZeroLgBtn} ${
                            isQtyZero ? styles.setZeroBtnDone : ""
                          }`}
                        >
                          {isQtyZero ? "Qty is 0" : "Set Qty = 0"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="5" className={styles.noResultsCell}>
                    <div className={styles.noResults}>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="8" y1="12" x2="16" y2="12"></line>
                      </svg>
                      <p>No products match your filters</p>
                      <button
                        className={styles.resetFiltersBtn}
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedCategory("All");
                          setStockStatus("All");
                        }}
                      >
                        Reset All Filters
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
        <table className={`${styles.table} ${quickStyles.fixedTable}`}>
          <thead>
            <tr>
              {viewMode === "active" && (
                <th className={`${styles.checkboxCol} ${quickStyles.colCheckbox}`}>
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectPage}
                    className={styles.rowCheckbox}
                    aria-label="Select all products on page"
                  />
                </th>
              )}
              <th className={quickStyles.colImage}>Image</th>
              <th className={quickStyles.colName}>Name</th>
              <th className={quickStyles.colQty}>Qty</th>
              <th className={quickStyles.colInStock}>In Stock</th>
              <th className={quickStyles.colPrice}>Price</th>
              <th className={quickStyles.colStatus}>Status</th>
              <th className={quickStyles.colDesc}>Description</th>
              <th className={quickStyles.colWeight}>Weight</th>
              <th className={quickStyles.colCategories}>Categories</th>
              <th className={quickStyles.colDimensions}>Dimensions</th>
              <th className={quickStyles.colDates}>Dates</th>
              <th className={`${quickStyles.colActions} ${quickStyles.stickyRightCol}`}>Actions</th>
            </tr>
          </thead>

          <tbody>
            {paginatedProducts.length > 0 ? (
              paginatedProducts.map((p) => {
                const { inStockValue, isDirty } = getEffectiveProduct(p);
                const plainDesc = stripMarkdownPlain(p.description);
                const dimText =
                  p.dimension?.length || p.dimensions?.length
                    ? `${p.dimension?.length || p.dimensions?.length}×${
                        p.dimension?.width || p.dimensions?.width
                      } cm`
                    : "N/A";
                const weightText = p.weight ? `${p.weight}kg` : "—";
                const priceText = `₹${p.price ?? 0}`;
                const createdStr = p.createdAt
                  ? new Date(p.createdAt).toLocaleDateString()
                  : "—";
                const updatedStr = p.updatedAt
                  ? new Date(p.updatedAt).toLocaleDateString()
                  : "—";
                const fullDatesText = `Created: ${createdStr}\nUpdated: ${updatedStr}`;

                return (
                  <tr
                    key={p._id}
                    className={`${
                      viewMode === "active" && selectedIds.has(p._id)
                        ? `${styles.selectedRow} ${quickStyles.selectedRowCol}`
                        : ""
                    } ${viewMode === "active" && isDirty ? quickStyles.dirtyRow : ""}`}
                  >
                    {viewMode === "active" && (
                      <td data-label="Select" className={`${styles.checkboxCol} ${quickStyles.colCheckbox}`}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(p._id)}
                          onChange={() => toggleSelectId(p._id)}
                          className={styles.rowCheckbox}
                          aria-label={`Select ${p.name}`}
                        />
                      </td>
                    )}
                    <td data-label="Image" className={quickStyles.colImage}>
                      <img
                        src={p.mainImage}
                        className={`${styles.image} ${quickStyles.hoverableImage}`}
                        alt={p.name}
                        onMouseEnter={(e) => showImagePreview(e, p)}
                        onMouseLeave={hideImagePreview}
                      />
                    </td>
                    <td data-label="Name" className={`${styles.productName} ${quickStyles.colName}`}>
                      {renderTruncatedText(p.name, 22)}
                    </td>
                    <td data-label="Qty" className={quickStyles.colQty}>
                      {viewMode === "active" ? renderQuickQtyCell(p, true) : p.quantity}
                    </td>
                    <td data-label="In Stock" className={quickStyles.colInStock}>
                      {viewMode === "active" ? (
                        <button
                          type="button"
                          disabled={savingBatch}
                          onClick={() => stageToggleInStock(p)}
                          className={`${styles.stockToggleBtn} ${
                            inStockValue ? styles.inStockBadge : styles.outOfStockBadge
                          }`}
                          title="Click to toggle In Stock status"
                        >
                          {inStockValue ? "In Stock" : "Out of Stock"}
                        </button>
                      ) : (
                        <span
                          className={
                            p.inStock ? styles.inStockBadge : styles.outOfStockBadge
                          }
                        >
                          {p.inStock ? "In Stock" : "Out of Stock"}
                        </span>
                      )}
                    </td>
                    <td data-label="Price" className={`${styles.productPrice} ${quickStyles.colPrice}`}>
                      {renderTruncatedText(priceText, 10)}
                    </td>

                    <td data-label="Status" className={quickStyles.colStatus}>
                      <span
                        className={
                          p.status === "draft" ? styles.badgeDraft : styles.badgePublished
                        }
                      >
                        {p.status === "draft" ? "Draft" : "Public"}
                      </span>
                    </td>

                    <td data-label="Description" className={`${styles.productDesc} ${quickStyles.colDesc}`}>
                      <div className={quickStyles.compactDescCell}>
                        {renderTruncatedText(plainDesc, 32, quickStyles.compactDescLine)}
                        {plainDesc.length > 32 && (
                          <button
                            type="button"
                            className={quickStyles.compactReadMoreBtn}
                            onClick={() => setPreviewProduct(p)}
                            title="View Fully Rendered Markdown Description"
                          >
                            View Markdown
                          </button>
                        )}
                      </div>
                    </td>

                    <td data-label="Weight" className={quickStyles.colWeight}>
                      {renderTruncatedText(weightText, 9)}
                    </td>
                    <td data-label="Categories" className={quickStyles.colCategories}>
                      {renderCategoriesCell(p.categories)}
                    </td>
                    <td data-label="Dimensions" className={`${styles.dimensionsText} ${quickStyles.colDimensions}`}>
                      {renderTruncatedText(dimText, 14)}
                    </td>
                    <td
                      data-label="Dates"
                      className={`${styles.dates} ${quickStyles.colDates}`}
                      onMouseEnter={(e) => showTooltip(e, fullDatesText)}
                      onMouseLeave={hideTooltip}
                    >
                      <small className={quickStyles.cellTextSingle}>
                        Created: {createdStr}
                      </small>
                      <small className={quickStyles.cellTextSingle}>
                        Updated: {updatedStr}
                      </small>
                    </td>
                    <td data-label="Actions" className={`${quickStyles.colActions} ${quickStyles.stickyRightCol}`}>
                      {viewMode === "active" ? (
                        <div className={quickStyles.iconActionsGroup}>
                          <button
                            type="button"
                            className={`${quickStyles.iconActionBtn} ${quickStyles.iconEditBtn}`}
                            onClick={() => {
                              hideTooltip();
                              handleEdit(p);
                            }}
                            onMouseEnter={(e) => showTooltip(e, "Edit")}
                            onMouseLeave={hideTooltip}
                            aria-label={`Edit ${p.name}`}
                          >
                            <FiEdit2 size={16} />
                          </button>
                          <button
                            type="button"
                            className={`${quickStyles.iconActionBtn} ${quickStyles.iconTrashBtn}`}
                            onClick={() => {
                              hideTooltip();
                              triggerDelete(p._id, p.name);
                            }}
                            onMouseEnter={(e) => showTooltip(e, "Move to Trash")}
                            onMouseLeave={hideTooltip}
                            aria-label={`Move ${p.name} to Trash`}
                          >
                            <FiTrash2 size={16} />
                          </button>
                        </div>
                      ) : (
                        <div className={quickStyles.iconActionsGroup}>
                          <button
                            type="button"
                            className={`${quickStyles.iconActionBtn} ${quickStyles.iconRestoreBtn}`}
                            onClick={() => {
                              hideTooltip();
                              triggerRestore(p._id, p.name);
                            }}
                            onMouseEnter={(e) => showTooltip(e, "Restore")}
                            onMouseLeave={hideTooltip}
                            aria-label={`Restore ${p.name}`}
                          >
                            <FiRotateCcw size={16} />
                          </button>
                          <button
                            type="button"
                            className={`${quickStyles.iconActionBtn} ${quickStyles.iconDeletePermBtn}`}
                            onClick={() => {
                              hideTooltip();
                              triggerPermanentDelete(p._id, p.name);
                            }}
                            onMouseEnter={(e) => showTooltip(e, "Delete Permanently")}
                            onMouseLeave={hideTooltip}
                            aria-label={`Delete ${p.name} permanently`}
                          >
                            <FiTrash2 size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={viewMode === "active" ? "13" : "12"} className={styles.noResultsCell}>
                  <div className={styles.noResults}>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="8" y1="12" x2="16" y2="12"></line>
                    </svg>
                    <p>No products match your filters</p>
                    <button
                      className={styles.resetFiltersBtn}
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategory("All");
                        setStockStatus("All");
                      }}
                    >
                      Reset All Filters
                    </button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
        )}
      </div>

      {/* 💾 SAVE BAR AT THE END */}
      {viewMode !== "deleted" && (
        <div
          className={`${quickStyles.endSaveBar} ${
            dirtySummary.totalDirty > 0 ? quickStyles.endSaveBarActive : ""
          }`}
        >
          <div className={quickStyles.endSaveInfo}>
            {dirtySummary.totalDirty > 0 ? (
              <span>
                <strong>{dirtySummary.totalDirty}</strong> unsaved stock{" "}
                {dirtySummary.totalDirty === 1 ? "change" : "changes"} ready to save
              </span>
            ) : (
              <span className={quickStyles.endSaveMuted}>
                Edit quantities or click &quot;Set 0&quot; above, then click Save Changes here.
              </span>
            )}
          </div>
          <div className={quickStyles.endSaveActions}>
            {dirtySummary.totalDirty > 0 && (
              <button
                type="button"
                disabled={savingBatch}
                onClick={handleDiscardAllPending}
                className={styles.cancelBtn}
              >
                Discard
              </button>
            )}
            <button
              type="button"
              disabled={savingBatch || dirtySummary.totalDirty === 0}
              onClick={handleSaveAllPending}
              className={quickStyles.endSaveBtn}
            >
              {savingBatch
                ? "Saving..."
                : dirtySummary.totalDirty > 0
                ? `Save Changes (${dirtySummary.totalDirty})`
                : "Save Changes"}
            </button>
          </div>
        </div>
      )}

      {/* 🎛️ PAGINATION FOOTER */}
      {totalPages > 1 && (
        <div className={styles.paginationContainer}>
          <button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage === 1}
            className={styles.pageBtn}
          >
            « First
          </button>
          <button
            onClick={handlePrevPage}
            disabled={currentPage === 1}
            className={styles.pageBtn}
          >
            ‹ Prev
          </button>

          <div className={styles.pageNumbers}>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((page) => {
                // Show first, last, current, and pages around current
                return (
                  page === 1 ||
                  page === totalPages ||
                  Math.abs(page - currentPage) <= 1
                );
              })
              .map((page, index, arr) => {
                // Add ellipsis
                const showEllipsis = index > 0 && page - arr[index - 1] > 1;
                return (
                  <React.Fragment key={page}>
                    {showEllipsis && <span className={styles.ellipsis}>...</span>}
                    <button
                      onClick={() => setCurrentPage(page)}
                      className={`${styles.pageNumberBtn} ${
                        currentPage === page ? styles.activePage : ""
                      }`}
                    >
                      {page}
                    </button>
                  </React.Fragment>
                );
              })}
          </div>

          <button
            onClick={handleNextPage}
            disabled={currentPage === totalPages}
            className={styles.pageBtn}
          >
            Next ›
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage === totalPages}
            className={styles.pageBtn}
          >
            Last »
          </button>
        </div>
      )}

      {/* 👁️ PREMIUM GLASSMORPHIC MARKDOWN DESCRIPTION MODAL */}
      {previewProduct && (
        <div
          className={styles.modalOverlay}
          onClick={() => setPreviewProduct(null)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{previewProduct.name}</h3>
              <button
                className={styles.modalCloseIcon}
                onClick={() => setPreviewProduct(null)}
              >
                ✕
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.markdownContent}>
                <ReactMarkdown>
                  {cleanMarkdown(previewProduct.description)}
                </ReactMarkdown>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button
                className={styles.modalCloseBtn}
                onClick={() => setPreviewProduct(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🗑️ MOVE TO TRASH POPUP */}
      {deletePopup.open && (
        <div
          className={styles.popupOverlay}
          onClick={() =>
            setDeletePopup({ open: false, productId: null, productName: "" })
          }
        >
          <div className={styles.popupBox} onClick={(e) => e.stopPropagation()}>
            <h2>Move to Trash</h2>
            <p>
              Are you sure you want to move{" "}
              <span className={styles.productHighlight}>
                "{deletePopup.productName}"
              </span>{" "}
              to Trash?
            </p>
            <div className={styles.popupButtons}>
              <button
                className={styles.cancelBtn}
                onClick={() =>
                  setDeletePopup({
                    open: false,
                    productId: null,
                    productName: "",
                  })
                }
              >
                Cancel
              </button>
              <button className={styles.confirmBtn} onClick={confirmDelete}>
                Yes, Move to Trash
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🔄 RESTORE PRODUCT POPUP */}
      {restorePopup.open && (
        <div
          className={styles.popupOverlay}
          onClick={() =>
            setRestorePopup({ open: false, productId: null, productName: "" })
          }
        >
          <div className={styles.popupBox} onClick={(e) => e.stopPropagation()}>
            <h2>Restore Product</h2>
            <p>
              Are you sure you want to restore{" "}
              <span className={styles.productHighlight}>
                "{restorePopup.productName}"
              </span>
              ?
            </p>
            <div className={styles.popupButtons}>
              <button
                className={styles.cancelBtn}
                onClick={() =>
                  setRestorePopup({
                    open: false,
                    productId: null,
                    productName: "",
                  })
                }
              >
                Cancel
              </button>
              <button
                className={styles.confirmRestoreBtn}
                onClick={confirmRestore}
              >
                Yes, Restore
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🚨 PERMANENT DELETE POPUP */}
      {permanentDeletePopup.open && (
        <div
          className={styles.popupOverlay}
          onClick={() =>
            setPermanentDeletePopup({
              open: false,
              productId: null,
              productName: "",
            })
          }
        >
          <div className={styles.popupBox} onClick={(e) => e.stopPropagation()}>
            <h2>Delete Permanently</h2>
            <p>
              Are you sure you want to permanently delete{" "}
              <span className={styles.productHighlight}>
                "{permanentDeletePopup.productName}"
              </span>
              ? This action is irreversible.
            </p>
            <div className={styles.popupButtons}>
              <button
                className={styles.cancelBtn}
                onClick={() =>
                  setPermanentDeletePopup({
                    open: false,
                    productId: null,
                    productName: "",
                  })
                }
              >
                Cancel
              </button>
              <button
                className={styles.confirmBtn}
                onClick={confirmPermanentDelete}
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ✏️ EDIT PRODUCT MODAL */}
      {editId && (
        <div className={styles.modalOverlay} onClick={handleCloseEditModal}>
          <form
            className={`${styles.modalContent} ${quickStyles.editModalContent}`}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSave}
          >
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                Edit Product{formData.name ? `: ${formData.name}` : ""}
              </h3>
              <button
                type="button"
                className={styles.modalCloseIcon}
                onClick={handleCloseEditModal}
                disabled={editSaving}
              >
                ✕
              </button>
            </div>

            <div className={styles.modalBody}>
              <div className={quickStyles.editFormGrid}>
                <div className={quickStyles.editFormField}>
                  <label className={quickStyles.editLabel}>Product Name</label>
                  <input
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className={styles.input}
                    required
                  />
                </div>

                <div className={quickStyles.editFormField}>
                  <label className={quickStyles.editLabel}>Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    name="price"
                    value={formData.price}
                    onChange={handleChange}
                    className={styles.input}
                    required
                  />
                </div>

                <div className={quickStyles.editFormField}>
                  <label className={quickStyles.editLabel}>Quantity</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    name="quantity"
                    value={formData.quantity}
                    onChange={handleChange}
                    className={styles.input}
                    required
                  />
                </div>

                <div className={quickStyles.editFormField}>
                  <label className={quickStyles.editLabel}>Weight (kg)</label>
                  <input
                    name="weight"
                    value={formData.weight}
                    onChange={handleChange}
                    className={styles.input}
                  />
                </div>

                <div className={quickStyles.editFormField}>
                  <label className={quickStyles.editLabel}>Status</label>
                  <CustomDropdown
                    name="status"
                    value={formData.status || "public"}
                    options={ROW_STATUS_OPTIONS}
                    onChange={handleChange}
                    fullWidth
                    showIcon={false}
                  />
                </div>

                <div className={quickStyles.editFormField}>
                  <label className={quickStyles.editLabel}>Stock Availability</label>
                  <div className={quickStyles.editToggleRow}>
                    <div
                      className={`${styles.toggle} ${
                        formData.inStock ? styles.toggleOn : styles.toggleOff
                      }`}
                      onClick={toggleInStock}
                    >
                      <div className={styles.knob}></div>
                    </div>
                    <span className={quickStyles.editToggleText}>
                      {formData.inStock ? "In Stock" : "Out of Stock"}
                    </span>
                  </div>
                </div>

                <div className={quickStyles.editFormField}>
                  <label className={quickStyles.editLabel}>Dimensions (L × W cm)</label>
                  <div className={quickStyles.editDimensionsRow}>
                    <input
                      placeholder="Length"
                      name="length"
                      value={formData.dimension.length}
                      onChange={handleDimensionChange}
                      className={styles.input}
                    />
                    <input
                      placeholder="Width"
                      name="width"
                      value={formData.dimension.width}
                      onChange={handleDimensionChange}
                      className={styles.input}
                    />
                  </div>
                </div>

                <div className={quickStyles.editFormField}>
                  <label className={quickStyles.editLabel}>Categories (comma separated)</label>
                  <input
                    value={formData.categories}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        categories: e.target.value,
                      }))
                    }
                    placeholder="plant, indoor"
                    className={styles.input}
                  />
                </div>

                <div className={quickStyles.editFormFieldFull}>
                  <label className={quickStyles.editLabel}>Main Image URL</label>
                  <div className={quickStyles.editImagePreviewRow}>
                    {formData.mainImage && (
                      <img
                        src={formData.mainImage}
                        alt={formData.name || "Product"}
                        className={quickStyles.editImageThumb}
                      />
                    )}
                    <input
                      name="mainImage"
                      value={formData.mainImage}
                      onChange={handleChange}
                      placeholder="https://..."
                      className={styles.input}
                    />
                  </div>
                </div>

                <div className={quickStyles.editFormFieldFull}>
                  <label className={quickStyles.editLabel}>Description (Markdown)</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    className={`${styles.textarea} ${quickStyles.editTextarea}`}
                    placeholder="Markdown description here..."
                  />
                </div>

                <div className={quickStyles.editFormFieldFull}>
                  <label className={quickStyles.editLabel}>Sub Images</label>
                  <div className={quickStyles.editSubImagesBox}>
                    {formData.subImages.length > 0 ? (
                      formData.subImages.map((img, i) => (
                        <div key={i} className={quickStyles.editSubImageRow}>
                          {img && (
                            <img
                              src={img}
                              alt={`Sub ${i + 1}`}
                              className={quickStyles.editSubImageThumb}
                            />
                          )}
                          <input
                            value={img}
                            onChange={(e) => updateSubImage(i, e.target.value)}
                            placeholder="Image URL"
                            className={styles.input}
                          />
                          <button
                            type="button"
                            className={quickStyles.editRemoveSubBtn}
                            onClick={() => removeSubImage(i)}
                            title="Remove sub image"
                          >
                            ✕
                          </button>
                        </div>
                      ))
                    ) : (
                      <span className={quickStyles.endSaveMuted} style={{ fontSize: "13px" }}>
                        No sub images added yet.
                      </span>
                    )}
                    <div>
                      <button
                        type="button"
                        onClick={addSubImage}
                        className={styles.addBtn}
                      >
                        + Add Sub Image
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className={quickStyles.editModalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={handleCloseEditModal}
                disabled={editSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={styles.saveBtn}
                disabled={editSaving}
              >
                {editSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 💬 FLOATING FULL-CONTENT TOOLTIP */}
      {tooltip.visible && tooltip.text && (
        <div
          className={quickStyles.floatingTooltip}
          style={{
            left: `${tooltip.x}px`,
            top: `${tooltip.y}px`,
            transform: tooltip.placeBelow
              ? "translate(-50%, 0)"
              : "translate(-50%, -100%)",
          }}
          role="tooltip"
        >
          {tooltip.text}
        </div>
      )}

      {/* 🖼️ FLOATING IMAGE HOVER PREVIEW */}
      {imagePreview.visible && imagePreview.src && (
        <div
          className={quickStyles.imagePreviewCard}
          style={{
            left: `${imagePreview.x}px`,
            top: `${imagePreview.y}px`,
          }}
        >
          <div className={quickStyles.imagePreviewFrame}>
            <img
              src={imagePreview.src}
              alt={imagePreview.name}
              className={quickStyles.imagePreviewImg}
              onLoad={(e) => {
                const { naturalWidth, naturalHeight, src: loadedSrc } = e.currentTarget;
                setImagePreview((prev) =>
                  prev.visible && prev.src === loadedSrc
                    ? { ...prev, naturalW: naturalWidth, naturalH: naturalHeight }
                    : prev
                );
              }}
            />
          </div>
          <div className={quickStyles.imagePreviewMeta}>
            <div className={quickStyles.imagePreviewName}>{imagePreview.name}</div>
            <div className={quickStyles.imagePreviewDims}>
              <span>
                {imagePreview.naturalW > 0
                  ? `Image: ${imagePreview.naturalW} × ${imagePreview.naturalH} px`
                  : "Loading dimensions..."}
              </span>
              {imagePreview.productDims && (
                <span>Size: {imagePreview.productDims}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}