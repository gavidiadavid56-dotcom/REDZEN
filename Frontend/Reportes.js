const moduleTabs = document.querySelector("#module-tabs");
const moduleLoadingScreen = document.querySelector("#module-loading-screen");
const fileMenuButton = document.querySelector("#file-menu-button");
const fileMenuPanel = document.querySelector("#file-menu-panel");
const exportButton = document.querySelector("#export-button");
const printButton = document.querySelector("#print-button");
const refreshButton = document.querySelector("#refresh-button");
const cycleFilter = document.querySelector("#cycle-filter");
const areaFilter = document.querySelector("#area-filter");
const positionFilter = document.querySelector("#position-filter");
const userFilter = document.querySelector("#user-filter");
const statusFilter = document.querySelector("#status-filter");
const reportSearch = document.querySelector("#report-search");

const userAvatar = document.querySelector("#user-avatar");
const selectedUserName = document.querySelector("#selected-user-name");
const selectedPosition = document.querySelector("#selected-position");
const selectedArea = document.querySelector("#selected-area");
const generalAverageScore = document.querySelector("#general-average-score");
const miniLegend = document.querySelector("#mini-legend");
const miniScoreTableBody = document.querySelector("#mini-score-table-body");
const radarSvg = document.querySelector("#radar-svg");
const areaBars = document.querySelector("#area-bars");
const competencyBars = document.querySelector("#competency-bars");
const detailTableBody = document.querySelector("#detail-table-body");
let selectedReportId = null;
let reports = [];
let reportMeta = {
  cycles: [],
  areas: [],
  positions: [],
  users: [],
  statuses: []
};

const TAB_STATE_KEY = "sd-open-module-tabs";
const CURRENT_MODULE = "reportes";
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

const SERIES = [
  { key: "auto", label: "Autoevaluacion", color: "#5d8fd8" },
  { key: "manager", label: "Jefe", color: "#ef4056" },
  { key: "peer", label: "Pares", color: "#f49b39" },
  { key: "subordinate", label: "Subordinados", color: "#4da65f" },
  { key: "average", label: "Media 360", color: "#101010" }
];

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const average = (values) => {
  const valid = values.map(Number).filter((value) => Number.isFinite(value) && value > 0);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : 0;
};

