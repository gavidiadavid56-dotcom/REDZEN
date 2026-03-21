const tableBody = document.querySelector("#employees-table-body");
const areaFilter = document.querySelector("#area-filter");
const positionFilter = document.querySelector("#position-filter");
const managerFilter = document.querySelector("#manager-filter");
const employeeSearch = document.querySelector("#employee-search");
const filtersRow = document.querySelector("#filters-row");
const toggleFiltersButton = document.querySelector("#toggle-filters-button");
const searchButton = document.querySelector(".search-button");
const fileMenuButton = document.querySelector("#file-menu-button");
const fileMenuPanel = document.querySelector("#file-menu-panel");
const fileMenuItems = Array.from(document.querySelectorAll(".file-menu-item"));
const moduleTabs = document.querySelector("#module-tabs");
const moduleLoadingScreen = document.querySelector("#module-loading-screen");
const pageButtons = Array.from(document.querySelectorAll(".page-button[data-page]"));
const prevPageButton = document.querySelector("#prev-page");
const nextPageButton = document.querySelector("#next-page");

const resultsCount = document.querySelector("#results-count");
const pageIndicator = document.querySelector("#page-indicator");
const newEmployeeButton = document.querySelector("#new-employee-button");
const refreshButton = document.querySelector("#refresh-button");
const editEmployeeButton = document.querySelector("#edit-employee-button");
const deleteEmployeeButton = document.querySelector("#delete-employee-button");
const employeeModal = document.querySelector("#employee-modal");
const employeeModalClose = document.querySelector("#employee-modal-close");
const employeeModalTitle = document.querySelector("#employee-modal-title");
const employeeModalCopy = document.querySelector("#employee-modal-copy");
const employeeFormCancel = document.querySelector("#employee-form-cancel");
const employeeForm = document.querySelector("#employee-form");
const employeeFormMessage = document.querySelector("#employee-form-message");
const employeeFormSubmit = document.querySelector("#employee-form-submit");
const employeeRole = document.querySelector("#employee-role");
const employeeTeam = document.querySelector("#employee-team");
const employeeManager = document.querySelector("#employee-manager");
const employeeStatus = document.querySelector("#employee-status");
const confirmModal = document.querySelector("#confirm-modal");
const confirmModalTitle = document.querySelector("#confirm-modal-title");
const confirmModalCopy = document.querySelector("#confirm-modal-copy");
const confirmModalClose = document.querySelector("#confirm-modal-close");
const confirmModalCancel = document.querySelector("#confirm-modal-cancel");
const confirmModalAccept = document.querySelector("#confirm-modal-accept");
const employeePasswordField = document.querySelector("#employee-password-field");
const employeePasswordInput = employeePasswordField.querySelector("input");

const pageSize = Number.MAX_SAFE_INTEGER;
let currentPage = 1;
let employees = [];
let areas = [];
let rolesCatalog = [];
let positionsCatalog = [];
let statusesCatalog = [];
let usersCatalog = [];
let selectedEmployeeId = null;
let formMode = "create";
let editingEmployeeId = null;
let filtersEnabled = false;
let confirmResolver = null;
let isDeletingEmployee = false;
const TAB_STATE_KEY = "sd-open-module-tabs";
const CURRENT_MODULE = "organizacion";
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

const normalizeStatus = (status) => {
  if (status === "active") return "Activo";
  if (status === "inactive") return "Inactivo";
  if (status === "pending") return "Pendiente";
  if (status === "blocked") return "Bloqueado";
  return status || "Sin estado";
};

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

const mapUserToEmployee = (user) => ({
  id: user.id,
  name: user.full_name || "Sin nombre",
  position: user.role_name || "Sin puesto",
  area: user.team_name || "Sin area",
  manager: user.manager_name || "Sin jefe directo",
  email: user.email || "Sin email",
  phone: user.phone || "Sin telefono",
  createdAt: user.created_at || null,
  createdAtLabel: formatDate(user.created_at),
  status: normalizeStatus(user.status)
});

