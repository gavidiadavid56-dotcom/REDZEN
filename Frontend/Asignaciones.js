const tableBody = document.querySelector("#assignments-table-body");
const employeeFilter = document.querySelector("#employee-filter");
const evaluatorFilter = document.querySelector("#evaluator-filter");
const typeFilter = document.querySelector("#type-filter");
const cycleFilter = document.querySelector("#cycle-filter");
const statusFilter = document.querySelector("#status-filter");
const assignmentSearch = document.querySelector("#assignment-search");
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
const newAssignmentButton = document.querySelector("#new-assignment-button");
const editAssignmentButton = document.querySelector("#edit-assignment-button");
const deleteAssignmentButton = document.querySelector("#delete-assignment-button");
const refreshButton = document.querySelector("#refresh-button");
const assignmentModal = document.querySelector("#assignment-modal");
const assignmentModalTitle = document.querySelector("#assignment-modal-title");
const assignmentModalClose = document.querySelector("#assignment-modal-close");
const assignmentForm = document.querySelector("#assignment-form");
const assignmentFormCancel = document.querySelector("#assignment-form-cancel");
const assignmentFormMessage = document.querySelector("#assignment-form-message");
const assignmentFormSubmit = document.querySelector("#assignment-form-submit");
const assignmentEmployeeSelect = document.querySelector("#assignment-employee-select");
const assignmentEvaluatorSelect = document.querySelector("#assignment-evaluator-select");
const assignmentEvaluatorTypeSelect = document.querySelector("#assignment-evaluator-type-select");

const pageSize = Number.MAX_SAFE_INTEGER;
let currentPage = 1;
let filtersEnabled = false;
let selectedAssignmentId = null;
let assignmentUsersCatalog = [];
let assignmentEvaluatorTypeCatalog = [];
const TAB_STATE_KEY = "sd-open-module-tabs";
const CURRENT_MODULE = "asignaciones";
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

const assignments = [
  {
    id: "ASG-001",
    employee: "Maria Lopez",
    evaluator: "Juan Perez",
    evaluatorType: "Par",
    position: "Gerente de Recursos Humanos",
    area: "RH",
    cycle: "Q1-2026",
    progress: 45,
    status: "Activo",
    dueDate: "02/03/2026"
  },
  {
    id: "ASG-002",
    employee: "Juan Perez",
    evaluator: "Laura Morales",
    evaluatorType: "Jefe",
    position: "Jefe de Ventas",
    area: "Ventas",
    cycle: "Q1-2026",
    progress: 100,
    status: "Activo",
    dueDate: "02/03/2026"
  },
  {
    id: "ASG-003",
    employee: "Ana Garcia",
    evaluator: "Jose Ramirez",
    evaluatorType: "Subordinado",
    position: "Analista Contable",
    area: "Contabilidad",
    cycle: "Q1-2026",
    progress: 20,
    status: "Completado",
    dueDate: "02/03/2026"
  },
  {
    id: "ASG-004",
    employee: "Javier Gomez",
    evaluator: "Autoevaluacion",
    evaluatorType: "Autoevaluacion",
    position: "Ejecutivo de Cuenta",
    area: "Comercial",
    cycle: "Q1-2026",
    progress: 55,
    status: "Activo",
    dueDate: "02/03/2026"
  },
  {
    id: "ASG-005",
    employee: "Laura Torres",
    evaluator: "Alejandro Fernandez",
    evaluatorType: "Subordinado",
    position: "Especialista Tecnico",
    area: "TI",
    cycle: "Q1-2026",
    progress: 0,
    status: "Activo",
    dueDate: "02/03/2026"
  },
  {
    id: "ASG-006",
    employee: "Laura Torres",
    evaluator: "Peruo Torres",
    evaluatorType: "Par",
    position: "IT",
    area: "TI",
    cycle: "Q1-2026",
    progress: 0,
    status: "Activo",
    dueDate: "02/03/2026"
  }
];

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

