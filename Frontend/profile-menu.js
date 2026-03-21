(() => {
  const TAB_STATE_KEY = 'sd-open-module-tabs';
  const topbars = Array.from(document.querySelectorAll('.org-topbar, .home-topbar'));
  if (!topbars.length) return;

  const MODULE_PATHS = {
    organizacion: './Org.html',
    competencias: './Competencias.html',
    puestos: './Puestos.html',
    'edicion-puestos': './PuestosEdicion.html',
    asignaciones: './Asignaciones.html',
    evaluaciones: './Evaluaciones.html',
    permisos: './Permisos.html',
    reportes: './Reportes.html',
    e360: './E360.html',
    cuestionario: './Cuestionario.html',
    perfil: './Perfil.html'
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

  const resolveCurrentModule = () => {
    const path = window.location.pathname.toLowerCase();
    if (path.endsWith('/org.html')) return 'organizacion';
    if (path.endsWith('/competencias.html')) return 'competencias';
    if (path.endsWith('/puestos.html')) return 'puestos';
    if (path.endsWith('/puestosedicion.html')) return 'edicion-puestos';
    if (path.endsWith('/asignaciones.html')) return 'asignaciones';
    if (path.endsWith('/evaluaciones.html')) return 'evaluaciones';
    if (path.endsWith('/permisos.html')) return 'permisos';
    if (path.endsWith('/reportes.html')) return 'reportes';
    if (path.endsWith('/e360.html')) return 'e360';
    if (path.endsWith('/cuestionario.html')) return 'cuestionario';
    if (path.endsWith('/perfil.html')) return 'perfil';
    return 'home';
  };

  const readTabState = () => {
    try {
      const raw = sessionStorage.getItem(TAB_STATE_KEY);
      if (!raw) return { open: [], active: 'home' };
      const parsed = JSON.parse(raw);
      return {
        open: Array.isArray(parsed.open) ? parsed.open : [],
        active: typeof parsed.active === 'string' ? parsed.active : 'home'
      };
    } catch {
      return { open: [], active: 'home' };
    }
  };

  const writeTabState = (state) => {
    try {
      sessionStorage.setItem(TAB_STATE_KEY, JSON.stringify(state));
    } catch {
      // noop
    }
  };

  const closeAllOpenTabs = () => {
    writeTabState({ open: [], active: 'home' });
    window.location.href = './home.html';
  };

  const closeCurrentTab = () => {
    const currentModule = resolveCurrentModule();
    const state = readTabState();
    const index = state.open.indexOf(currentModule);

    if (index === -1) {
      closeAllOpenTabs();
      return;
    }

    state.open.splice(index, 1);
    if (!state.open.length) {
      writeTabState({ open: [], active: 'home' });
      window.location.href = './home.html';
      return;
    }

    const nextModule = state.open[index - 1] || state.open[index] || 'home';
    state.active = nextModule;
    writeTabState(state);
    window.location.href = MODULE_PATHS[nextModule] || './home.html';
  };

  const closeOtherTabs = () => {
    const currentModule = resolveCurrentModule();
    if (currentModule === 'home') {
      closeAllOpenTabs();
      return;
    }

    writeTabState({ open: [currentModule], active: currentModule });
    window.location.reload();
  };

  if (!document.querySelector('#profile-menu-runtime-styles')) {
    const style = document.createElement('style');
    style.id = 'profile-menu-runtime-styles';
    style.textContent = `
      .profile-menu { position: relative; }
      .page-title-close-menu { position: relative; }
      .profile-menu-button {
        overflow: hidden;
        border: 0;
        background: transparent;
      }
      .profile-menu-button img { width: 26px; height: 26px; object-fit: contain; }
      .profile-menu-panel,
      .page-title-close-panel {
        position: absolute;
        top: calc(100% + 8px);
        min-width: 170px;
        display: grid;
        gap: 4px;
        padding: 8px;
        border: 1px solid rgba(211, 211, 215, 0.9);
        background: rgba(255, 255, 255, 0.98);
        box-shadow: 0 14px 28px rgba(21, 18, 31, 0.14);
      }
      .profile-menu-panel {
        right: 0;
        z-index: 8;
      }
      .page-title-close-panel {
        right: -8px;
        z-index: 9;
      }
      .profile-menu-panel.hidden,
      .page-title-close-panel.hidden { display: none; }
      .profile-menu-item,
      .page-title-close-item {
        min-height: 34px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: #26262a;
        text-align: left;
        font: inherit;
        font-size: 0.92rem;
        padding: 8px 10px;
        cursor: pointer;
      }
      .profile-menu-item:hover,
      .page-title-close-item:hover { background: rgba(21, 109, 123, 0.12); }
    `;
    document.head.append(style);
  }

  const closeAllMenus = () => {
    document.querySelectorAll('.profile-menu-panel, .page-title-close-panel').forEach((panel) => {
      panel.classList.add('hidden');
    });
    document.querySelectorAll('.profile-menu-button, .page-title-close-all').forEach((button) => {
      button.setAttribute('aria-expanded', 'false');
    });
  };

  document.querySelectorAll('.org-page-title').forEach((titleBar) => {
    if (titleBar.querySelector('.page-title-close-all')) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'page-title-close-menu';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'page-title-close-all';
    button.setAttribute('aria-label', 'Opciones para cerrar pestanas');
    button.setAttribute('title', 'Opciones para cerrar pestanas');
    button.setAttribute('aria-haspopup', 'true');
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<img src="./icons/closeB.png" alt="" aria-hidden="true" />';

    const panel = document.createElement('div');
    panel.className = 'page-title-close-panel hidden';
    panel.innerHTML = `
      <button class="page-title-close-item" type="button" data-close-action="current">Cerrar</button>
      <button class="page-title-close-item" type="button" data-close-action="others">Cerrar otros</button>
      <button class="page-title-close-item" type="button" data-close-action="all">Cerrar todos</button>
    `;

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const isHidden = panel.classList.contains('hidden');
      closeAllMenus();
      panel.classList.toggle('hidden', !isHidden);
      button.setAttribute('aria-expanded', String(isHidden));
    });

    panel.addEventListener('click', (event) => {
      const actionButton = event.target.closest('[data-close-action]');
      if (!actionButton) return;

      const action = actionButton.dataset.closeAction;
      closeAllMenus();

      if (action === 'current') {
        closeCurrentTab();
        return;
      }
      if (action === 'others') {
        closeOtherTabs();
        return;
      }
      closeAllOpenTabs();
    });

    wrapper.append(button, panel);
    titleBar.append(wrapper);
  });

  const handleAction = async (action) => {
    if (action === 'profile') {
      window.location.href = './Perfil.html';
      return;
    }

    if (action === 'switch-account' || action === 'logout') {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin'
        });
      } catch {
        // noop
      }
      const query = action === 'switch-account' ? '?switch=1' : '';
      navigateTop(`/login.html${query}`);
    }
  };

  topbars.forEach((topbar) => {
    if (topbar.querySelector('.profile-menu')) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'profile-menu';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'topbar-button profile-menu-button';
    button.setAttribute('aria-label', 'Perfil');
    button.setAttribute('aria-haspopup', 'true');
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<img src="./icons/icon-bell.png" alt="" aria-hidden="true" />';

    const panel = document.createElement('div');
    panel.className = 'profile-menu-panel hidden';
    panel.innerHTML = `
      <button class="profile-menu-item" type="button" data-profile-action="profile">Perfil</button>
      <button class="profile-menu-item" type="button" data-profile-action="switch-account">Cambiar cuenta</button>
      <button class="profile-menu-item" type="button" data-profile-action="logout">Cerrar sesion</button>
    `;

    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const isHidden = panel.classList.contains('hidden');
      closeAllMenus();
      panel.classList.toggle('hidden', !isHidden);
      button.setAttribute('aria-expanded', String(isHidden));
    });

    panel.addEventListener('click', (event) => {
      const actionButton = event.target.closest('[data-profile-action]');
      if (!actionButton) return;
      const action = actionButton.dataset.profileAction;
      closeAllMenus();
      void handleAction(action);
    });

    wrapper.append(button, panel);
    topbar.append(wrapper);
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('.profile-menu') || event.target.closest('.page-title-close-menu')) return;
    closeAllMenus();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAllMenus();
  });
})();