const setTableState = (message) => {
  tableBody.innerHTML = `
    <tr>
      <td colspan="8" class="table-state">${escapeHtml(message)}</td>
    </tr>
  `;
};

const fillSelect = (select, values) => {
  const firstOption = select.querySelector("option");
  select.innerHTML = "";
  if (firstOption) {
    select.append(firstOption);
  }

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
  if (firstOption) {
    select.append(firstOption);
  }

  items.forEach((item) => {
    const option = document.createElement("option");
    option.value = String(item[config.valueKey]);
    option.textContent = item[config.labelKey];
    select.append(option);
  });
};

const fillTextSelect = (select, values) => {
  const firstOption = select.querySelector("option");
  select.innerHTML = "";
  if (firstOption) {
    select.append(firstOption);
  }

  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = String(value);
    option.textContent = String(value);
    select.append(option);
  });
};

const uniqueValues = (items, key) =>
  [...new Set(items.map((item) => item[key]).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "es")
  );

const normalizeText = (value) => String(value || "").trim().toLowerCase();

const splitRoleNames = (value) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const findPositionByName = (positionName) => {
  const target = normalizeText(positionName);
  if (!target) return null;
  return positionsCatalog.find((position) => normalizeText(position.name) === target) || null;
};

const getDirectManagerPositionName = (position) => {
  if (!position || typeof position !== "object") return "";
  const manager = String(position.manager || "").trim();
  if (manager && normalizeText(manager) !== "sin definir") return manager;
  const reportsTo = String(position?.general?.reportsTo || "").trim();
  return reportsTo;
};

const inferDirectManagerCandidate = ({ positionName, areaName }) => {
  const selectedPosition = findPositionByName(positionName);
  const managerPositionName = getDirectManagerPositionName(selectedPosition);
  if (!managerPositionName) return null;

  const managerRoleKey = normalizeText(managerPositionName);
  const areaKey = normalizeText(areaName || selectedPosition?.area || "");

  const candidates = usersCatalog.filter((user) => {
    if (Number(user.id) === Number(editingEmployeeId)) return false;
    const userRoles = splitRoleNames(user.role_name);
    return userRoles.some((roleName) => normalizeText(roleName) === managerRoleKey);
  });

  if (!candidates.length) return null;

  const activeCandidates = candidates.filter((user) => normalizeText(user.status) === "active");
  const pool = activeCandidates.length ? activeCandidates : candidates;

  const sameAreaCandidates = areaKey
    ? pool.filter((user) => normalizeText(user.team_name) === areaKey)
    : [];

  return (sameAreaCandidates[0] || pool[0] || null);
};

const applyAutoManagerFromSelectedPosition = () => {
  if (formMode !== "create") return;
  const positionName = String(employeeRole.value || "").trim();
  if (!positionName) {
    employeeManager.value = "";
    return;
  }

  const selectedPosition = findPositionByName(positionName);
  if (selectedPosition && !String(employeeTeam.value || "").trim()) {
    const inferredArea = String(selectedPosition.area || "").trim();
    if (inferredArea) {
      employeeTeam.value = inferredArea;
    }
  }

  const managerCandidate = inferDirectManagerCandidate({
    positionName,
    areaName: String(employeeTeam.value || "").trim()
  });

  employeeManager.value = managerCandidate ? String(managerCandidate.id) : "";
};

const getSelectedEmployee = () =>
  employees.find((employee) => employee.id === selectedEmployeeId) || null;

const updateSelectionControls = () => {
  const hasSelectedEmployee = Boolean(getSelectedEmployee());
  editEmployeeButton.disabled = !hasSelectedEmployee || isDeletingEmployee;
  deleteEmployeeButton.disabled = !hasSelectedEmployee || isDeletingEmployee;
  const editMenuItem = fileMenuPanel.querySelector("[data-file-action='edit']");
  const deleteMenuItem = fileMenuPanel.querySelector("[data-file-action='delete']");
  editMenuItem.disabled = !hasSelectedEmployee || isDeletingEmployee;
  deleteMenuItem.disabled = !hasSelectedEmployee || isDeletingEmployee;
};

