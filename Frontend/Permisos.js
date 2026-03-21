const moduleTabs = document.querySelector("#module-tabs");
const moduleLoadingScreen = document.querySelector("#module-loading-screen");
const fileMenuButton = document.querySelector("#file-menu-button");
const fileMenuPanel = document.querySelector("#file-menu-panel");
const userStatusFilter = document.querySelector("#user-status-filter");
const permissionModuleFilter = document.querySelector("#permission-module-filter");
const globalSearch = document.querySelector("#global-search");
const usersTableBody = document.querySelector("#users-table-body");
const permissionsTableBody = document.querySelector("#permissions-table-body");
const usersCount = document.querySelector("#users-count");
const permissionsCount = document.querySelector("#permissions-count");
const selectedUserLabel = document.querySelector("#selected-user-label");
const assignPermissionButton = document.querySelector("#assign-permission-button");
const assignAllPermissionsButton = document.querySelector("#assign-all-permissions-button");
const newPermissionButton = document.querySelector("#new-permission-button");
const searchPermissionsButton = document.querySelector("#search-permissions-button");

const TAB_STATE_KEY = "sd-open-module-tabs";
const CURRENT_MODULE = "permisos";
const MODULES = {
  organizacion: { href: "./Org.html", label: "Organizacion", icon: "./icons/icon-organizacion.png" },
  competencias: { href: "./Competencias.html", label: "Competencias", icon: "./icons/icon-competencias.png" },
  puestos: { href: "./Puestos.html", label: "Puestos", icon: "./icons/icon-team.png" },
  "edicion-puestos": { href: "./PuestosEdicion.html", label: "Edicion de puestos", icon: "./icons/icon-team.png" },
  asignaciones: { href: "./Asignaciones.html", label: "Asignaciones", icon: "./icons/icon-asignaciones.png" },
  evaluaciones: { href: "./Evaluaciones.html", label: "Evaluaciones", icon: "./icons/icon-evaluaciones.png" },
  permisos: { href: "./Permisos.html", label: "Permisos", icon: "./icons/permisos.png" },
  reportes: { href: "./Reportes.html", label: "Reportes", icon: "./icons/icon-reportes.png" },
  e360: { href: "./E360.html", label: "E360", icon: "./icons/icon-evaluaciones.png" },
  cuestionario: { href: "./Cuestionario.html", label: "Cuestionario", icon: "./icons/icon-documentos.png" },
  perfil: { href: "./Perfil.html", label: "Perfil", icon: "./icons/icon-team.png" }
};

let users = [];
let permissions = [];
let selectedUserId = null;
let selectedPermissionId = null;
const expandedUserIds = new Set();

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const normalizeStatus = (value) => String(value || "").trim().toLowerCase();

const inferPermissionModule = (permKey) => {
  const normalized = String(permKey || "").toLowerCase();
  if (normalized.includes("org")) return "Organizacion";
  if (normalized.includes("compet")) return "Competencias";
  if (normalized.includes("eval")) return "Evaluaciones";
  if (normalized.includes("puesto")) return "Puestos";
  if (normalized.includes("assign") || normalized.includes("asign")) return "Asignaciones";
  if (normalized.includes("user") || normalized.includes("role")) return "Usuarios";
  return "General";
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
    window.location.href = nextModule === "home" ? "./home.html" : MODULES[nextModule].href;
    return;
  }

  writeTabState(state);
  renderModuleTabs();
};

