const tableBody = document.querySelector("#evaluations-table-body");
const periodFilter = document.querySelector("#period-filter");
const statusFilter = document.querySelector("#status-filter");
const relationshipFilter = document.querySelector("#relationship-filter");
const evaluationSearch = document.querySelector("#evaluation-search");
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
const newEvaluationButton = document.querySelector("#new-evaluation-button");
const editEvaluationButton = document.querySelector("#edit-evaluation-button");
const deleteEvaluationButton = document.querySelector("#delete-evaluation-button");
const refreshButton = document.querySelector("#refresh-button");

const evaluationModal = document.querySelector("#evaluation-modal");
const evaluationModalClose = document.querySelector("#evaluation-modal-close");
const evaluationModalTitle = document.querySelector("#evaluation-modal-title");
const evaluationForm = document.querySelector("#evaluation-form");
const evaluationFormCancel = document.querySelector("#evaluation-form-cancel");
const evaluationFormMessage = document.querySelector("#evaluation-form-message");
const evaluationFormSubmit = document.querySelector("#evaluation-form-submit");
const evaluatedEmployeeSelect = document.querySelector("#evaluated-employee-select");
const evaluatorEmployeeSelect = document.querySelector("#evaluator-employee-select");
const relationshipSelect = document.querySelector("#relationship-select");
const evaluationItemsGrid = document.querySelector("#evaluation-items-grid");
const cycleGenerateModal = document.querySelector("#cycle-generate-modal");
const cycleGenerateClose = document.querySelector("#cycle-generate-close");
const cycleGenerateForm = document.querySelector("#cycle-generate-form");
const cyclePeriodInput = document.querySelector("#cycle-period-input");
const cycleGenerateMessage = document.querySelector("#cycle-generate-message");
const cycleGenerateCancel = document.querySelector("#cycle-generate-cancel");
const cycleGenerateSubmit = document.querySelector("#cycle-generate-submit");
const cycleResultModal = document.querySelector("#cycle-result-modal");
const cycleResultClose = document.querySelector("#cycle-result-close");
const cycleResultMessage = document.querySelector("#cycle-result-message");
const cycleResultAccept = document.querySelector("#cycle-result-accept");

const pageSize = Number.MAX_SAFE_INTEGER;
let currentPage = 1;
let filtersEnabled = false;
let selectedEvaluationId = null;
let evaluations = [];
let employees = [];
let competencies = [];
let relationships = [];
let formMode = "create";
let editingEvaluationId = null;
let editingEvaluatorName = "";
let currentUser = null;

const TAB_STATE_KEY = "sd-open-module-tabs";
const E360_ACTIVE_EVALUATION_KEY = "sd-e360-active-evaluation";
const CURRENT_MODULE = "evaluaciones";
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

const RELATIONSHIP_LABELS = {
  self: "Autoevaluacion",
  manager: "Jefe",
  peer: "Par",
  subordinate: "Subordinado"
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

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

const formatDate = (value) => {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
};

const formatScore = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "--";
  return num.toFixed(2);
};

const normalizeRelationship = (value) => {
  const key = String(value || "").trim().toLowerCase();
  return RELATIONSHIP_LABELS[key] || key || "Sin definir";
};

const resolveStatus = (record) => {
  if (!Number(record.itemsCount || 0)) return "Pendiente";
  if (!String(record.overallComment || "").trim()) return "En Proceso";
  return "Finalizada";
};

const statusClass = (status) => {
  if (status === "Finalizada") return "is-done";
  if (status === "En Proceso") return "is-progress";
  return "is-pending";
};

const buildEvaluationCode = (record) => {
  const date = new Date(record.createdAt || Date.now());
  const year = Number.isNaN(date.getTime()) ? new Date().getFullYear() : date.getFullYear();
  const sequence = String(Number(record.id) || 0).padStart(3, "0");
  return `EVA-${year}-${sequence}`;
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

const fillEmployeeSelect = (select, list) => {
  const firstOption = select.querySelector("option");
  select.innerHTML = "";
  if (firstOption) select.append(firstOption);

  list.forEach((employee) => {
    const option = document.createElement("option");
    option.value = String(employee.id);
    option.textContent = String(employee.full_name || "");
    select.append(option);
  });
};

const fillRelationshipSelect = (select, list) => {
  const firstOption = select.querySelector("option");
  select.innerHTML = "";
  if (firstOption) select.append(firstOption);

  list.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = normalizeRelationship(value);
    select.append(option);
  });
};

