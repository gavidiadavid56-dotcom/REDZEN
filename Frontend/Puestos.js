const tableBody = document.querySelector("#positions-table-body");
const areaFilter = document.querySelector("#area-filter");
const levelFilter = document.querySelector("#level-filter");
const statusFilter = document.querySelector("#status-filter");
const positionSearch = document.querySelector("#position-search");
const filtersRow = document.querySelector("#filters-row");
const toggleFiltersButton = document.querySelector("#toggle-filters-button");
const searchButton = document.querySelector(".search-button");
const fileMenuButton = document.querySelector("#file-menu-button");
const fileMenuPanel = document.querySelector("#file-menu-panel");
const moduleTabs = document.querySelector("#module-tabs");
const moduleLoadingScreen = document.querySelector("#module-loading-screen");
const pageButtons = Array.from(document.querySelectorAll(".page-button[data-page]"));
const prevPageButton = document.querySelector("#prev-page");
const nextPageButton = document.querySelector("#next-page");
const resultsCount = document.querySelector("#results-count");
const pageIndicator = document.querySelector("#page-indicator");
const newPositionButton = document.querySelector("#new-position-button");
const editPositionButton = document.querySelector("#edit-position-button");
const deletePositionButton = document.querySelector("#delete-position-button");
const refreshButton = document.querySelector("#refresh-button");

const confirmModal = document.querySelector("#confirm-modal");
const confirmModalTitle = document.querySelector("#confirm-modal-title");
const confirmModalCopy = document.querySelector("#confirm-modal-copy");
const confirmModalClose = document.querySelector("#confirm-modal-close");
const confirmModalCancel = document.querySelector("#confirm-modal-cancel");
const confirmModalAccept = document.querySelector("#confirm-modal-accept");

const TAB_STATE_KEY = "sd-open-module-tabs";
const CURRENT_MODULE = "puestos";
const EDITOR_MODULE = "edicion-puestos";
const SELECTED_POSITION_KEY = "sd-selected-position-id";
const pageSize = Number.MAX_SAFE_INTEGER;

const MODULES = {
  organizacion: {
    href: "./Org.html",
    label: "Organizacion",
    icon: "./icons/icon-organizacion.png"
  },
  competencias: {
    href: "./Competencias.html",
    label: "Competencias",
    icon: "./icons/icon-competencias.png"
  },
  puestos: {
    href: "./Puestos.html",
    label: "Puestos",
    icon: "./icons/icon-team.png"
  },
  "edicion-puestos": {
    href: "./PuestosEdicion.html",
    label: "Edicion de puestos",
    icon: "./icons/icon-team.png"
  },
  asignaciones: {
    href: "./Asignaciones.html",
    label: "Asignaciones",
    icon: "./icons/icon-asignaciones.png"
  },
  evaluaciones: {
    href: "./Evaluaciones.html",
    label: "Evaluaciones",
    icon: "./icons/icon-evaluaciones.png"
  },
  permisos: {
    href: "./Permisos.html",
    label: "Permisos",
    icon: "./icons/permisos.png"
  },
  reportes: {
    href: "./Reportes.html",
    label: "Reportes",
    icon: "./icons/icon-reportes.png"
  },
  e360: {
    href: "./E360.html",
    label: "E360",
    icon: "./icons/icon-evaluaciones.png"
  },
  cuestionario: {
    href: "./Cuestionario.html",
    label: "Cuestionario",
    icon: "./icons/icon-documentos.png"
  },
  perfil: {
    href: "./Perfil.html",
    label: "Perfil",
    icon: "./icons/icon-team.png"
  }
};

let positions = [];
let currentPage = 1;
let filtersEnabled = false;
let selectedPositionId = null;
let confirmResolver = null;

const buildApiCandidates = (path) => {
  const normalizedPath = String(path || "").startsWith("/") ? String(path) : `/${String(path || "")}`;
  const candidates = [normalizedPath];

  const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";
  const host = window.location.hostname || "localhost";
  const protocol = window.location.protocol === "https:" ? "https:" : "http:";
  const fallbackByHost = `${protocol}//${host}:3006${normalizedPath}`;
  const fallbackLocalhost = `http://localhost:3006${normalizedPath}`;

  if (!isHttp || window.location.port !== "3006") {
    candidates.push(fallbackByHost);
    if (fallbackLocalhost !== fallbackByHost) {
      candidates.push(fallbackLocalhost);
    }
  }

  return [...new Set(candidates)];
};

