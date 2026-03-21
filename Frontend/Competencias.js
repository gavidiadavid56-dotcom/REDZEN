const tableBody = document.querySelector("#competencies-table-body");
const typeFilter = document.querySelector("#type-filter");
const statusFilter = document.querySelector("#status-filter");
const competencySearch = document.querySelector("#competency-search");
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
const newCompetencyButton = document.querySelector("#new-competency-button");
const editCompetencyButton = document.querySelector("#edit-competency-button");
const deleteCompetencyButton = document.querySelector("#delete-competency-button");
const refreshButton = document.querySelector("#refresh-button");
const competencyModal = document.querySelector("#competency-modal");
const competencyModalClose = document.querySelector("#competency-modal-close");
const competencyModalTitle = document.querySelector("#competency-modal-title");
const competencyModalCopy = document.querySelector("#competency-modal-copy");
const competencyForm = document.querySelector("#competency-form");
const competencyFormCancel = document.querySelector("#competency-form-cancel");
const competencyFormMessage = document.querySelector("#competency-form-message");
const competencyFormSubmit = document.querySelector("#competency-form-submit");
const confirmModal = document.querySelector("#confirm-modal");
const confirmModalTitle = document.querySelector("#confirm-modal-title");
const confirmModalCopy = document.querySelector("#confirm-modal-copy");
const confirmModalClose = document.querySelector("#confirm-modal-close");
const confirmModalCancel = document.querySelector("#confirm-modal-cancel");
const confirmModalAccept = document.querySelector("#confirm-modal-accept");

const pageSize = Number.MAX_SAFE_INTEGER;
let competencies = [];
let selectedCompetencyId = null;
let editingCompetencyId = null;
let currentPage = 1;
let filtersEnabled = false;
let formMode = "create";
let confirmResolver = null;
const TAB_STATE_KEY = "sd-open-module-tabs";
const CURRENT_MODULE = "competencias";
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
  if (!state.open.includes(CURRENT_MODULE)) {
    state.open.push(CURRENT_MODULE);
  }
  state.active = CURRENT_MODULE;
  writeTabState(state);
  return state;
};

