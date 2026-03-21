const pageShell = document.querySelector(".page-shell");
const sidebarToggle = document.querySelector("#sidebar-toggle");
const sidebarLogo = document.querySelector(".sidebar-logo");
const moduleFrame = document.querySelector("#module-frame");
const menuItems = Array.from(document.querySelectorAll(".menu-item"));
const moduleLinks = Array.from(document.querySelectorAll("[data-module-link]"));
const TAB_STATE_KEY = "sd-open-module-tabs";
const SIDEBAR_STATE_KEY = "sd-sidebar-collapsed";
const MODULE_PERMISSIONS = {
  organizacion: "organizacion.ver",
  competencias: "competencias.ver",
  puestos: "puestos.ver",
  "edicion-puestos": "puestos.ver",
  evaluaciones: "evaluaciones.ver",
  permisos: "permisos.ver"
};

// Evita renderizar el shell principal dentro del iframe de modulos.
if (window.self !== window.top) {
  window.location.replace("./home.html");
}

const setSidebarCollapsed = (collapsed) => {
  if (!pageShell || !sidebarToggle) return;

  pageShell.classList.toggle("sidebar-collapsed", collapsed);
  sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
  sidebarToggle.setAttribute(
    "aria-label",
    collapsed ? "Expandir menu lateral" : "Colapsar menu lateral"
  );

  try {
    localStorage.setItem(SIDEBAR_STATE_KEY, JSON.stringify(collapsed));
  } catch {}
};

const readSidebarState = () => {
  try {
    return JSON.parse(localStorage.getItem(SIDEBAR_STATE_KEY) || "false") === true;
  } catch {
    return false;
  }
};

const setActiveItem = (moduleName) => {
  menuItems.forEach((item) => {
    item.classList.toggle("active", item.dataset.moduleName === moduleName);
  });
};

const readTabState = () => {
  try {
    const raw = sessionStorage.getItem(TAB_STATE_KEY);
    if (!raw) return { open: [], active: "home" };
    const parsed = JSON.parse(raw);
    return {
      open: Array.isArray(parsed.open) ? parsed.open : [],
      active: typeof parsed.active === "string" ? parsed.active : "home"
    };
  } catch {
    return { open: [], active: "home" };
  }
};

const writeTabState = (state) => {
  sessionStorage.setItem(TAB_STATE_KEY, JSON.stringify(state));
};

const clearOpenTabs = () => {
  const clearedState = { open: [], active: "home" };
  writeTabState(clearedState);
  try {
    moduleFrame?.contentWindow?.sessionStorage.setItem(TAB_STATE_KEY, JSON.stringify(clearedState));
  } catch {}
};

const resolveModuleName = (path) => {
  const normalized = path.toLowerCase();
  if (normalized.endsWith("/org.html")) return "organizacion";
  if (normalized.endsWith("/competencias.html")) return "competencias";
  if (normalized.endsWith("/puestos.html")) return "puestos";
  if (normalized.endsWith("/puestosedicion.html")) return "edicion-puestos";
  if (normalized.endsWith("/asignaciones.html")) return "asignaciones";
  if (normalized.endsWith("/evaluaciones.html")) return "evaluaciones";
  if (normalized.endsWith("/permisos.html")) return "permisos";
  if (normalized.endsWith("/reportes.html")) return "reportes";
  if (normalized.endsWith("/e360.html")) return "e360";
  if (normalized.endsWith("/cuestionario.html")) return "cuestionario";
  if (normalized.endsWith("/perfil.html")) return "perfil";
  return "home";
};

const applyModuleVisibility = async () => {
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (!response.ok) return;
    const data = await response.json().catch(() => ({}));
    const permissions = Array.isArray(data?.user?.permissions) ? data.user.permissions : [];

    moduleLinks.forEach((link) => {
      const moduleName = link.dataset.moduleName || "";
      const requiredPermission = MODULE_PERMISSIONS[moduleName];
      if (!requiredPermission) return;
      const allowed = permissions.includes(requiredPermission);
      link.style.display = allowed ? "" : "none";
      if (!allowed) {
        link.setAttribute("aria-hidden", "true");
        link.setAttribute("tabindex", "-1");
      } else {
        link.removeAttribute("aria-hidden");
        link.removeAttribute("tabindex");
      }
    });
  } catch {
    // noop
  }
};

moduleLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    const href = link.getAttribute("href");
    if (!href) return;
    const moduleName = link.dataset.moduleName || "home";
    if (moduleName !== "home") {
      const state = readTabState();
      if (!state.open.includes(moduleName)) {
        state.open.push(moduleName);
      }
      state.active = moduleName;
      writeTabState(state);
    } else {
      clearOpenTabs();
    }
    moduleFrame.src = href;
    setActiveItem(moduleName);
  });
});

menuItems
  .filter((item) => !item.hasAttribute("data-module-link"))
  .forEach((item) => {
    item.addEventListener("click", (event) => {
      event.preventDefault();
      setActiveItem(item.dataset.moduleName || "");
    });
  });

moduleFrame.addEventListener("load", () => {
  try {
    const currentPath = new URL(moduleFrame.contentWindow.location.href).pathname;
    const moduleName = resolveModuleName(currentPath);
    if (moduleName === "home") {
      const state = readTabState();
      state.active = "home";
      writeTabState(state);
    }
    setActiveItem(moduleName);
  } catch {
    setActiveItem("home");
  }
});

if (sidebarToggle) {
  setSidebarCollapsed(readSidebarState());
  sidebarToggle.addEventListener("click", () => {
    const collapsed = !pageShell.classList.contains("sidebar-collapsed");
    setSidebarCollapsed(collapsed);
  });
}

if (sidebarLogo) {
  sidebarLogo.addEventListener("click", (event) => {
    event.preventDefault();
    clearOpenTabs();
    moduleFrame.src = "./home.html";
    setActiveItem("home");
  });
}

setActiveItem("home");
void applyModuleVisibility();
