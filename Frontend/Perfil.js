const moduleTabs = document.querySelector('#module-tabs');
const moduleLoadingScreen = document.querySelector('#module-loading-screen');
const profileName = document.querySelector('#profile-name');
const profileEmail = document.querySelector('#profile-email');
const profileStatus = document.querySelector('#profile-status');
const profilePermissions = document.querySelector('#profile-permissions');
const profileSwitch = document.querySelector('#profile-switch');
const profileLogout = document.querySelector('#profile-logout');

const TAB_STATE_KEY = 'sd-open-module-tabs';
const CURRENT_MODULE = 'perfil';
const MODULES = {
  organizacion: { href: './Org.html', label: 'Organizacion', icon: './icons/icon-organizacion.png' },
  competencias: { href: './Competencias.html', label: 'Competencias', icon: './icons/icon-competencias.png' },
  puestos: { href: './Puestos.html', label: 'Puestos', icon: './icons/icon-team.png' },
  'edicion-puestos': { href: './PuestosEdicion.html', label: 'Edicion de puestos', icon: './icons/icon-team.png' },
  asignaciones: { href: './Asignaciones.html', label: 'Asignaciones', icon: './icons/icon-asignaciones.png' },
  evaluaciones: { href: './Evaluaciones.html', label: 'Evaluaciones', icon: './icons/icon-evaluaciones.png' },
  permisos: { href: './Permisos.html', label: 'Permisos', icon: './icons/permisos.png' },
  reportes: { href: './Reportes.html', label: 'Reportes', icon: './icons/icon-reportes.png' },
  e360: { href: './E360.html', label: 'E360', icon: './icons/icon-evaluaciones.png' },
  cuestionario: { href: './Cuestionario.html', label: 'Cuestionario', icon: './icons/icon-documentos.png' },
  perfil: { href: './Perfil.html', label: 'Perfil', icon: './icons/icon-team.png' }
};

const readTabState = () => {
  try {
    const raw = sessionStorage.getItem(TAB_STATE_KEY);
    if (!raw) return { open: [CURRENT_MODULE], active: CURRENT_MODULE };
    const parsed = JSON.parse(raw);
    return {
      open: Array.isArray(parsed.open) ? parsed.open : [CURRENT_MODULE],
      active: typeof parsed.active === 'string' ? parsed.active : CURRENT_MODULE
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
      if (!module) return '';
      const activeClass = moduleName === state.active ? 'active' : '';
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
    .join('');
};

const navigateTo = (moduleName) => {
  const module = MODULES[moduleName];
  if (!module) return;
  const state = readTabState();
  state.active = moduleName;
  writeTabState(state);
  window.location.href = module.href;
};

const closeTab = (moduleName) => {
  const state = readTabState();
  const index = state.open.indexOf(moduleName);
  if (index === -1) return;
  state.open.splice(index, 1);
  if (!state.open.length) {
    state.active = 'home';
    writeTabState(state);
    window.location.href = './home.html';
    return;
  }
  if (moduleName === CURRENT_MODULE) {
    const next = state.open[index - 1] || state.open[index] || 'home';
    state.active = next;
    writeTabState(state);
    if (next === 'home') {
      window.location.href = './home.html';
      return;
    }
    window.location.href = MODULES[next].href;
    return;
  }
  writeTabState(state);
  renderModuleTabs();
};

const hideModuleLoadingScreen = () => {
  if (!moduleLoadingScreen) return;
  window.requestAnimationFrame(() => {
    moduleLoadingScreen.classList.add('is-hidden');
  });
};

const toStatusLabel = (value) => {
  const normalized = String(value || '').toLowerCase();
  if (normalized === 'active') return 'Activo';
  if (normalized === 'inactive') return 'Inactivo';
  if (normalized === 'pending') return 'Pendiente';
  if (normalized === 'blocked') return 'Bloqueado';
  return value || '--';
};

const navigateTop = (url) => {
  try {
    if (window.top) {
      window.top.location.href = url;
      return;
    }
  } catch {
    // noop
  }
  window.location.href = url;
};

const logoutAndRedirect = async (switchAccount = false) => {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  } catch {
    // noop
  }
  navigateTop(switchAccount ? '/login.html?switch=1' : '/login.html');
};

const loadProfile = async () => {
  const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || 'No autenticado.');
  }

  const user = data.user || {};
  profileName.textContent = String(user.full_name || '--');
  profileEmail.textContent = String(user.email || '--');
  profileStatus.textContent = toStatusLabel(user.status);
  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  profilePermissions.textContent = permissions.length ? permissions.join(', ') : 'Sin permisos asignados';
};

moduleTabs.addEventListener('click', (event) => {
  const closeTarget = event.target.closest('[data-close-module]');
  if (closeTarget) {
    event.stopPropagation();
    closeTab(closeTarget.dataset.closeModule || '');
    return;
  }
  const tab = event.target.closest('[data-tab-module]');
  if (!tab) return;
  navigateTo(tab.dataset.tabModule || CURRENT_MODULE);
});

profileSwitch.addEventListener('click', () => {
  void logoutAndRedirect(true);
});

profileLogout.addEventListener('click', () => {
  void logoutAndRedirect(false);
});

const init = async () => {
  renderModuleTabs();
  try {
    await loadProfile();
  } catch {
    navigateTop('/login.html');
    return;
  }
  hideModuleLoadingScreen();
};

init();