const hideModuleLoadingScreen = () => {
  if (!moduleLoadingScreen) return;
  window.requestAnimationFrame(() => {
    moduleLoadingScreen.classList.add("is-hidden");
  });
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

const cloneRecord = (record) => ({
  ...record,
  createdAtLabel: formatDate(record.createdAt),
  reviewAtLabel: formatDate(record.reviewAt),
  updatedAtLabel: formatDate(record.updatedAt)
});

const mapRecordFromApi = (record) =>
  cloneRecord({
    id: Number(record.id),
    code: String(record.code || ""),
    name: String(record.name || ""),
    description: String(record.description || ""),
    type: String(record.type || ""),
    weight: Number(record.weight || 0),
    status: String(record.status || ""),
    createdAt: String(record.createdAt || ""),
    reviewAt: String(record.reviewAt || ""),
    updatedAt: String(record.updatedAt || ""),
    evaluatedIn: String(record.evaluatedIn || ""),
    evaluationsCount: Number(record.evaluationsCount || 0)
  });

const setFormMessage = (message, type = "") => {
  competencyFormMessage.textContent = message;
  competencyFormMessage.classList.remove("error", "success");
  if (type) {
    competencyFormMessage.classList.add(type);
  }
};

const uniqueValues = (items, key) =>
  [...new Set(items.map((item) => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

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
  fillSelect(typeFilter, uniqueValues(competencies, "type"));
  fillSelect(statusFilter, uniqueValues(competencies, "status"));
};

const loadCompetenciesData = async () => {
  setTableState("Cargando datos...");

  try {
    const response = await fetch("/api/competencies");
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "No se pudieron cargar las competencias.");
    }

    competencies = Array.isArray(data.competencies)
      ? data.competencies.map(mapRecordFromApi)
      : [];

    if (selectedCompetencyId && !competencies.some((record) => record.id === selectedCompetencyId)) {
      selectedCompetencyId = null;
    }

    populateFilters();
    renderTable();
  } catch (error) {
    competencies = [];
    selectedCompetencyId = null;
    populateFilters();
    setTableState(error?.message || "No se pudieron cargar las competencias.");
    resultsCount.textContent = "0-0 de 0";
    updatePagination(0);
    updateSelectionControls();
  }
};

const getSelectedRecord = () =>
  competencies.find((record) => record.id === selectedCompetencyId) || null;

const updateSelectionControls = () => {
  const hasSelected = Boolean(getSelectedRecord());
  editCompetencyButton.disabled = !hasSelected;
  deleteCompetencyButton.disabled = !hasSelected;
  fileMenuPanel.querySelector("[data-file-action='edit']").disabled = !hasSelected;
  fileMenuPanel.querySelector("[data-file-action='delete']").disabled = !hasSelected;
};

const setSelectedRecord = (recordId) => {
  selectedCompetencyId = recordId;
  updateSelectionControls();
  renderTable();
};

const resetFilters = () => {
  typeFilter.value = "";
  statusFilter.value = "";
  competencySearch.value = "";
};

const setFiltersEnabled = (enabled) => {
  filtersEnabled = enabled;
  filtersRow.classList.toggle("is-disabled", !enabled);
  toggleFiltersButton.classList.toggle("is-active", enabled);
  toggleFiltersButton.setAttribute("aria-pressed", enabled ? "true" : "false");
  [typeFilter, statusFilter, competencySearch, searchButton].forEach((control) => {
    control.disabled = !enabled;
  });
  if (!enabled) resetFilters();
  currentPage = 1;
  renderTable();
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

const getFilteredRecords = () => {
  const type = typeFilter.value.trim().toLowerCase();
  const status = statusFilter.value.trim().toLowerCase();
  const search = competencySearch.value.trim().toLowerCase();

  return competencies.filter((record) => {
    const matchesType = !type || record.type.toLowerCase() === type;
    const matchesStatus = !status || record.status.toLowerCase() === status;
    const matchesSearch =
      !search ||
      record.code.toLowerCase().includes(search) ||
      record.name.toLowerCase().includes(search) ||
      record.description.toLowerCase().includes(search);

    return matchesType && matchesStatus && matchesSearch;
  });
};

const updatePagination = (totalItems) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (pageIndicator) pageIndicator.textContent = String(totalItems ? currentPage : 0);
  pageButtons.forEach((button, index) => {
    const page = index + 1;
    button.dataset.page = String(page);
    button.textContent = String(page);
    button.classList.toggle("hidden", page > totalPages);
    button.classList.toggle("active", page === currentPage);
    button.disabled = page > totalPages;
  });
  if (prevPageButton) prevPageButton.disabled = currentPage === 1 || totalItems === 0;
  if (nextPageButton) nextPageButton.disabled = currentPage === totalPages || totalItems === 0;
};

const setTableState = (message) => {
  tableBody.innerHTML = `
    <tr>
      <td colspan="10" class="table-state">${escapeHtml(message)}</td>
    </tr>
  `;
};

const bindTableInteractions = () => {
  tableBody.querySelectorAll("tr[data-record-id]").forEach((row) => {
    row.addEventListener("click", () => {
      setSelectedRecord(Number(row.dataset.recordId));
    });
  });
};

const renderTable = () => {
  const filtered = getFilteredRecords();
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;

  if (selectedCompetencyId && !competencies.some((record) => record.id === selectedCompetencyId)) {
    selectedCompetencyId = null;
  }

  if (!filtered.length) {
    setTableState("No hay competencias para mostrar.");
    resultsCount.textContent = "0-0 de 0";
    updatePagination(0);
    updateSelectionControls();
    return;
  }

  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, filtered.length);
  const rows = filtered.slice(start, end);

  tableBody.innerHTML = rows
    .map((record) => {
      const rowClass = record.id === selectedCompetencyId ? "is-selected" : "";
      return `
        <tr class="${rowClass}" data-record-id="${record.id}">
          <td class="cell-compact">${escapeHtml(record.code)}</td>
          <td class="competency-name cell-compact">${escapeHtml(record.name)}</td>
          <td class="cell-compact">${escapeHtml(record.description)}</td>
          <td class="competency-type cell-compact">${escapeHtml(record.type)}</td>
          <td class="cell-compact">${escapeHtml(record.status)}</td>
          <td class="cell-compact">${escapeHtml(record.createdAtLabel)}</td>
          <td class="cell-compact">${escapeHtml(record.reviewAtLabel)}</td>
          <td class="cell-compact">${escapeHtml(record.updatedAtLabel)}</td>
          <td class="cell-compact">${escapeHtml(record.evaluatedIn)}</td>
          <td class="cell-compact">${escapeHtml(String(record.evaluationsCount))}</td>
        </tr>
      `;
    })
    .join("");

  resultsCount.textContent = `${start + 1}-${end} de ${filtered.length}`;
  updatePagination(filtered.length);
  updateSelectionControls();
  bindTableInteractions();
};