const setSelectedEmployee = (employeeId) => {
  selectedEmployeeId = employeeId;
  updateSelectionControls();
  renderTable();
};

const resetFilters = () => {
  areaFilter.value = "";
  positionFilter.value = "";
  managerFilter.value = "";
  employeeSearch.value = "";
};

const setFiltersEnabled = (enabled) => {
  filtersEnabled = enabled;
  filtersRow.classList.toggle("is-disabled", !enabled);
  toggleFiltersButton.classList.toggle("is-active", enabled);
  toggleFiltersButton.setAttribute("aria-pressed", enabled ? "true" : "false");
  toggleFiltersButton.title = enabled ? "Desactivar filtros" : "Filtrar";

  [areaFilter, positionFilter, managerFilter, employeeSearch, searchButton].forEach((control) => {
    control.disabled = !enabled;
  });

  if (!enabled) {
    resetFilters();
  }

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

const getFilteredEmployees = () => {
  const area = areaFilter.value.trim().toLowerCase();
  const position = positionFilter.value.trim().toLowerCase();
  const manager = managerFilter.value.trim().toLowerCase();
  const search = employeeSearch.value.trim().toLowerCase();

  return employees.filter((employee) => {
    const matchesArea = !area || employee.area.toLowerCase() === area;
    const matchesPosition = !position || employee.position.toLowerCase() === position;
    const matchesManager = !manager || employee.manager.toLowerCase() === manager;
    const matchesSearch =
      !search ||
      employee.name.toLowerCase().includes(search) ||
      employee.position.toLowerCase().includes(search) ||
      employee.area.toLowerCase().includes(search) ||
      employee.manager.toLowerCase().includes(search) ||
      employee.email.toLowerCase().includes(search) ||
      employee.phone.toLowerCase().includes(search);

    return matchesArea && matchesPosition && matchesManager && matchesSearch;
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

const bindTableInteractions = () => {
  tableBody.querySelectorAll("tr[data-employee-id]").forEach((row) => {
    row.addEventListener("click", () => {
      setSelectedEmployee(Number(row.dataset.employeeId));
    });
  });
};

const renderTable = () => {
  const filtered = getFilteredEmployees();
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

  if (currentPage > totalPages) {
    currentPage = totalPages;
  }

  if (selectedEmployeeId && !employees.some((employee) => employee.id === selectedEmployeeId)) {
    selectedEmployeeId = null;
  }

  if (!filtered.length) {
    setTableState("No hay empleados para mostrar.");
    resultsCount.textContent = "0-0 de 0";
    updatePagination(0);
    updateSelectionControls();
    return;
  }

  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, filtered.length);
  const rows = filtered.slice(start, end);

  tableBody.innerHTML = rows
    .map((employee) => {
      const rowClass = employee.id === selectedEmployeeId ? "is-selected" : "";
      const editDisabled = isDeletingEmployee ? "disabled" : "";

      return `
        <tr class="${rowClass}" data-employee-id="${employee.id}">
          <td class="employee-name cell-compact">${escapeHtml(employee.name)}</td>
          <td class="cell-compact">${escapeHtml(employee.position)}</td>
          <td class="cell-compact">${escapeHtml(employee.area)}</td>
          <td class="cell-compact">${escapeHtml(employee.manager)}</td>
          <td class="cell-compact cell-email">${escapeHtml(employee.email)}</td>
          <td class="cell-compact cell-phone">${escapeHtml(employee.phone)}</td>
          <td class="cell-compact">${escapeHtml(employee.createdAtLabel)}</td>
          <td class="cell-compact">${escapeHtml(employee.status)}</td>
        </tr>
      `;
    })
    .join("");

  resultsCount.textContent = `${start + 1}-${end} de ${filtered.length}`;
  updatePagination(filtered.length);
  updateSelectionControls();
  bindTableInteractions();
};

const setFormMessage = (message, type = "") => {
  employeeFormMessage.textContent = message;
  employeeFormMessage.classList.remove("error", "success");
  if (type) {
    employeeFormMessage.classList.add(type);
  }
};

const syncModalMode = () => {
  const isEditMode = formMode === "edit";
  employeeModalTitle.textContent = isEditMode ? "Editar Empleado" : "Nuevo Empleado";
  if (employeeModalCopy) {
    employeeModalCopy.textContent = isEditMode
      ? "Actualiza los datos del colaborador seleccionado."
      : "Completa los datos para crear un nuevo registro.";
  }
  employeeFormSubmit.textContent = isEditMode ? "Actualizar" : "Guardar";
  employeePasswordField.classList.toggle("is-hidden", isEditMode);
  employeePasswordInput.required = !isEditMode;
  if (isEditMode) {
    employeePasswordInput.value = "";
  }
};

const openEmployeeModal = () => {
  syncModalMode();
  employeeModal.classList.remove("hidden");
  employeeModal.setAttribute("aria-hidden", "false");
  setFormMessage("");
};

const closeEmployeeModal = () => {
  employeeModal.classList.add("hidden");
  employeeModal.setAttribute("aria-hidden", "true");
  employeeForm.reset();
  editingEmployeeId = null;
  formMode = "create";
  syncModalMode();
  setFormMessage("");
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

const waitForNextPaint = () =>
  new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });

const loadEmployeeFormCatalogs = async () => {
  const [rolesResponse, teamsResponse, statusesResponse, usersResponse, positionsResponse] = await Promise.all([
    fetch("/api/users/roles"),
    fetch("/api/users/teams"),
    fetch("/api/users/statuses"),
    fetch("/api/users"),
    fetch("/api/positions")
  ]);

  if (!rolesResponse.ok || !teamsResponse.ok || !statusesResponse.ok || !usersResponse.ok || !positionsResponse.ok) {
    throw new Error("No se pudieron cargar los catalogos del formulario.");
  }

  const rolesData = await rolesResponse.json();
  const teamsData = await teamsResponse.json();
  const statusesData = await statusesResponse.json();
  const usersData = await usersResponse.json();
  const positionsData = await positionsResponse.json();

  rolesCatalog = Array.isArray(rolesData.roles) ? rolesData.roles : [];
  areas = Array.isArray(teamsData.teams) ? teamsData.teams : areas;
  statusesCatalog = Array.isArray(statusesData.statuses) ? statusesData.statuses : [];
  usersCatalog = Array.isArray(usersData.users) ? usersData.users : [];
  positionsCatalog = Array.isArray(positionsData.positions) ? positionsData.positions : [];

  const positionNames = uniqueValues(
    positionsCatalog.map((position) => ({ value: String(position.name || "").trim() })).filter((item) => item.value),
    "value"
  );
  const areaNames = uniqueValues(
    positionsCatalog.map((position) => ({ value: String(position.area || "").trim() })).filter((item) => item.value),
    "value"
  );

  fillTextSelect(employeeRole, positionNames);
  fillTextSelect(employeeTeam, areaNames);
  fillCatalogSelect(employeeStatus, statusesCatalog, { valueKey: "id", labelKey: "name" });
  fillCatalogSelect(
    employeeManager,
    usersCatalog.filter((user) => user.id !== editingEmployeeId),
    { valueKey: "id", labelKey: "full_name" }
  );
};

const loadEmployeeDetail = async (employeeId) => {
  const response = await fetch(`/api/users/${employeeId}`);
  if (!response.ok) {
    throw new Error("No se pudo cargar el detalle del empleado.");
  }

  const data = await response.json();
  return data.user;
};

const fillEmployeeForm = (employee) => {
  employeeForm.elements.full_name.value = employee.full_name || "";
  employeeForm.elements.email.value = employee.email || "";
  employeeForm.elements.phone.value = employee.phone || "";
  const roleMatch = rolesCatalog.find((role) => Number(role.id) === Number(employee.role_id));
  const teamMatch = areas.find((team) => Number(team.id) === Number(employee.team_id));
  employeeRole.value = roleMatch?.name ? String(roleMatch.name) : "";
  employeeTeam.value = teamMatch?.name ? String(teamMatch.name) : "";
  employeeManager.value = employee.manager_id ? String(employee.manager_id) : "";
  employeeStatus.value = employee.status || "";
  employeePasswordInput.value = "";
};

const openCreateEmployee = async () => {
  formMode = "create";
  editingEmployeeId = null;
  employeeForm.reset();
  await loadEmployeeFormCatalogs();
  openEmployeeModal();
};

const openEditEmployee = async (employeeId = selectedEmployeeId) => {
  if (!employeeId) return;

  formMode = "edit";
  editingEmployeeId = employeeId;
  employeeForm.reset();

  try {
    const detail = await loadEmployeeDetail(employeeId);
    await loadEmployeeFormCatalogs();
    fillEmployeeForm(detail);
    openEmployeeModal();
  } catch (error) {
    window.alert(error?.message || "No se pudo abrir el formulario.");
  }
};

const loadOrganizationData = async () => {
  setTableState("Cargando datos...");

  try {
    const response = await fetch("/api/users/organization-data");

    if (!response.ok) {
      throw new Error("No se pudo cargar la organizacion.");
    }

    const data = await response.json();

    employees = Array.isArray(data.users) ? data.users.map(mapUserToEmployee) : [];
    areas = Array.isArray(data.teams) ? data.teams : [];

    fillSelect(areaFilter, uniqueValues(employees, "area"));
    fillSelect(positionFilter, uniqueValues(employees, "position"));
    fillSelect(managerFilter, uniqueValues(employees, "manager"));

    if (selectedEmployeeId && !employees.some((employee) => employee.id === selectedEmployeeId)) {
      selectedEmployeeId = null;
    }

    renderTable();
  } catch (error) {
    employees = [];
    areas = [];
    selectedEmployeeId = null;
    setTableState(error?.message || "No se pudieron cargar los datos.");
    resultsCount.textContent = "0-0 de 0";
    updatePagination(0);
    updateSelectionControls();
  }
};

const submitEmployeeForm = async (event) => {
  event.preventDefault();

  const formData = new FormData(employeeForm);
  const payload = {
    full_name: String(formData.get("full_name") || "").trim(),
    email: String(formData.get("email") || "").trim(),
    phone: String(formData.get("phone") || "").trim(),
    position_name: String(formData.get("position_name") || "").trim(),
    area_name: String(formData.get("area_name") || "").trim(),
    manager_id: formData.get("manager_id") ? Number(formData.get("manager_id")) : null,
    status: String(formData.get("status") || "").trim()
  };

  if (formMode === "create") {
    payload.password = String(formData.get("password") || "");
  } else {
    const password = String(formData.get("password") || "");
    if (password) {
      payload.password = password;
    }
  }

  employeeFormSubmit.disabled = true;
  setFormMessage(formMode === "edit" ? "Actualizando..." : "Guardando...");

  try {
    const response = await fetch(
      formMode === "edit" ? `/api/users/${editingEmployeeId}` : "/api/users",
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
      throw new Error(data.message || "No se pudo guardar el empleado.");
    }

    setFormMessage(
      formMode === "edit" ? "Empleado actualizado correctamente." : "Empleado creado correctamente.",
      "success"
    );

    if (formMode === "edit") {
      selectedEmployeeId = editingEmployeeId;
    }

    await Promise.all([loadEmployeeFormCatalogs(), loadOrganizationData()]);
    setTimeout(() => {
      closeEmployeeModal();
    }, 400);
  } catch (error) {
    setFormMessage(error?.message || "No se pudo guardar el empleado.", "error");
  } finally {
    employeeFormSubmit.disabled = false;
  }
};

const persistEmployeeDeletion = async (employee, previousEmployees) => {
  try {
    const response = await fetch(`/api/users/${employee.id}`, {
      method: "DELETE"
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.detail ? `${data.message || "No se pudo eliminar el empleado."}\n${data.detail}` : (data.message || "No se pudo eliminar el empleado.")
      );
    }

  } catch (error) {
    employees = previousEmployees;
    selectedEmployeeId = employee.id;
    renderTable();
    window.alert(error?.message || "No se pudo eliminar el empleado.");
  } finally {
    isDeletingEmployee = false;
    updateSelectionControls();
  }
};

const deleteSelectedEmployee = async () => {
  const employee = getSelectedEmployee();
  if (!employee) {
    window.alert("Selecciona un empleado para borrar.");
    return;
  }

  const confirmed = await openConfirmModal({
    title: "Borrar empleado",
    message: `Se eliminara el registro de ${employee.name}.`,
    acceptLabel: "Borrar"
  });
  if (!confirmed) return;

  const previousEmployees = [...employees];
  isDeletingEmployee = true;
  employees = employees.filter((item) => item.id !== employee.id);
  selectedEmployeeId = null;
  renderTable();
  updateSelectionControls();
  await waitForNextPaint();
  void persistEmployeeDeletion(employee, previousEmployees);
};

const resetPageAndRender = () => {
  currentPage = 1;
  renderTable();
};

[areaFilter, positionFilter, managerFilter].forEach((select) => {
  select.addEventListener("change", resetPageAndRender);
});

employeeSearch.addEventListener("input", resetPageAndRender);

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
    const totalPages = Math.max(1, Math.ceil(getFilteredEmployees().length / pageSize));
    currentPage = Math.min(totalPages, currentPage + 1);
    renderTable();
  });
}