const hideModuleLoadingScreen = () => {
  window.requestAnimationFrame(() => {
    moduleLoadingScreen.classList.add("is-hidden");
  });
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

const populatePermissionModuleFilter = () => {
  const currentValue = permissionModuleFilter.value;
  const modules = [...new Set(permissions.map((row) => row.moduleName))].sort((a, b) => a.localeCompare(b, "es"));
  permissionModuleFilter.innerHTML = '<option value="">Modulo permiso</option>';
  modules.forEach((moduleName) => {
    const option = document.createElement("option");
    option.value = moduleName;
    option.textContent = moduleName;
    permissionModuleFilter.append(option);
  });
  permissionModuleFilter.value = modules.includes(currentValue) ? currentValue : "";
};

const getFilteredUsers = () => {
  const search = globalSearch.value.trim().toLowerCase();
  return users.filter((user) => {
    if (userStatusFilter.value && normalizeStatus(user.status) !== userStatusFilter.value) return false;
    if (!search) return true;
    return [user.user_code, user.full_name, user.role_name, user.team_name]
      .join(" ")
      .toLowerCase()
      .includes(search);
  });
};

const getFilteredPermissions = () => {
  const search = globalSearch.value.trim().toLowerCase();
  return permissions.filter((permission) => {
    if (permissionModuleFilter.value && permission.moduleName !== permissionModuleFilter.value) return false;
    if (!search) return true;
    return [permission.perm_key, permission.description, permission.moduleName]
      .join(" ")
      .toLowerCase()
      .includes(search);
  });
};

const getSelectedPermission = () =>
  permissions.find((permission) => Number(permission.id) === Number(selectedPermissionId)) || null;

const getPermissionByKey = (permissionKey) =>
  permissions.find((permission) => String(permission.perm_key) === String(permissionKey)) || null;

const updateSelectedUserLabel = () => {
  const target = users.find((user) => Number(user.id) === Number(selectedUserId));
  selectedUserLabel.textContent = target ? target.full_name : "Ninguno";
};

const toggleUserExpanded = (userId) => {
  if (expandedUserIds.has(userId)) {
    expandedUserIds.delete(userId);
  } else {
    expandedUserIds.add(userId);
  }
  renderUsers();
};

const selectUser = (userId) => {
  selectedUserId = Number(userId);
  updateSelectedUserLabel();
  renderUsers();
};

const selectPermission = (permissionId) => {
  selectedPermissionId = Number(permissionId);
  renderPermissions();
};

const removeUserPermission = async (userId, permissionKey) => {
  const permission = getPermissionByKey(permissionKey);
  if (!permission) {
    window.alert("No se encontro el permiso a eliminar.");
    return;
  }

  try {
    const response = await fetch(`/api/users/${userId}/permissions/${permission.id}`, {
      method: "DELETE"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo eliminar el permiso.");
    }

    expandedUserIds.add(Number(userId));
    await loadData();
  } catch (error) {
    window.alert(error?.message || "No se pudo eliminar el permiso.");
  }
};

const renderUsers = () => {
  const rows = getFilteredUsers();
  if (!rows.length) {
    usersTableBody.innerHTML = '<tr><td colspan="6" class="table-state">No hay usuarios para mostrar.</td></tr>';
    usersCount.textContent = "0";
    selectedUserLabel.textContent = "Ninguno";
    return;
  }

  usersTableBody.innerHTML = rows
    .map((user) => {
      const status = normalizeStatus(user.status);
      const statusClass =
        status === "inactive" || status === "blocked"
          ? `user-status-chip is-${status}`
          : status === "pending"
            ? "user-status-chip is-pending"
            : "user-status-chip";
      const selectedClass = Number(user.id) === selectedUserId ? "is-selected" : "";
      const isExpanded = expandedUserIds.has(Number(user.id));
      const permissionsMarkup = user.permissions.length
        ? user.permissions
            .map(
              (permissionKey) =>
                `<div class="user-permission-item">
                  <span class="user-permission-chip">${escapeHtml(permissionKey)}</span>
                  <button
                    type="button"
                    class="user-permission-remove"
                    data-remove-user-permission="${user.id}"
                    data-permission-key="${escapeHtml(permissionKey)}"
                    aria-label="Eliminar permiso ${escapeHtml(permissionKey)}"
                  >
                    <img src="./icons/icon-org-borrar.png" alt="" aria-hidden="true" />
                  </button>
                </div>`
            )
            .join("")
        : '<span class="user-permissions-empty">Sin permisos asignados.</span>';
      return `
        <tr data-user-id="${user.id}" class="${selectedClass}">
          <td>
            <div class="user-id-cell">
              <button
                type="button"
                class="expand-user-button"
                data-toggle-user="${user.id}"
                aria-expanded="${isExpanded ? "true" : "false"}"
                aria-label="${isExpanded ? "Ocultar permisos" : "Mostrar permisos"}"
              >
                ${isExpanded ? "-" : "+"}
              </button>
              <span>${escapeHtml(user.user_code)}</span>
            </div>
          </td>
          <td>${escapeHtml(user.user_code)}</td>
          <td>${escapeHtml(user.full_name)}</td>
          <td>${escapeHtml(user.role_name)}</td>
          <td>${escapeHtml(user.team_name)}</td>
          <td><span class="${statusClass}">${escapeHtml(user.status_label)}</span></td>
        </tr>
        <tr class="user-permissions-row ${isExpanded ? "" : "hidden"}" data-user-permissions-row="${user.id}">
          <td colspan="6">
            <div class="user-permissions-panel">
              <strong>Permisos actuales</strong>
              <div class="user-permissions-list">${permissionsMarkup}</div>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  usersTableBody.querySelectorAll("tr[data-user-id]").forEach((row) => {
    row.addEventListener("click", () => {
      selectUser(row.dataset.userId);
    });
  });

  usersTableBody.querySelectorAll("[data-toggle-user]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleUserExpanded(Number(button.dataset.toggleUser));
    });
  });

  usersTableBody.querySelectorAll("[data-remove-user-permission]").forEach((button) => {
    button.addEventListener("click", async (event) => {
      event.stopPropagation();
      button.disabled = true;
      await removeUserPermission(
        Number(button.dataset.removeUserPermission),
        button.dataset.permissionKey || ""
      );
      button.disabled = false;
    });
  });

  usersCount.textContent = String(rows.length);
  updateSelectedUserLabel();
};

const renderPermissions = () => {
  const rows = getFilteredPermissions();
  if (!rows.length) {
    permissionsTableBody.innerHTML = '<tr><td colspan="3" class="table-state">No hay permisos para mostrar.</td></tr>';
    permissionsCount.textContent = "0";
    return;
  }

  permissionsTableBody.innerHTML = rows
    .map((permission) => `
      <tr data-permission-id="${permission.id}" class="${Number(permission.id) === selectedPermissionId ? "is-selected" : ""}">
        <td>${escapeHtml(permission.perm_key)}</td>
        <td>${escapeHtml(permission.description)}</td>
        <td><span class="permission-module-chip">${escapeHtml(permission.moduleName)}</span></td>
      </tr>
    `)
    .join("");

  permissionsTableBody.querySelectorAll("tr[data-permission-id]").forEach((row) => {
    row.addEventListener("click", () => {
      selectPermission(row.dataset.permissionId);
    });
  });

  permissionsCount.textContent = String(rows.length);
};

const loadData = async () => {
  const [usersResponse, permissionsResponse] = await Promise.all([
    fetch("/api/users"),
    fetch("/api/roles/permissions")
  ]);

  const usersData = await usersResponse.json().catch(() => ({}));
  const permissionsData = await permissionsResponse.json().catch(() => ({}));

  if (!usersResponse.ok) {
    throw new Error(usersData.message || "No se pudieron cargar los usuarios.");
  }
  if (!permissionsResponse.ok) {
    throw new Error(permissionsData.message || "No se pudieron cargar los permisos.");
  }

  users = (Array.isArray(usersData.users) ? usersData.users : []).map((row) => ({
    id: Number(row.id),
    user_code: `u-${String(Number(row.id) || 0).padStart(3, "0")}`,
    full_name: String(row.full_name || "Sin nombre"),
    role_name: String(row.role_name || "Sin puesto"),
    team_name: String(row.team_name || "Sin area"),
    status: String(row.status || "pending"),
    permissions: String(row.permissions || "")
      .split(",")
      .map((permission) => permission.trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "es")),
    status_label:
      normalizeStatus(row.status) === "active"
        ? "Activo"
        : normalizeStatus(row.status) === "inactive"
          ? "Inactivo"
          : normalizeStatus(row.status) === "blocked"
            ? "Bloqueado"
            : "Pendiente"
  }));

  permissions = (Array.isArray(permissionsData.permissions) ? permissionsData.permissions : []).map((row) => ({
    id: Number(row.id),
    perm_key: String(row.perm_key || ""),
    description: String(row.description || "Sin descripcion"),
    moduleName: inferPermissionModule(row.perm_key)
  }));

  populatePermissionModuleFilter();
  renderUsers();
  renderPermissions();
};

fileMenuButton.addEventListener("click", (event) => {
  event.stopPropagation();
  toggleFileMenu();
});

document.addEventListener("click", (event) => {
  if (event.target.closest(".file-menu")) return;
  closeFileMenu();
});

fileMenuPanel.addEventListener("click", async (event) => {
  const item = event.target.closest("[data-file-action]");
  if (!item) return;
  const action = item.dataset.fileAction;
  closeFileMenu();
  if (action === "refresh") {
    await loadData();
    return;
  }
});

[userStatusFilter, permissionModuleFilter].forEach((control) => {
  control.addEventListener("change", () => {
    renderUsers();
    renderPermissions();
  });
});

globalSearch.addEventListener("input", () => {
  renderUsers();
  renderPermissions();
});

searchPermissionsButton.addEventListener("click", () => {
  renderUsers();
  renderPermissions();
});

assignPermissionButton.addEventListener("click", async () => {
  if (!selectedUserId) {
    window.alert("Selecciona un usuario.");
    return;
  }

  const selectedPermission = getSelectedPermission();
  if (!selectedPermission) {
    window.alert("Selecciona un permiso.");
    return;
  }

  assignPermissionButton.disabled = true;
  try {
    const response = await fetch(`/api/users/${selectedUserId}/permissions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ permission_id: selectedPermission.id })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo asignar el permiso.");
    }

    expandedUserIds.add(Number(selectedUserId));
    await loadData();
  } catch (error) {
    window.alert(error?.message || "No se pudo asignar el permiso.");
  } finally {
    assignPermissionButton.disabled = false;
  }
});