const openModal = () => {
  competencyModal.classList.remove("hidden");
  competencyModal.setAttribute("aria-hidden", "false");
  setFormMessage("");
};

const closeModal = () => {
  competencyModal.classList.add("hidden");
  competencyModal.setAttribute("aria-hidden", "true");
  competencyForm.reset();
  setFormMessage("");
  competencyFormSubmit.disabled = false;
  editingCompetencyId = null;
};

const closeConfirmModal = (confirmed = false) => {
  confirmModal.classList.add("hidden");
  confirmModal.setAttribute("aria-hidden", "true");
  const resolver = confirmResolver;
  confirmResolver = null;
  if (resolver) {
    resolver(confirmed);
  }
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

const syncModalMode = () => {
  const isEditMode = formMode === "edit";
  competencyModalTitle.textContent = isEditMode ? "Editar Competencia" : "Nueva Competencia";
  if (competencyModalCopy) {
    competencyModalCopy.textContent = isEditMode
      ? "Actualiza la competencia seleccionada."
      : "Registra una nueva competencia.";
  }
  competencyFormSubmit.textContent = isEditMode ? "Actualizar" : "Guardar";
};

const openCreateRecord = () => {
  formMode = "create";
  editingCompetencyId = null;
  competencyForm.reset();
  syncModalMode();
  openModal();
};

const openEditRecord = (recordId = selectedCompetencyId) => {
  const record = competencies.find((item) => item.id === recordId);
  if (!record) return;
  formMode = "edit";
  editingCompetencyId = record.id;
  syncModalMode();
  competencyForm.elements.code.value = record.code;
  competencyForm.elements.name.value = record.name;
  competencyForm.elements.description.value = record.description;
  competencyForm.elements.type.value = record.type;
  competencyForm.elements.status.value = record.status;
  competencyForm.elements.createdAt.value = record.createdAt;
  competencyForm.elements.reviewAt.value = record.reviewAt;
  competencyForm.elements.updatedAt.value = record.updatedAt;
  competencyForm.elements.evaluatedIn.value = record.evaluatedIn;
  competencyForm.elements.evaluationsCount.value = String(record.evaluationsCount);
  openModal();
};

const deleteSelectedRecord = async () => {
  const record = getSelectedRecord();
  if (!record) {
    window.alert("Selecciona una competencia para borrar.");
    return;
  }

  const confirmed = await openConfirmModal({
    title: "Borrar competencia",
    message: `Se eliminara el registro ${record.code} - ${record.name}.`,
    acceptLabel: "Borrar"
  });
  if (!confirmed) return;

  try {
    const response = await fetch(`/api/competencies/${record.id}`, {
      method: "DELETE"
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "No se pudo eliminar la competencia.");
    }

    selectedCompetencyId = null;
    await loadCompetenciesData();
  } catch (error) {
    window.alert(error?.message || "No se pudo eliminar la competencia.");
  }
};

const submitForm = async (event) => {
  event.preventDefault();
  const formData = new FormData(competencyForm);
  const editingRecord = formMode === "edit" ? competencies.find((item) => item.id === editingCompetencyId) : null;
  const payload = {
    code: String(formData.get("code") || "").trim(),
    name: String(formData.get("name") || "").trim(),
    description: String(formData.get("description") || "").trim(),
    type: String(formData.get("type") || "").trim(),
    weight: editingRecord ? Number(editingRecord.weight || 0) : 0,
    status: String(formData.get("status") || "").trim(),
    createdAt: String(formData.get("createdAt") || "").trim(),
    reviewAt: String(formData.get("reviewAt") || "").trim(),
    updatedAt: String(formData.get("updatedAt") || "").trim(),
    evaluatedIn: String(formData.get("evaluatedIn") || "").trim(),
    evaluationsCount: Number(formData.get("evaluationsCount") || 0)
  };

  if (
    !payload.code ||
    !payload.name ||
    !payload.description ||
    !payload.type ||
    !Number.isFinite(payload.weight) ||
    payload.weight < 0 ||
    !payload.status ||
    !payload.createdAt ||
    !payload.reviewAt ||
    !payload.updatedAt ||
    !payload.evaluatedIn ||
    !Number.isFinite(payload.evaluationsCount) ||
    payload.evaluationsCount < 0
  ) {
    setFormMessage("Completa todos los campos.");
    return;
  }

  competencyFormSubmit.disabled = true;
  setFormMessage(formMode === "edit" ? "Actualizando..." : "Guardando...");

  try {
    const response = await fetch(
      formMode === "edit" && editingCompetencyId
        ? `/api/competencies/${editingCompetencyId}`
        : "/api/competencies",
      {
        method: formMode === "edit" ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo guardar la competencia.");
    }

    selectedCompetencyId =
      formMode === "edit" && editingCompetencyId ? editingCompetencyId : Number(data.id);
    currentPage = 1;
    setFormMessage(
      formMode === "edit"
        ? "Competencia actualizada correctamente."
        : "Competencia creada correctamente.",
      "success"
    );

    await loadCompetenciesData();
    setTimeout(() => {
      closeModal();
    }, 300);
  } catch (error) {
    setFormMessage(error?.message || "No se pudo guardar la competencia.", "error");
    competencyFormSubmit.disabled = false;
  }
};

const resetPageAndRender = () => {
  currentPage = 1;
  renderTable();
};

[typeFilter, statusFilter].forEach((select) => {
  select.addEventListener("change", resetPageAndRender);
});

competencySearch.addEventListener("input", resetPageAndRender);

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
  const menuItem = event.target.closest("[data-file-action]");
  if (!menuItem || menuItem.disabled) return;

  const action = menuItem.dataset.fileAction;
  closeFileMenu();

  if (action === "insert") newCompetencyButton.click();
  if (action === "edit") editCompetencyButton.click();
  if (action === "delete") deleteCompetencyButton.click();
  if (action === "refresh") refreshButton.click();
  if (action === "filter") toggleFiltersButton.click();
});