fileMenuButton.addEventListener("click", (event) => {
  event.stopPropagation();
  toggleFileMenu();
});

fileMenuPanel.addEventListener("click", async (event) => {
  const menuItem = event.target.closest("[data-file-action]");
  if (!menuItem || menuItem.disabled) return;

  const action = menuItem.dataset.fileAction;
  closeFileMenu();

  if (action === "insert") {
    newEmployeeButton.click();
    return;
  }

  if (action === "edit") {
    editEmployeeButton.click();
    return;
  }

  if (action === "delete") {
    deleteEmployeeButton.click();
    return;
  }

  if (action === "refresh") {
    refreshButton.click();
    return;
  }

  if (action === "filter") {
    toggleFiltersButton.click();
  }
});

toggleFiltersButton.addEventListener("click", () => {
  setFiltersEnabled(!filtersEnabled);
});

newEmployeeButton.addEventListener("click", async () => {
  try {
    await openCreateEmployee();
  } catch (error) {
    formMode = "create";
    openEmployeeModal();
    setFormMessage(error?.message || "No se pudo abrir el formulario.", "error");
  }
});

refreshButton.addEventListener("click", async () => {
  await loadOrganizationData();
});

editEmployeeButton.addEventListener("click", async () => {
  await openEditEmployee();
});