const withAverages = (record) => ({
  ...record,
  competencies: record.competencies.map((item) => ({
    ...item,
    average: average([item.auto, item.manager, item.peer, item.subordinate])
  }))
});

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
      return `
        <button class="org-module-tab ${moduleName === state.active ? "active" : ""}" type="button" data-tab-module="${moduleName}">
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

const navigateToModule = (moduleName) => {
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

const closeFileMenu = () => {
  fileMenuPanel.classList.add("hidden");
  fileMenuButton.setAttribute("aria-expanded", "false");
};

const toggleFileMenu = () => {
  const isHidden = fileMenuPanel.classList.contains("hidden");
  fileMenuPanel.classList.toggle("hidden", !isHidden);
  fileMenuButton.setAttribute("aria-expanded", String(isHidden));
};

const uniqueSorted = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

const fillSelect = (select, values, placeholder) => {
  const currentValue = select.value;
  select.innerHTML = `<option value="">${placeholder}</option>`;
  uniqueSorted(values).forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
  select.value = values.includes(currentValue) ? currentValue : "";
};

const getFilteredReports = () => {
  const search = reportSearch.value.trim().toLowerCase();
  return reports.filter((record) => {
    if (cycleFilter.value && record.cycle !== cycleFilter.value) return false;
    if (areaFilter.value && record.area !== areaFilter.value) return false;
    if (positionFilter.value && record.position !== positionFilter.value) return false;
    if (userFilter.value && record.user !== userFilter.value) return false;
    if (statusFilter.value && record.status !== statusFilter.value) return false;
    if (!search) return true;
    return [record.user, record.position, record.area, record.id]
      .join(" ")
      .toLowerCase()
      .includes(search);
  });
};

const getReportSummaryRow = (record) => {
  const data = withAverages(record);
  return {
    ...data,
    autoAvg: average(data.competencies.map((item) => item.auto)),
    managerAvg: average(data.competencies.map((item) => item.manager)),
    peerAvg: average(data.competencies.map((item) => item.peer)),
    subordinateAvg: average(data.competencies.map((item) => item.subordinate)),
    average360: average(data.competencies.map((item) => item.average))
  };
};

const getAreaAverages = () =>
  reports.map(withAverages)
    .reduce((acc, record) => {
      const current = acc.get(record.area) || [];
      current.push(average(record.competencies.map((item) => item.average)));
      acc.set(record.area, current);
      return acc;
    }, new Map());

const formatScore = (value) => (value ? Number(value).toFixed(2).replace(/\.00$/, "") : "--");

const renderMiniLegend = (record) => {
  const rows = SERIES.slice(0, 4).map((series) => ({
    ...series,
    value: average(record.competencies.map((item) => item[series.key]))
  }));

  miniLegend.innerHTML = rows
    .map(
      (row) => `
        <div class="mini-legend-item">
          <span class="mini-legend-label">
            <span class="mini-legend-swatch" style="background:${row.color};"></span>
            <span>${row.label}</span>
          </span>
          <strong>${formatScore(row.value)}</strong>
        </div>
      `
    )
    .join("");
};

const renderMiniScoreTable = (records) => {
  const rows = records.map(getReportSummaryRow);
  miniScoreTableBody.innerHTML = rows.length
    ? rows
    .map(
      (row) => `
        <tr data-report-id="${escapeHtml(row.id)}" class="${row.id === selectedReportId ? "is-selected" : ""}">
          <td>${escapeHtml(row.user)}</td>
          <td>${formatScore(row.autoAvg)}</td>
          <td>${formatScore(row.managerAvg)}</td>
          <td>${formatScore(row.peerAvg)}</td>
          <td>${formatScore(row.subordinateAvg)}</td>
          <td>${formatScore(row.average360)}</td>
        </tr>
      `
    )
    .join("")
    : '<tr><td colspan="6" class="table-state">No hay usuarios para mostrar.</td></tr>';

  miniScoreTableBody.querySelectorAll("tr[data-report-id]").forEach((row) => {
    row.addEventListener("click", () => {
      selectedReportId = row.dataset.reportId || null;
      renderReport();
    });
  });
};

const renderBars = (container, rows, colorResolver) => {
  const max = Math.max(5, ...rows.map((row) => row.value));
  container.innerHTML = rows
    .map(
      (row, index) => `
        <div class="hbar-item">
          <div class="hbar-label">${escapeHtml(row.label)}</div>
          <div class="hbar-track">
            <div class="hbar-fill" style="width:${(row.value / max) * 100}%;background:${colorResolver(index, row)};"></div>
          </div>
          <div class="hbar-value">${formatScore(row.value)}</div>
        </div>
      `
    )
    .join("");
};

const polarPoint = (centerX, centerY, radius, angle) => ({
  x: centerX + Math.cos(angle) * radius,
  y: centerY + Math.sin(angle) * radius
});

const drawRadar = (record) => {
  const labels = record.competencies.map((item) => item.name);
  const centerX = 260;
  const centerY = 180;
  const radius = 126;
  const rings = 5;
  const angleStep = (Math.PI * 2) / labels.length;
  const startAngle = -Math.PI / 2;

  const ringPolygons = Array.from({ length: rings }, (_, ringIndex) => {
    const ratio = (ringIndex + 1) / rings;
    const points = labels.map((_, index) => {
      const point = polarPoint(centerX, centerY, radius * ratio, startAngle + index * angleStep);
      return `${point.x},${point.y}`;
    });
    return `<polygon class="radar-grid" points="${points.join(" ")}"></polygon>`;
  }).join("");

  const axes = labels
    .map((label, index) => {
      const outer = polarPoint(centerX, centerY, radius, startAngle + index * angleStep);
      const text = polarPoint(centerX, centerY, radius + 28, startAngle + index * angleStep);
      return `
        <line class="radar-axis" x1="${centerX}" y1="${centerY}" x2="${outer.x}" y2="${outer.y}"></line>
        <text class="radar-label" x="${text.x}" y="${text.y}" text-anchor="middle">${escapeHtml(label)}</text>
      `;
    })
    .join("");

  const ringLabels = [1, 2, 3, 4, 5]
    .map((value, index) => `<text class="radar-ring-label" x="${centerX + 8}" y="${centerY - (radius / rings) * (index + 1) + 4}">${value}</text>`)
    .join("");

  const seriesMarkup = SERIES.map((series) => {
    const points = record.competencies.map((item, index) => {
      const score = series.key === "average" ? item.average : item[series.key];
      const point = polarPoint(centerX, centerY, (radius * score) / 5, startAngle + index * angleStep);
      return point;
    });
    return `
      <polygon class="radar-series" points="${points.map((point) => `${point.x},${point.y}`).join(" ")}" style="stroke:${series.color};"></polygon>
      ${points
        .map(
          (point) =>
            `<circle class="radar-dot" cx="${point.x}" cy="${point.y}" r="4.5" style="fill:${series.color};stroke:${series.color};"></circle>`
        )
        .join("")}
    `;
  }).join("");

  radarSvg.innerHTML = `${ringPolygons}${axes}${ringLabels}${seriesMarkup}`;
};

const renderDetailTable = (record) => {
  detailTableBody.innerHTML = record.competencies
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td>${formatScore(item.auto)}</td>
          <td>${formatScore(item.manager)}</td>
          <td>${formatScore(item.peer)}</td>
          <td>${formatScore(item.subordinate)}</td>
          <td>${formatScore(item.average)}</td>
        </tr>
      `
    )
    .join("");
};