const fetchApi = async (path, options = {}) => {
  const candidates = buildApiCandidates(path);
  let lastError = null;

  for (const url of candidates) {
    try {
      const response = await fetch(url, options);
      if (response.status === 404 && candidates.length > 1 && url === candidates[0]) {
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("No se pudo conectar con el backend.");
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const formatDate = (value) => {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(date);
};

const resolveDirectManager = (record = {}) => {
  const manager = String(record.manager || "").trim();
  const reportsTo = String(record?.general?.reportsTo || "").trim();
  if (manager && manager.toLowerCase() !== "sin definir") return manager;
  if (reportsTo) return reportsTo;
  return manager || "Sin definir";
};

const mapRecordFromApi = (record) => {
  const general = record.general && typeof record.general === "object" ? record.general : {};
  return {
    id: Number(record.id),
    code: String(record.code || ""),
    name: String(record.name || ""),
    area: String(record.area || ""),
    level: String(record.level || ""),
    manager: resolveDirectManager({ ...record, general }),
    status: String(record.status || ""),
    version: String(record.version || "v1.0"),
    teamSize: Number(record.teamSize || 0),
    updatedAt: String(record.updatedAt || ""),
    general,
    responsibilities: Array.isArray(record.responsibilities) ? record.responsibilities : [],
    competencies: Array.isArray(record.competencies) ? record.competencies : [],
    requirements: record.requirements && typeof record.requirements === "object" ? record.requirements : {},
    documents: Array.isArray(record.documents) ? record.documents : []
  };
};

const setTableState = (message) => {
  tableBody.innerHTML = `
    <tr>
      <td colspan="8" class="table-state">${escapeHtml(message)}</td>
    </tr>
  `;
};

const loadPositionsData = async () => {
  setTableState("Cargando puestos...");
  try {
    const response = await fetchApi("/api/positions");
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "No se pudieron cargar los puestos.");
    }

    positions = Array.isArray(data.positions) ? data.positions.map(mapRecordFromApi) : [];
    initializeSelectedRecord();
    populateFilters();
    renderTable();
  } catch (error) {
    positions = [];
    selectedPositionId = null;
    localStorage.removeItem(SELECTED_POSITION_KEY);
    populateFilters();
    setTableState(error?.message || "No se pudieron cargar los puestos.");
    resultsCount.textContent = "0-0 de 0";
    updatePagination(0);
    updateSelectionControls();
  }
};

const uniqueValues = (items, key) =>
  [...new Set(items.map((item) => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

const readTabState = () => {
  try {
    const raw = sessionStorage.getItem(TAB_STATE_KEY);
    if (!raw) return { open: [CURRENT_MODULE], active: CURRENT_MODULE };
    const parsed = JSON.parse(raw);
    return {
      open: Array.isArray(parsed.open) ? parsed.open : [CURRENT_MODULE],
      active: typeof parsed.active === "string" ? parsed.active : CURRENT_MODULE
    };
  } catch {
    return { open: [CURRENT_MODULE], active: CURRENT_MODULE };
  }
};

const writeTabState = (state) => {
  sessionStorage.setItem(TAB_STATE_KEY, JSON.stringify(state));
};

const ensureCurrentModuleTab = () => {
  const state = readTabState();
  if (!state.open.includes(CURRENT_MODULE)) state.open.push(CURRENT_MODULE);
  state.active = CURRENT_MODULE;
  writeTabState(state);
  return state;
};

const renderModuleTabs = () => {
  const state = ensureCurrentModuleTab();
  moduleTabs.innerHTML = state.open
    .map((moduleName) => {
      const module = MODULES[moduleName];
      if (!module) return "";
      const activeClass = moduleName === state.active ? "active" : "";
      return `
        <button class="org-module-tab ${activeClass}" type="button" data-tab-module="${moduleName}">
          <span class="org-module-tab-main">
            <img class="org-module-tab-icon" src="${module.icon}" alt="" aria-hidden="true" />
            <span class="org-module-tab-label">${module.label}</span>
          </span>
          <span class="org-module-tab-close" data-close-module="${moduleName}" aria-hidden="true"><img src="./icons/close.png" alt="" aria-hidden="true" /></span>
        </button>
      `;
    })
    .join("");
};

const handleModuleTabNavigation = (moduleName) => {
  const module = MODULES[moduleName];
  if (!module) return;
  const state = readTabState();
  state.active = moduleName;
  writeTabState(state);
  window.location.href = module.href;
};

const handleModuleTabClose = (moduleName) => {
  const state = readTabState();
  const index = state.open.indexOf(moduleName);
  if (index === -1) return;

  state.open.splice(index, 1);
  if (!state.open.length) {
    state.active = "home";
    writeTabState(state);
    window.location.href = "./home.html";
    return;
  }

  if (moduleName === CURRENT_MODULE) {
    const nextModule = state.open[index - 1] || state.open[index] || "home";
    state.active = nextModule;
    writeTabState(state);
    if (nextModule === "home") {
      window.location.href = "./home.html";
      return;
    }
    window.location.href = MODULES[nextModule].href;
    return;
  }

  writeTabState(state);
  renderModuleTabs();
};

const closeFileMenu = () => {
  fileMenuPanel.classList.add("hidden");
  fileMenuButton.setAttribute("aria-expanded", "false");
};

const toggleFileMenu = () => {
  const isOpen = !fileMenuPanel.classList.contains("hidden");
  if (isOpen) {
    closeFileMenu();
    return;
  }
  fileMenuPanel.classList.remove("hidden");
  fileMenuButton.setAttribute("aria-expanded", "true");
};

const getSelectedRecord = () => positions.find((record) => record.id === selectedPositionId) || null;

const updateSelectionControls = () => {
  const hasSelected = Boolean(getSelectedRecord());
  editPositionButton.disabled = !hasSelected;
  deletePositionButton.disabled = !hasSelected;
  fileMenuPanel.querySelector('[data-file-action="edit"]').disabled = !hasSelected;
  fileMenuPanel.querySelector('[data-file-action="delete"]').disabled = !hasSelected;
};

const fillSelect = (select, values) => {
  const firstOption = select.querySelector("option");
  select.innerHTML = "";
  if (firstOption) select.append(firstOption);
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
};

const populateFilters = () => {
  fillSelect(areaFilter, uniqueValues(positions, "area"));
  fillSelect(levelFilter, uniqueValues(positions, "level"));
  fillSelect(statusFilter, uniqueValues(positions, "status"));
};

const getFilteredRecords = () => {
  const area = areaFilter.value.trim().toLowerCase();
  const level = levelFilter.value.trim().toLowerCase();
  const status = statusFilter.value.trim().toLowerCase();
  const term = positionSearch.value.trim().toLowerCase();

  return positions.filter((record) => {
    const matchesArea = !area || String(record.area || "").toLowerCase() === area;
    const matchesLevel = !level || String(record.level || "").toLowerCase() === level;
    const matchesStatus = !status || String(record.status || "").toLowerCase() === status;
    const matchesTerm =
      !term ||
      [
        record.code,
        record.name,
        record.area,
        record.level,
        record.manager,
        record.version,
        record.general?.purpose
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);

    return matchesArea && matchesLevel && matchesStatus && matchesTerm;
  });
};

const updatePagination = (totalItems) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;
  if (pageIndicator) pageIndicator.textContent = String(totalItems ? currentPage : 0);
  if (prevPageButton) prevPageButton.disabled = currentPage <= 1 || totalItems === 0;
  if (nextPageButton) nextPageButton.disabled = currentPage >= totalPages || totalItems === 0;

  pageButtons.forEach((button, index) => {
    const page = index + 1;
    if (page <= totalPages) {
      button.classList.remove("hidden");
      button.disabled = false;
      button.textContent = String(page);
      button.dataset.page = String(page);
      button.classList.toggle("active", page === currentPage);
    } else {
      button.classList.add("hidden");
      button.classList.remove("active");
    }
  });
};

const openPositionEditor = (mode, recordId = null) => {
  const state = readTabState();
  if (!state.open.includes(CURRENT_MODULE)) state.open.push(CURRENT_MODULE);
  if (!state.open.includes(EDITOR_MODULE)) state.open.push(EDITOR_MODULE);
  state.active = EDITOR_MODULE;
  writeTabState(state);

  const params = new URLSearchParams();
  params.set("mode", mode);
  if (recordId) params.set("id", String(recordId));
  window.location.href = `./PuestosEdicion.html?${params.toString()}`;
};

const renderTable = () => {
  const filtered = getFilteredRecords();
  const total = filtered.length;
  const start = total === 0 ? 0 : (currentPage - 1) * pageSize;
  const rows = filtered.slice(start, start + pageSize);

  if (!rows.length) {
    setTableState("No hay puestos para mostrar.");
    resultsCount.textContent = `0-0 de ${total}`;
    updatePagination(total);
    updateSelectionControls();
    return;
  }

  tableBody.innerHTML = rows
    .map((record) => {
      const selectedClass = record.id === selectedPositionId ? "is-selected" : "";
      const statusClass = String(record.status || "").toLowerCase() === "activo" ? "is-active" : "is-inactive";
      return `
        <tr data-record-id="${record.id}" class="${selectedClass}">
          <td class="cell-compact">${escapeHtml(record.code)}</td>
          <td class="position-name cell-compact">${escapeHtml(record.name)}</td>
          <td class="cell-compact">${escapeHtml(record.area)}</td>
          <td class="cell-compact">${escapeHtml(record.level)}</td>
          <td class="cell-compact">${escapeHtml(record.manager)}</td>
          <td class="cell-compact"><span class="status-chip ${statusClass}">${escapeHtml(record.status)}</span></td>
          <td class="cell-compact">${escapeHtml(formatDate(record.updatedAt))}</td>
          <td class="cell-compact">${escapeHtml(record.version)}</td>
        </tr>
      `;
    })
    .join("");

  tableBody.querySelectorAll("tr[data-record-id]").forEach((row) => {
    row.addEventListener("click", () => {
      const recordId = Number(row.dataset.recordId);
      if (!Number.isFinite(recordId)) return;
      selectedPositionId = recordId;
      localStorage.setItem(SELECTED_POSITION_KEY, String(recordId));
      renderTable();
    });

    row.addEventListener("dblclick", () => {
      const recordId = Number(row.dataset.recordId);
      if (!Number.isFinite(recordId)) return;
      openPositionEditor("edit", recordId);
    });
  });

  const end = start + rows.length;
  resultsCount.textContent = `${start + 1}-${end} de ${total}`;
  updatePagination(total);
  updateSelectionControls();
};

const resetFilters = () => {
  areaFilter.value = "";
  levelFilter.value = "";
  statusFilter.value = "";
  positionSearch.value = "";
};

const setFiltersEnabled = (enabled) => {
  filtersEnabled = enabled;
  filtersRow.classList.toggle("is-disabled", !enabled);
  toggleFiltersButton.classList.toggle("is-active", enabled);
  [areaFilter, levelFilter, statusFilter, positionSearch, searchButton].forEach((field) => {
    field.disabled = !enabled;
  });
  if (!enabled) resetFilters();
  currentPage = 1;
  renderTable();
};

const closeConfirmModal = (confirmed = false) => {
  confirmModal.classList.add("hidden");
  confirmModal.setAttribute("aria-hidden", "true");
  const resolver = confirmResolver;
  confirmResolver = null;
  if (resolver) resolver(confirmed);
};

const openConfirmModal = ({ title, message, acceptLabel = "Confirmar" }) =>
  new Promise((resolve) => {
    confirmResolver = resolve;
    confirmModalTitle.textContent = title;
    confirmModalCopy.textContent = message;
    confirmModalAccept.textContent = acceptLabel;
    confirmModal.classList.remove("hidden");
    confirmModal.setAttribute("aria-hidden", "false");
  });

const deleteSelectedRecord = async () => {
  const record = getSelectedRecord();
  if (!record) {
    window.alert("Selecciona un puesto para borrar.");
    return;
  }

  const confirmed = await openConfirmModal({
    title: "Borrar puesto",
    message: `Se eliminara ${record.code} - ${record.name}.`,
    acceptLabel: "Borrar"
  });
  if (!confirmed) return;

  try {
    const response = await fetchApi(`/api/positions/${record.id}`, { method: "DELETE" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo eliminar el puesto.");
    }

    selectedPositionId = null;
    localStorage.removeItem(SELECTED_POSITION_KEY);
    currentPage = 1;
    await loadPositionsData();
  } catch (error) {
    window.alert(error?.message || "No se pudo eliminar el puesto.");
  }
};

const hideModuleLoadingScreen = () => {
  if (!moduleLoadingScreen) return;
  window.requestAnimationFrame(() => {
    moduleLoadingScreen.classList.add("is-hidden");
  });
};

const bindEvents = () => {
  [areaFilter, levelFilter, statusFilter].forEach((select) => {
    select.addEventListener("change", () => {
      currentPage = 1;
      renderTable();
    });
  });
  positionSearch.addEventListener("input", () => {
    currentPage = 1;
    renderTable();
  });

  pageButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const page = Number(button.dataset.page);
      if (!page || button.disabled) return;
      currentPage = page;
      renderTable();
    });
  });

  if (prevPageButton) {
    prevPageButton.addEventListener("click", () => {
      currentPage = Math.max(1, currentPage - 1);
      renderTable();
    });
  }

  if (nextPageButton) {
    nextPageButton.addEventListener("click", () => {
      const totalPages = Math.max(1, Math.ceil(getFilteredRecords().length / pageSize));
      currentPage = Math.min(totalPages, currentPage + 1);
      renderTable();
    });
  }

  fileMenuButton.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleFileMenu();
  });

  fileMenuPanel.addEventListener("click", (event) => {
    const item = event.target.closest("[data-file-action]");
    if (!item || item.disabled) return;
    const action = item.dataset.fileAction;
    closeFileMenu();

    if (action === "insert") newPositionButton.click();
    if (action === "edit") editPositionButton.click();
    if (action === "delete") deletePositionButton.click();
    if (action === "refresh") refreshButton.click();
    if (action === "filter") toggleFiltersButton.click();
  });

  toggleFiltersButton.addEventListener("click", () => {
    setFiltersEnabled(!filtersEnabled);
  });

  newPositionButton.addEventListener("click", () => openPositionEditor("create"));
  editPositionButton.addEventListener("click", () => {
    if (!selectedPositionId) {
      window.alert("Selecciona un puesto para editar.");
      return;
    }
    openPositionEditor("edit", selectedPositionId);
  });
  deletePositionButton.addEventListener("click", deleteSelectedRecord);
  refreshButton.addEventListener("click", () => {
    selectedPositionId = null;
    localStorage.removeItem(SELECTED_POSITION_KEY);
    currentPage = 1;
    void loadPositionsData();
  });

  confirmModalClose.addEventListener("click", () => closeConfirmModal(false));
  confirmModalCancel.addEventListener("click", () => closeConfirmModal(false));
  confirmModalAccept.addEventListener("click", () => closeConfirmModal(true));
  confirmModal.addEventListener("click", (event) => {
    if (event.target === confirmModal) closeConfirmModal(false);
  });

  moduleTabs.addEventListener("click", (event) => {
    const closeTarget = event.target.closest("[data-close-module]");
    if (closeTarget) {
      event.stopPropagation();
      handleModuleTabClose(closeTarget.dataset.closeModule || "");
      return;
    }

    const tab = event.target.closest("[data-tab-module]");
    if (!tab) return;
    handleModuleTabNavigation(tab.dataset.tabModule || CURRENT_MODULE);
  });

  document.addEventListener("click", (event) => {
    if (event.target.closest(".file-menu")) return;
    closeFileMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeFileMenu();
    if (!confirmModal.classList.contains("hidden")) {
      closeConfirmModal(false);
    }
  });
};

const initializeSelectedRecord = () => {
  const rememberedId = Number(localStorage.getItem(SELECTED_POSITION_KEY) || "");
  if (!Number.isFinite(rememberedId)) return;
  if (positions.some((record) => record.id === rememberedId)) {
    selectedPositionId = rememberedId;
  }
};

const init = async () => {
  renderModuleTabs();
  setFiltersEnabled(false);
  bindEvents();
  await loadPositionsData();
  hideModuleLoadingScreen();
};

void init();