const setFormMessage = (message, type = "") => {
  evaluationFormMessage.textContent = message;
  evaluationFormMessage.classList.remove("error", "success");
  if (type) {
    evaluationFormMessage.classList.add(type);
  }
};

const setTableState = (message) => {
  tableBody.innerHTML = `
    <tr>
      <td colspan="8" class="table-state">${escapeHtml(message)}</td>
    </tr>
  `;
};

const mapEvaluationFromApi = (record, employeeIndex) => {
  const evaluatedName = String(record.evaluated_employee_name || "").trim();
  const evaluatorName = String(record.evaluator_employee_name || record.evaluator_name || "").trim();
  const employeeMatch = employeeIndex.get(evaluatedName.toLowerCase()) || null;

  const mapped = {
    id: Number(record.id),
    code: "",
    evaluatedEmployeeId: Number(record.evaluated_employee_id) || (employeeMatch ? Number(employeeMatch.id) : null),
    evaluatorEmployeeId: Number(record.evaluator_employee_id) || null,
    evaluatedEmployeeName: evaluatedName || "Sin nombre",
    evaluatorName: evaluatorName || "Sin evaluador",
    relationship: String(record.evaluator_relationship || ""),
    relationshipLabel: normalizeRelationship(record.evaluator_relationship),
    period: String(record.period_label || "Sin ciclo"),
    averageScore: Number(record.average_score),
    overallComment: String(record.overall_comment || ""),
    itemsCount: Number(record.items_count || 0),
    createdAt: String(record.created_at || "")
  };

  mapped.code = buildEvaluationCode(mapped);
  mapped.status = resolveStatus(mapped);
  mapped.statusClass = statusClass(mapped.status);
  return mapped;
};

const populateFilters = () => {
  fillSelect(periodFilter, uniqueValues(evaluations, "period"));
  fillSelect(statusFilter, uniqueValues(evaluations, "status"));
  fillSelect(relationshipFilter, uniqueValues(evaluations, "relationshipLabel"));
};