const renderReport = () => {
  const filtered = getFilteredReports();
  const summaries = filtered.map(getReportSummaryRow);
  if (!selectedReportId || !summaries.some((item) => item.id === selectedReportId)) {
    selectedReportId = summaries[0]?.id || reports[0]?.id || null;
  }
  if (!selectedReportId) {
    miniScoreTableBody.innerHTML = '<tr><td colspan="6" class="table-state">No hay datos para mostrar.</td></tr>';
    detailTableBody.innerHTML = '<tr><td colspan="6" class="table-state">No hay detalle disponible.</td></tr>';
    userAvatar.textContent = "--";
    selectedUserName.textContent = "Sin resultados";
    selectedPosition.textContent = "--";
    selectedArea.textContent = "--";
    generalAverageScore.textContent = "--";
    miniLegend.innerHTML = "";
    radarSvg.innerHTML = "";
    areaBars.innerHTML = '<div class="table-state">No hay datos para mostrar.</div>';
    competencyBars.innerHTML = '<div class="table-state">No hay datos para mostrar.</div>';
    return;
  }
  const current = summaries.find((item) => item.id === selectedReportId) || getReportSummaryRow(reports[0]);
  const initials = current.user
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase();

  userAvatar.textContent = initials;
  selectedUserName.textContent = current.user;
  selectedPosition.textContent = current.position;
  selectedArea.textContent = current.area;
  generalAverageScore.textContent = formatScore(current.average360);

  renderMiniScoreTable(filtered);
  renderMiniLegend(current);
  drawRadar(current);
  renderDetailTable(current);

  renderBars(
    areaBars,
    [...getAreaAverages().entries()].map(([label, values], index) => ({
      label,
      value: average(values),
      color: SERIES[index % 4].color
    })),
    (_, row) => row.color
  );

  renderBars(
    competencyBars,
    current.competencies.map((item, index) => ({
      label: item.name,
      value: item.average,
      color: SERIES[index % 4].color
    })),
    (_, row) => row.color
  );
};