const uniqueValues = (items, key) =>
  [...new Set(items.map((item) => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

const setFormMessage = (message, type = "") => {
  assignmentFormMessage.textContent = message;
  assignmentFormMessage.classList.remove("error", "success");
  if (type) assignmentFormMessage.classList.add(type);
};

const formatDateForTable = (value) => {
  if (!value) return "";
  const [year, month, day] = String(value).split("-");
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
};

const generateNextAssignmentId = () => {
  const maxNumber = assignments.reduce((max, record) => {
    const match = String(record.id || "").trim().toUpperCase().match(/^ASG-(\d+)$/);
    if (!match) return max;
    const numericPart = Number(match[1]);
    return Number.isFinite(numericPart) ? Math.max(max, numericPart) : max;
  }, 0);

  return `ASG-${String(maxNumber + 1).padStart(3, "0")}`;
};

const buildRecordFromForm = () => {
  const formData = new FormData(assignmentForm);
  const nextId = generateNextAssignmentId();
  const progressValue = Number(formData.get("progress"));
  const selectedEmployeeId = Number(formData.get("employeeUserId"));
  const selectedEvaluatorId = Number(formData.get("evaluatorUserId"));
  const selectedEmployee = assignmentUsersCatalog.find((user) => Number(user.id) === selectedEmployeeId);
  const selectedEvaluator = assignmentUsersCatalog.find((user) => Number(user.id) === selectedEvaluatorId);

  if (!Number.isFinite(progressValue) || progressValue < 0 || progressValue > 100) {
    throw new Error("El progreso debe estar entre 0 y 100.");
  }

  if (!selectedEmployee) {
    throw new Error("Selecciona un empleado evaluado valido.");
  }

  if (!selectedEvaluator) {
    throw new Error("Selecciona un evaluador valido.");
  }

  return {
    id: nextId,
    employee: String(selectedEmployee.full_name || "").trim(),
    evaluator: String(selectedEvaluator.full_name || "").trim(),
    evaluatorType: String(formData.get("evaluatorType") || "").trim(),
    position: String(formData.get("position") || "").trim(),
    area: String(formData.get("area") || "").trim(),
    cycle: String(formData.get("cycle") || "").trim(),
    progress: Math.round(progressValue),
    status: String(formData.get("status") || "").trim(),
    dueDate: formatDateForTable(formData.get("dueDate"))
  };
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

const fillCatalogSelect = (select, items, config) => {
  const firstOption = select.querySelector("option");
  select.innerHTML = "";
  if (firstOption) select.append(firstOption);
  items.forEach((item) => {
    const option = document.createElement("option");
    option.value = String(item[config.valueKey]);
    option.textContent = String(item[config.labelKey] || "");
    select.append(option);
  });
};

const populateFilters = () => {
  fillSelect(employeeFilter, uniqueValues(assignments, "employee"));
  fillSelect(evaluatorFilter, uniqueValues(assignments, "evaluator"));
  fillSelect(typeFilter, uniqueValues(assignments, "evaluatorType"));
  fillSelect(cycleFilter, uniqueValues(assignments, "cycle"));
  fillSelect(statusFilter, uniqueValues(assignments, "status"));
};

const getRoleNamesFromUser = (user) =>
  String(user?.role_name || "")
    .split(",")
    .map((role) => role.trim())
    .filter(Boolean);

const applyEvaluatorProfileToForm = () => {
  const evaluatorId = Number(assignmentEvaluatorSelect.value);
  const evaluator = assignmentUsersCatalog.find((user) => Number(user.id) === evaluatorId);
  const positionInput = assignmentForm.elements.namedItem("position");
  const areaInput = assignmentForm.elements.namedItem("area");

  if (!positionInput || !areaInput) return;

  if (!evaluator) {
    positionInput.value = "";
    areaInput.value = "";
    return;
  }

  positionInput.value = String(evaluator.role_name || "").trim();
  areaInput.value = String(evaluator.team_name || "").trim();
};

const loadAssignmentFormCatalogs = async () => {
  const response = await fetch("/api/users/organization-data");
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "No se pudieron cargar los catalogos de usuarios.");
  }

  assignmentUsersCatalog = Array.isArray(data.users) ? data.users : [];

  const roleNames = new Set();
  assignmentUsersCatalog.forEach((user) => {
    getRoleNamesFromUser(user).forEach((roleName) => roleNames.add(roleName));
  });

  assignmentEvaluatorTypeCatalog = [...roleNames].sort((a, b) => a.localeCompare(b, "es"));
  fillCatalogSelect(assignmentEmployeeSelect, assignmentUsersCatalog, {
    valueKey: "id",
    labelKey: "full_name"
  });
  fillCatalogSelect(assignmentEvaluatorSelect, assignmentUsersCatalog, {
    valueKey: "id",
    labelKey: "full_name"
  });
  fillSelect(assignmentEvaluatorTypeSelect, assignmentEvaluatorTypeCatalog);
};

const openAssignmentModal = async () => {
  await loadAssignmentFormCatalogs();
  assignmentModalTitle.textContent = "Nueva Asignacion";
  assignmentForm.reset();
  const progressInput = assignmentForm.elements.namedItem("progress");
  if (progressInput) progressInput.value = "0";
  applyEvaluatorProfileToForm();
  setFormMessage("");
  assignmentModal.classList.remove("hidden");
  assignmentModal.setAttribute("aria-hidden", "false");
};

const closeAssignmentModal = () => {
  assignmentModal.classList.add("hidden");
  assignmentModal.setAttribute("aria-hidden", "true");
  setFormMessage("");
};

const setFiltersEnabled = (enabled) => {
  filtersEnabled = enabled;
  filtersRow.classList.toggle("is-disabled", !enabled);
  [employeeFilter, evaluatorFilter, typeFilter, cycleFilter, statusFilter, assignmentSearch, searchButton].forEach((element) => {
    element.disabled = !enabled;
  });
  toggleFiltersButton.classList.toggle("is-active", enabled);
  if (!enabled) {
    employeeFilter.value = "";
    evaluatorFilter.value = "";
    typeFilter.value = "";
    cycleFilter.value = "";
    statusFilter.value = "";
    assignmentSearch.value = "";
    currentPage = 1;
    renderTable();
  }
};

const getFilteredAssignments = () => {
  const term = assignmentSearch.value.trim().toLowerCase();
  return assignments.filter((record) => {
    if (employeeFilter.value && record.employee !== employeeFilter.value) return false;
    if (evaluatorFilter.value && record.evaluator !== evaluatorFilter.value) return false;
    if (typeFilter.value && record.evaluatorType !== typeFilter.value) return false;
    if (cycleFilter.value && record.cycle !== cycleFilter.value) return false;
    if (statusFilter.value && record.status !== statusFilter.value) return false;
    if (!term) return true;
    return [record.id, record.employee, record.evaluator, record.position, record.area]
      .join(" ")
      .toLowerCase()
      .includes(term);
  });
};

const updateSelectionControls = () => {
  const hasSelection = Boolean(selectedAssignmentId);
  editAssignmentButton.disabled = !hasSelection;
  deleteAssignmentButton.disabled = !hasSelection;
  fileMenuPanel.querySelector('[data-file-action="edit"]').disabled = !hasSelection;
  fileMenuPanel.querySelector('[data-file-action="delete"]').disabled = !hasSelection;
};

const renderPagination = (totalItems) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;
  if (pageIndicator) pageIndicator.textContent = String(currentPage);
  if (prevPageButton) prevPageButton.disabled = currentPage <= 1;
  if (nextPageButton) nextPageButton.disabled = currentPage >= totalPages;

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

const renderTable = () => {
  const filtered = getFilteredAssignments();
  const total = filtered.length;
  const start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const pageRows = filtered.slice(start - 1, start - 1 + pageSize);

  if (!pageRows.length) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="10" class="table-state">No hay asignaciones para mostrar.</td>
      </tr>
    `;
    resultsCount.textContent = `0-0 de ${total}`;
    renderPagination(total);
    updateSelectionControls();
    return;
  }

  tableBody.innerHTML = pageRows
    .map((record) => {
      const selectedClass = record.id === selectedAssignmentId ? "is-selected" : "";
      const completedClass = record.status === "Completado" ? "is-completed" : "";
      return `
        <tr data-record-id="${record.id}" class="${selectedClass}">
          <td>${escapeHtml(record.id)}</td>
          <td><span class="assignment-employee">${escapeHtml(record.employee)}</span></td>
          <td>${escapeHtml(record.evaluator)}</td>
          <td><span class="assignment-type-chip">${escapeHtml(record.evaluatorType)}</span></td>
          <td>${escapeHtml(record.position)}</td>
          <td>${escapeHtml(record.area)}</td>
          <td>${escapeHtml(record.cycle)}</td>
          <td><span class="assignment-progress-chip">${escapeHtml(String(record.progress))}%</span></td>
          <td><span class="assignment-status-chip ${completedClass}">${escapeHtml(record.status)}</span></td>
          <td>${escapeHtml(record.dueDate)}</td>
        </tr>
      `;
    })
    .join("");

  tableBody.querySelectorAll("tr[data-record-id]").forEach((row) => {
    row.addEventListener("click", () => {
      selectedAssignmentId = row.dataset.recordId || null;
      renderTable();
    });
  });

  const end = start + pageRows.length - 1;
  resultsCount.textContent = `${start}-${end} de ${total}`;
  renderPagination(total);
  updateSelectionControls();
};

const closeFileMenu = () => {
  fileMenuPanel.classList.add("hidden");
  fileMenuButton.setAttribute("aria-expanded", "false");
};

const toggleFileMenu = () => {
  const isHidden = fileMenuPanel.classList.contains("hidden");
  fileMenuPanel.classList.toggle("hidden", !isHidden);
  fileMenuButton.setAttribute("aria-expanded", String(isHidden));
};

const resetPageAndRender = () => {
  currentPage = 1;
  renderTable();
};

[employeeFilter, evaluatorFilter, typeFilter, cycleFilter, statusFilter].forEach((select) => {
  select.addEventListener("change", resetPageAndRender);
});
assignmentSearch.addEventListener("input", resetPageAndRender);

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
    const totalPages = Math.max(1, Math.ceil(getFilteredAssignments().length / pageSize));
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
  if (action === "insert") {
    openAssignmentModal().catch((error) => {
      window.alert(error?.message || "No se pudo abrir el formulario.");
    });
  }
  if (action === "refresh") {
    selectedAssignmentId = null;
    resetPageAndRender();
  }
  if (action === "filter") {
    setFiltersEnabled(!filtersEnabled);
  }
});

toggleFiltersButton.addEventListener("click", () => {
  setFiltersEnabled(!filtersEnabled);
});

refreshButton.addEventListener("click", () => {
  selectedAssignmentId = null;
  resetPageAndRender();
});

newAssignmentButton.addEventListener("click", () => {
  openAssignmentModal().catch((error) => {
    window.alert(error?.message || "No se pudo abrir el formulario.");
  });
});

editAssignmentButton.addEventListener("click", () => {
  if (!selectedAssignmentId) return;
  window.alert(`Edicion de ${selectedAssignmentId} disponible en la siguiente fase.`);
});

deleteAssignmentButton.addEventListener("click", () => {
  if (!selectedAssignmentId) return;
  window.alert(`Borrado de ${selectedAssignmentId} disponible en la siguiente fase.`);
});

document.addEventListener("click", (event) => {
  if (event.target.closest(".file-menu")) return;
  closeFileMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeFileMenu();
    closeAssignmentModal();
  }
});

assignmentModalClose.addEventListener("click", closeAssignmentModal);
assignmentFormCancel.addEventListener("click", closeAssignmentModal);
assignmentEvaluatorSelect.addEventListener("change", applyEvaluatorProfileToForm);
assignmentModal.addEventListener("click", (event) => {
  if (event.target === assignmentModal) {
    closeAssignmentModal();
  }
});

assignmentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  assignmentFormSubmit.disabled = true;
  setFormMessage("");

  try {
    const newRecord = buildRecordFromForm();
    assignments.unshift(newRecord);
    selectedAssignmentId = newRecord.id;
    populateFilters();
    currentPage = 1;
    renderTable();
    closeAssignmentModal();
  } catch (error) {
    setFormMessage(error?.message || "No se pudo crear la asignacion.", "error");
  } finally {
    assignmentFormSubmit.disabled = false;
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

loadAssignmentFormCatalogs().catch(() => {
  assignmentUsersCatalog = [];
  assignmentEvaluatorTypeCatalog = [];
});

populateFilters();
renderModuleTabs();
setFiltersEnabled(false);
renderTable();
hideModuleLoadingScreen();