const getFilteredRecords = () => {
  const search = evaluationSearch.value.trim().toLowerCase();
  return evaluations.filter((record) => {
    if (periodFilter.value && record.period !== periodFilter.value) return false;
    if (statusFilter.value && record.status !== statusFilter.value) return false;
    if (relationshipFilter.value && record.relationshipLabel !== relationshipFilter.value) return false;

    if (!search) return true;

    return [
      record.code,
      record.evaluatedEmployeeName,
      record.evaluatorName,
      record.relationshipLabel,
      record.period,
      record.status
    ]
      .join(" ")
      .toLowerCase()
      .includes(search);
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

const getSelectedRecord = () => evaluations.find((record) => record.id === selectedEvaluationId) || null;

const updateSelectionControls = () => {
  const hasSelection = Boolean(getSelectedRecord());
  const permissions = Array.isArray(currentUser?.permissions) ? currentUser.permissions : [];
  const canDelete = permissions.includes("evaluaciones.editar") || permissions.includes("evaluaciones.ver_todas");
  editEvaluationButton.disabled = !hasSelection;
  deleteEvaluationButton.disabled = !hasSelection || !canDelete;
  fileMenuPanel.querySelector("[data-file-action='edit']").disabled = !hasSelection;
  fileMenuPanel.querySelector("[data-file-action='delete']").disabled = !hasSelection || !canDelete;
};

const applyPermissionControls = () => {
  const permissions = Array.isArray(currentUser?.permissions) ? currentUser.permissions : [];
  const canInsert = permissions.includes("evaluaciones.insertar");
  const canDelete = permissions.includes("evaluaciones.editar") || permissions.includes("evaluaciones.ver_todas");

  newEvaluationButton.disabled = !canInsert;
  fileMenuPanel.querySelector("[data-file-action='insert']").disabled = !canInsert;
  editEvaluationButton.disabled = !selectedEvaluationId;
  deleteEvaluationButton.disabled = !canDelete || !selectedEvaluationId;
  fileMenuPanel.querySelector("[data-file-action='edit']").disabled = !selectedEvaluationId;
  fileMenuPanel.querySelector("[data-file-action='delete']").disabled = !canDelete || !selectedEvaluationId;
};

const renderTable = () => {
  const filtered = getFilteredRecords();

  if (!filtered.length) {
    setTableState("No hay evaluaciones para mostrar.");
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
      const selectedClass = record.id === selectedEvaluationId ? "is-selected" : "";
      return `
        <tr data-record-id="${record.id}" class="${selectedClass}">
          <td>${escapeHtml(record.code)}</td>
          <td>${escapeHtml(record.evaluatedEmployeeName)}</td>
          <td>${escapeHtml(record.evaluatorName)}</td>
          <td>${escapeHtml(record.relationshipLabel)}</td>
          <td>${escapeHtml(record.period)}</td>
          <td><span class="evaluation-score-chip">${escapeHtml(formatScore(record.averageScore))}</span></td>
          <td><span class="evaluation-status-chip ${record.statusClass}">${escapeHtml(record.status)}</span></td>
          <td>${escapeHtml(formatDate(record.createdAt))}</td>
        </tr>
      `;
    })
    .join("");

  tableBody.querySelectorAll("tr[data-record-id]").forEach((row) => {
    row.addEventListener("click", () => {
      selectedEvaluationId = Number(row.dataset.recordId);
      renderTable();
    });
    row.addEventListener("dblclick", () => {
      selectedEvaluationId = Number(row.dataset.recordId);
      openE360Module(selectedEvaluationId);
    });
  });

  resultsCount.textContent = `${start + 1}-${end} de ${filtered.length}`;
  updatePagination(filtered.length);
  updateSelectionControls();
};

const resetFilters = () => {
  periodFilter.value = "";
  statusFilter.value = "";
  relationshipFilter.value = "";
  evaluationSearch.value = "";
};

const setFiltersEnabled = (enabled) => {
  filtersEnabled = enabled;
  filtersRow.classList.toggle("is-disabled", !enabled);
  toggleFiltersButton.classList.toggle("is-active", enabled);
  [periodFilter, statusFilter, relationshipFilter, evaluationSearch, searchButton].forEach((control) => {
    control.disabled = !enabled;
  });

  if (!enabled) {
    resetFilters();
    currentPage = 1;
    renderTable();
  }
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

const openE360Module = (evaluationId = selectedEvaluationId) => {
  const targetId = Number(evaluationId);
  if (!targetId) return;

  const state = readTabState();
  if (!state.open.includes("e360")) {
    state.open.push("e360");
  }
  state.active = "e360";
  writeTabState(state);
  sessionStorage.setItem(E360_ACTIVE_EVALUATION_KEY, String(targetId));
  window.location.href = `./E360.html?evaluation_id=${targetId}`;
};

const buildEmployeesIndex = () => {
  const index = new Map();
  employees.forEach((employee) => {
    const name = String(employee.full_name || "").trim().toLowerCase();
    if (!name || index.has(name)) return;
    index.set(name, employee);
  });
  return index;
};

const loadCatalogs = async () => {
  const fetchCatalogPayload = async () => {
    const [employeesResponse, competenciesResponse, catalogsResponse] = await Promise.all([
      fetch("/api/performance360/employees"),
      fetch("/api/performance360/competencies"),
      fetch("/api/performance360/catalogs")
    ]);

    const employeesData = await employeesResponse.json().catch(() => ({}));
    const competenciesData = await competenciesResponse.json().catch(() => ({}));
    const catalogsData = await catalogsResponse.json().catch(() => ({}));

    if (!employeesResponse.ok) {
      throw new Error(employeesData.message || "No se pudo cargar el catalogo de colaboradores.");
    }
    if (!competenciesResponse.ok) {
      throw new Error(competenciesData.message || "No se pudo cargar el catalogo de competencias.");
    }
    if (!catalogsResponse.ok) {
      throw new Error(catalogsData.message || "No se pudieron cargar los catalogos de evaluacion.");
    }

    return {
      employeesRows: Array.isArray(employeesData.employees) ? employeesData.employees : [],
      competenciesRows: Array.isArray(competenciesData.competencies) ? competenciesData.competencies : [],
      relationshipsRows: Array.isArray(catalogsData.relationships)
        ? catalogsData.relationships
        : ["self", "manager", "peer", "subordinate"]
    };
  };

  let payload = await fetchCatalogPayload();
  if (!payload.employeesRows.length || !payload.competenciesRows.length) {
    const bootstrapResponse = await fetch("/api/performance360/bootstrap-catalogs", { method: "POST" });
    const bootstrapData = await bootstrapResponse.json().catch(() => ({}));
    if (!bootstrapResponse.ok) {
      throw new Error(
        bootstrapData.message || "No se pudieron preparar los catalogos de evaluacion."
      );
    }
    payload = await fetchCatalogPayload();
  }

  employees = payload.employeesRows;
  competencies = payload.competenciesRows;
  relationships = payload.relationshipsRows;

  fillEmployeeSelect(evaluatedEmployeeSelect, employees);
  fillEmployeeSelect(evaluatorEmployeeSelect, employees);
  fillRelationshipSelect(relationshipSelect, relationships);
  renderEvaluationItemsGrid();
};

const loadEvaluations = async () => {
  setTableState("Cargando evaluaciones...");

  try {
    if (!employees.length) {
      await loadCatalogs();
    }

    const response = await fetch("/api/performance360/evaluations");
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "No se pudieron cargar las evaluaciones.");
    }

    const employeeIndex = buildEmployeesIndex();
    evaluations = Array.isArray(data.evaluations)
      ? data.evaluations.map((record) => mapEvaluationFromApi(record, employeeIndex))
      : [];

    if (selectedEvaluationId && !evaluations.some((record) => record.id === selectedEvaluationId)) {
      selectedEvaluationId = null;
    }

    populateFilters();
    renderTable();
    applyPermissionControls();
  } catch (error) {
    evaluations = [];
    setTableState(error?.message || "No se pudieron cargar las evaluaciones.");
    resultsCount.textContent = "0-0 de 0";
    updatePagination(0);
    updateSelectionControls();
    applyPermissionControls();
  }
};

const loadCurrentUser = async () => {
  const response = await fetch("/api/auth/me", { credentials: "same-origin" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "No autenticado.");
  }
  currentUser = data.user || null;
  applyPermissionControls();
};

const renderEvaluationItemsGrid = () => {
  if (!Array.isArray(competencies) || !competencies.length) {
    evaluationItemsGrid.innerHTML = '<p class="table-state">No hay competencias activas.</p>';
    return;
  }

  evaluationItemsGrid.innerHTML = competencies
    .map((competency) => {
      const competencyId = Number(competency.id);
      return `
        <div class="evaluation-item-row" data-competency-id="${competencyId}">
          <label>${escapeHtml(competency.name || "")}</label>
          <select name="score-${competencyId}">
            <option value="">Score</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
            <option value="5">5</option>
          </select>
          <input type="text" name="comment-${competencyId}" placeholder="Comentario (opcional)" />
        </div>
      `;
    })
    .join("");
};

const applyItemValuesToForm = (items) => {
  const byCompetencyId = new Map(
    (Array.isArray(items) ? items : []).map((item) => [Number(item.competency_id), item])
  );

  evaluationItemsGrid.querySelectorAll(".evaluation-item-row").forEach((row) => {
    const competencyId = Number(row.dataset.competencyId);
    const item = byCompetencyId.get(competencyId);
    const scoreSelect = row.querySelector("select");
    const commentInput = row.querySelector("input");
    if (!item) {
      if (scoreSelect) scoreSelect.value = "";
      if (commentInput) commentInput.value = "";
      return;
    }
    if (scoreSelect) scoreSelect.value = String(Number(item.score) || "");
    if (commentInput) commentInput.value = String(item.comment || "");
  });
};

const openCreateEvaluationModal = async () => {
  try {
    if (!employees.length || !competencies.length || !relationships.length) {
      await loadCatalogs();
    }

    formMode = "create";
    editingEvaluationId = null;
    editingEvaluatorName = "";
    evaluationModalTitle.textContent = "Nueva Evaluacion";
    evaluationFormSubmit.textContent = "Guardar evaluacion";
    evaluationForm.reset();
    renderEvaluationItemsGrid();
    if (!employees.length || !competencies.length) {
      setFormMessage(
        "No hay catalogos suficientes. Registra colaboradores y competencias para crear evaluaciones.",
        "error"
      );
    } else {
      setFormMessage("");
    }
    evaluationModal.classList.remove("hidden");
    evaluationModal.setAttribute("aria-hidden", "false");
  } catch (error) {
    window.alert(error?.message || "No se pudo abrir el formulario de evaluacion.");
  }
};

const openEditEvaluationModal = async (evaluationId = selectedEvaluationId) => {
  const targetId = Number(evaluationId);
  if (!targetId) return;

  try {
    if (!employees.length || !competencies.length || !relationships.length) {
      await loadCatalogs();
    }

    const response = await fetch(`/api/performance360/evaluations/${targetId}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo cargar la evaluacion para editar.");
    }

    const evaluation = data.evaluation || {};
    formMode = "edit";
    editingEvaluationId = targetId;
    editingEvaluatorName = String(evaluation.evaluator_name || "").trim();
    evaluationModalTitle.textContent = "Editar Evaluacion";
    evaluationFormSubmit.textContent = "Actualizar evaluacion";
    evaluationForm.reset();
    renderEvaluationItemsGrid();

    evaluationForm.elements.evaluated_employee_id.value = String(
      Number(evaluation.evaluated_employee_id) || ""
    );
    evaluationForm.elements.evaluator_employee_id.value = String(
      Number(evaluation.evaluator_employee_id) || ""
    );
    evaluationForm.elements.evaluator_relationship.value = String(evaluation.evaluator_relationship || "");
    evaluationForm.elements.period_label.value = String(evaluation.period_label || "");
    evaluationForm.elements.overall_comment.value = String(evaluation.overall_comment || "");
    applyItemValuesToForm(data.items);

    setFormMessage("");
    evaluationModal.classList.remove("hidden");
    evaluationModal.setAttribute("aria-hidden", "false");
  } catch (error) {
    window.alert(error?.message || "No se pudo abrir la evaluacion para editar.");
  }
};

const closeEvaluationModal = () => {
  evaluationModal.classList.add("hidden");
  evaluationModal.setAttribute("aria-hidden", "true");
  formMode = "create";
  editingEvaluationId = null;
  editingEvaluatorName = "";
  evaluationModalTitle.textContent = "Nueva Evaluacion";
  evaluationFormSubmit.textContent = "Guardar evaluacion";
  setFormMessage("");
};

const buildEvaluationPayload = () => {
  const formData = new FormData(evaluationForm);
  const evaluatedEmployeeId = Number(formData.get("evaluated_employee_id"));
  const evaluatorEmployeeId = Number(formData.get("evaluator_employee_id"));
  const relationship = String(formData.get("evaluator_relationship") || "").trim();
  const periodLabel = String(formData.get("period_label") || "").trim();
  const overallComment = String(formData.get("overall_comment") || "").trim();

  const evaluatedEmployee = employees.find((employee) => Number(employee.id) === evaluatedEmployeeId);
  const evaluatorEmployee = employees.find((employee) => Number(employee.id) === evaluatorEmployeeId);

  if (!evaluatedEmployeeId || !relationship || !periodLabel) {
    throw new Error("Completa los campos obligatorios de la evaluacion.");
  }

  const items = [];
  evaluationItemsGrid.querySelectorAll(".evaluation-item-row").forEach((row) => {
    const competencyId = Number(row.dataset.competencyId);
    const score = Number(row.querySelector("select")?.value || 0);
    const comment = String(row.querySelector("input")?.value || "").trim();
    if (!competencyId || !score) return;
    items.push({
      competency_id: competencyId,
      score,
      comment: comment || null
    });
  });

  if (!items.length) {
    throw new Error("Debes calificar al menos una competencia.");
  }

  return {
    evaluated_employee_id: evaluatedEmployeeId,
    evaluator_employee_id: evaluatorEmployeeId || null,
    evaluator_name:
      evaluatorEmployee?.full_name ||
      (relationship === "self" ? evaluatedEmployee?.full_name : editingEvaluatorName || "Evaluador externo"),
    evaluator_relationship: relationship,
    period_label: periodLabel,
    overall_comment: overallComment || null,
    items
  };
};

const submitEvaluationForm = async (event) => {
  event.preventDefault();
  evaluationFormSubmit.disabled = true;
  setFormMessage(formMode === "edit" ? "Actualizando evaluacion..." : "Guardando evaluacion...");

  try {
    const payload = buildEvaluationPayload();
    const isEdit = formMode === "edit" && Number(editingEvaluationId);
    const response = await fetch(
      isEdit ? `/api/performance360/evaluations/${editingEvaluationId}` : "/api/performance360/evaluations",
      {
      method: isEdit ? "PATCH" : "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo guardar la evaluacion.");
    }

    setFormMessage(
      formMode === "edit" ? "Evaluacion actualizada correctamente." : "Evaluacion creada correctamente.",
      "success"
    );
    await loadEvaluations();
    setTimeout(() => {
      closeEvaluationModal();
    }, 300);
  } catch (error) {
    setFormMessage(error?.message || "No se pudo guardar la evaluacion.", "error");
    evaluationFormSubmit.disabled = false;
    return;
  }

  evaluationFormSubmit.disabled = false;
};

const deleteEvaluation = async (evaluationId = selectedEvaluationId) => {
  const targetId = Number(evaluationId);
  if (!targetId) return;

  const confirmed = window.confirm(`Se eliminara la evaluacion EVA ${targetId}. Esta accion no se puede deshacer.`);
  if (!confirmed) return;

  try {
    const response = await fetch(`/api/performance360/evaluations/${targetId}`, {
      method: "DELETE"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo eliminar la evaluacion.");
    }

    if (selectedEvaluationId === targetId) {
      selectedEvaluationId = null;
    }
    await loadEvaluations();
  } catch (error) {
    window.alert(error?.message || "No se pudo eliminar la evaluacion.");
  }
};

const getDefaultPeriodLabel = () => {
  const now = new Date();
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  return `Q${quarter}-${now.getFullYear()}`;
};

const setCycleGenerateMessage = (message, type = "") => {
  cycleGenerateMessage.textContent = message;
  cycleGenerateMessage.classList.remove("error", "success");
  if (type) {
    cycleGenerateMessage.classList.add(type);
  }
};

const openCycleGenerateModal = () => {
  cycleGenerateForm.reset();
  cyclePeriodInput.value = getDefaultPeriodLabel();
  setCycleGenerateMessage("");
  cycleGenerateSubmit.disabled = false;
  cycleGenerateModal.classList.remove("hidden");
  cycleGenerateModal.setAttribute("aria-hidden", "false");
};

const closeCycleGenerateModal = () => {
  cycleGenerateModal.classList.add("hidden");
  cycleGenerateModal.setAttribute("aria-hidden", "true");
  setCycleGenerateMessage("");
};

const openCycleResultModal = (message) => {
  cycleResultMessage.textContent = String(message || "");
  cycleResultModal.classList.remove("hidden");
  cycleResultModal.setAttribute("aria-hidden", "false");
};

const closeCycleResultModal = () => {
  cycleResultModal.classList.add("hidden");
  cycleResultModal.setAttribute("aria-hidden", "true");
  cycleResultMessage.textContent = "";
};

const submitCycleGenerateForm = async (event) => {
  event.preventDefault();
  const periodLabel = String(cyclePeriodInput.value || "").trim();
  if (!periodLabel) {
    setCycleGenerateMessage("Indica el ciclo a generar.", "error");
    return;
  }

  try {
    cycleGenerateSubmit.disabled = true;
    setCycleGenerateMessage("Generando evaluaciones...", "");
    const response = await fetch("/api/performance360/evaluations/auto-generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ period_label: periodLabel })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo generar evaluaciones automaticamente.");
    }

    openCycleResultModal(
      [
        `Ciclo: ${data.period_label || periodLabel}`,
        `Generadas: ${Number(data.generated_evaluations || 0)}`,
        `Existentes: ${Number(data.skipped_existing || 0)}`
      ].join(" | ")
    );
    closeCycleGenerateModal();
    await loadCatalogs();
    await loadEvaluations();
  } catch (error) {
    setCycleGenerateMessage(error?.message || "No se pudo generar evaluaciones automaticamente.", "error");
  } finally {
    cycleGenerateSubmit.disabled = false;
  }
};

fileMenuButton.addEventListener("click", (event) => {
  event.stopPropagation();
  toggleFileMenu();
});

document.addEventListener("click", (event) => {
  if (event.target.closest(".file-menu")) return;
  closeFileMenu();
});

fileMenuPanel.addEventListener("click", (event) => {
  const menuItem = event.target.closest("[data-file-action]");
  if (!menuItem || menuItem.disabled) return;
  const action = menuItem.dataset.fileAction;
  closeFileMenu();

  if (action === "insert") {
    openCycleGenerateModal();
    return;
  }
  if (action === "edit") {
    if (!selectedEvaluationId) return;
    openE360Module(selectedEvaluationId);
    return;
  }
  if (action === "delete") {
    if (!selectedEvaluationId) return;
    deleteEvaluation(selectedEvaluationId);
    return;
  }
  if (action === "refresh") {
    selectedEvaluationId = null;
    loadEvaluations();
    return;
  }
  if (action === "filter") {
    setFiltersEnabled(!filtersEnabled);
  }
});

toggleFiltersButton.addEventListener("click", () => {
  setFiltersEnabled(!filtersEnabled);
});

[periodFilter, statusFilter, relationshipFilter].forEach((select) => {
  select.addEventListener("change", resetPageAndRender);
});

evaluationSearch.addEventListener("input", resetPageAndRender);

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

newEvaluationButton.addEventListener("click", openCycleGenerateModal);

editEvaluationButton.addEventListener("click", () => {
  if (!selectedEvaluationId) return;
  openE360Module(selectedEvaluationId);
});

deleteEvaluationButton.addEventListener("click", () => {
  if (!selectedEvaluationId) return;
  deleteEvaluation(selectedEvaluationId);
});

refreshButton.addEventListener("click", async () => {
  selectedEvaluationId = null;
  await loadEvaluations();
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

evaluationModalClose.addEventListener("click", closeEvaluationModal);
evaluationFormCancel.addEventListener("click", closeEvaluationModal);
evaluationModal.addEventListener("click", (event) => {
  if (event.target === evaluationModal) closeEvaluationModal();
});
cycleGenerateClose.addEventListener("click", closeCycleGenerateModal);
cycleGenerateCancel.addEventListener("click", closeCycleGenerateModal);
cycleGenerateModal.addEventListener("click", (event) => {
  if (event.target === cycleGenerateModal) closeCycleGenerateModal();
});
cycleGenerateForm.addEventListener("submit", submitCycleGenerateForm);
cycleResultClose.addEventListener("click", closeCycleResultModal);
cycleResultAccept.addEventListener("click", closeCycleResultModal);
cycleResultModal.addEventListener("click", (event) => {
  if (event.target === cycleResultModal) closeCycleResultModal();
});

evaluationForm.addEventListener("submit", submitEvaluationForm);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeFileMenu();
    closeEvaluationModal();
    closeCycleGenerateModal();
    closeCycleResultModal();
  }
});

const init = async () => {
  renderModuleTabs();
  setFiltersEnabled(false);

  try {
    await loadCurrentUser();
    await loadCatalogs();
  } catch {
    // loadEvaluations handles rendering errors if catalogs are unavailable.
  }

  await loadEvaluations();
  hideModuleLoadingScreen();
};

init();