const exportCsv = () => {
  const rows = getFilteredReports().map(withAverages);
  const csv = [
    ["ID", "Ciclo", "Area", "Puesto", "Usuario", "Estado"].join(","),
    ...rows.map((row) =>
      [row.id, row.cycle, row.area, row.position, row.user, row.status]
        .map((value) => `"${String(value).replaceAll('"', '""')}"`)
        .join(",")
    )
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "reportes-evaluacion-360.csv";
  link.click();
  URL.revokeObjectURL(url);
};

const populateFilters = () => {
  fillSelect(cycleFilter, reportMeta.cycles, "Ciclo");
  fillSelect(areaFilter, reportMeta.areas, "Area");
  fillSelect(positionFilter, reportMeta.positions, "Puesto");
  fillSelect(userFilter, reportMeta.users, "Usuario");
  fillSelect(statusFilter, reportMeta.statuses, "Estado");
};

const loadReports = async () => {
  const response = await fetch("/api/reportes/evaluacion360", { credentials: "same-origin" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "No se pudieron cargar los reportes.");
  }

  reports = (Array.isArray(data.reports) ? data.reports : []).map((report) => ({
    id: String(report.id || ""),
    cycle: String(report.cycle || ""),
    area: String(report.area || "Sin area"),
    position: String(report.position || "Sin puesto"),
    user: String(report.user || "Sin nombre"),
    status: String(report.status || "Pendiente"),
    competencies: Array.isArray(report.competencies)
      ? report.competencies.map((item) => ({
          name: String(item.name || "Competencia"),
          auto: Number(item.auto || 0),
          manager: Number(item.manager || 0),
          peer: Number(item.peer || 0),
          subordinate: Number(item.subordinate || 0),
          average: Number(item.average || 0)
        }))
      : []
  }));

  reportMeta = {
    cycles: Array.isArray(data.meta?.cycles) ? data.meta.cycles.map(String) : [],
    areas: Array.isArray(data.meta?.areas) ? data.meta.areas.map(String) : [],
    positions: Array.isArray(data.meta?.positions) ? data.meta.positions.map(String) : [],
    users: Array.isArray(data.meta?.users) ? data.meta.users.map(String) : [],
    statuses: Array.isArray(data.meta?.statuses) ? data.meta.statuses.map(String) : []
  };
};

const hideModuleLoadingScreen = () => {
  window.requestAnimationFrame(() => {
    moduleLoadingScreen.classList.add("is-hidden");
  });
};

const init = async () => {
  renderModuleTabs();
  try {
    await loadReports();
    populateFilters();
    renderReport();
  } catch (error) {
    miniScoreTableBody.innerHTML = `<tr><td colspan="6" class="table-state">${escapeHtml(error?.message || "No se pudieron cargar los reportes.")}</td></tr>`;
    detailTableBody.innerHTML = `<tr><td colspan="6" class="table-state">${escapeHtml(error?.message || "No se pudieron cargar los reportes.")}</td></tr>`;
  } finally {
    hideModuleLoadingScreen();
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
  const item = event.target.closest("[data-file-action]");
  if (!item) return;
  const action = item.dataset.fileAction;
  closeFileMenu();
  if (action === "refresh") renderReport();
  if (action === "export") exportCsv();
  if (action === "print") window.print();
});

[cycleFilter, areaFilter, positionFilter, userFilter, statusFilter].forEach((control) => {
  control.addEventListener("change", renderReport);
});
reportSearch.addEventListener("input", renderReport);
refreshButton.addEventListener("click", renderReport);
exportButton.addEventListener("click", exportCsv);
printButton.addEventListener("click", () => window.print());

moduleTabs.addEventListener("click", (event) => {
  const closeTarget = event.target.closest("[data-close-module]");
  if (closeTarget) {
    event.stopPropagation();
    handleModuleTabClose(closeTarget.dataset.closeModule || "");
    return;
  }
  const tab = event.target.closest("[data-tab-module]");
  if (!tab) return;
  navigateToModule(tab.dataset.tabModule || CURRENT_MODULE);
});

void init();