deleteEmployeeButton.addEventListener("click", async () => {
  await deleteSelectedEmployee();
});

employeeModalClose.addEventListener("click", closeEmployeeModal);
employeeFormCancel.addEventListener("click", closeEmployeeModal);
employeeModal.addEventListener("click", (event) => {
  if (event.target === employeeModal) {
    closeEmployeeModal();
  }
});
employeeRole.addEventListener("change", () => {
  applyAutoManagerFromSelectedPosition();
});
employeeTeam.addEventListener("change", () => {
  if (formMode !== "create") return;
  applyAutoManagerFromSelectedPosition();
});
confirmModalClose.addEventListener("click", () => closeConfirmModal(false));
confirmModalCancel.addEventListener("click", () => closeConfirmModal(false));
confirmModalAccept.addEventListener("click", () => closeConfirmModal(true));
confirmModal.addEventListener("click", (event) => {
  if (event.target === confirmModal) {
    closeConfirmModal(false);
  }
});
employeeForm.addEventListener("submit", submitEmployeeForm);

document.querySelectorAll(".menu-item").forEach((item) => {
  item.addEventListener("click", (event) => {
    const href = item.getAttribute("href") || "";
    if (href === "#" || href.startsWith("#")) {
      event.preventDefault();
    }
  });
});

document.addEventListener("click", (event) => {
  if (event.target.closest(".file-menu")) return;
  closeFileMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeFileMenu();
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
loadOrganizationData();
hideModuleLoadingScreen();