assignAllPermissionsButton.addEventListener("click", async () => {
  if (!selectedUserId) {
    window.alert("Selecciona un usuario.");
    return;
  }

  assignAllPermissionsButton.disabled = true;
  try {
    const response = await fetch(`/api/users/${selectedUserId}/permissions/all`, {
      method: "POST"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudieron asignar todos los permisos.");
    }

    expandedUserIds.add(Number(selectedUserId));
    await loadData();
  } catch (error) {
    window.alert(error?.message || "No se pudieron asignar todos los permisos.");
  } finally {
    assignAllPermissionsButton.disabled = false;
  }
});

newPermissionButton.addEventListener("click", () => {
  window.alert("La alta de permisos del sistema se conectara despues de que definas el flujo.");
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

const init = async () => {
  renderModuleTabs();
  try {
    await loadData();
  } catch (error) {
    usersTableBody.innerHTML = `<tr><td colspan="6" class="table-state">${escapeHtml(error?.message || "No se pudieron cargar los usuarios.")}</td></tr>`;
    permissionsTableBody.innerHTML = `<tr><td colspan="3" class="table-state">${escapeHtml(error?.message || "No se pudieron cargar los permisos.")}</td></tr>`;
  } finally {
    hideModuleLoadingScreen();
  }
};

init();