toggleFiltersButton.addEventListener("click", () => {
  setFiltersEnabled(!filtersEnabled);
});

newCompetencyButton.addEventListener("click", openCreateRecord);
editCompetencyButton.addEventListener("click", () => openEditRecord());
deleteCompetencyButton.addEventListener("click", deleteSelectedRecord);
refreshButton.addEventListener("click", () => {
  selectedCompetencyId = null;
  currentPage = 1;
  void loadCompetenciesData();
});

competencyModalClose.addEventListener("click", closeModal);
competencyFormCancel.addEventListener("click", closeModal);
competencyModal.addEventListener("click", (event) => {
  if (event.target === competencyModal) closeModal();
});
confirmModalClose.addEventListener("click", () => closeConfirmModal(false));
confirmModalCancel.addEventListener("click", () => closeConfirmModal(false));
confirmModalAccept.addEventListener("click", () => closeConfirmModal(true));
confirmModal.addEventListener("click", (event) => {
  if (event.target === confirmModal) closeConfirmModal(false);
});
competencyForm.addEventListener("submit", submitForm);

document.addEventListener("click", (event) => {
  if (event.target.closest(".file-menu")) return;
  closeFileMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeFileMenu();
    closeModal();
    if (!confirmModal.classList.contains("hidden")) {
      closeConfirmModal(false);
    }
  }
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

renderModuleTabs();
updateSelectionControls();
setFiltersEnabled(false);
loadCompetenciesData().finally(() => {
  hideModuleLoadingScreen();
});
