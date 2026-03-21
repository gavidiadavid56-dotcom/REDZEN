const moduleTabs = document.querySelector("#module-tabs");
const moduleLoadingScreen = document.querySelector("#module-loading-screen");
const approveButton = document.querySelector("#approve-button");
const newVersionButton = document.querySelector("#new-version-button");
const exportPdfButton = document.querySelector("#export-pdf-button");
const backToCatalogButton = document.querySelector("#back-to-catalog-button");
const editorForm = document.querySelector("#position-editor-form");
const editorFormMessage = document.querySelector("#editor-form-message");
const updatedAtDisplay = document.querySelector("#updated-at-display");
const competencyCatalogSelect = document.querySelector("#competency-catalog-select");
const addCompetencyButton = document.querySelector("#add-competency-button");
const selectedCompetenciesBody = document.querySelector("#selected-competencies-body");
const responsibilityActivityInput = document.querySelector("#responsibility-activity");
const responsibilityTypeInput = document.querySelector("#responsibility-type");
const responsibilityPriorityInput = document.querySelector("#responsibility-priority");
const responsibilityTimeInput = document.querySelector("#responsibility-time");
const responsibilityEvidenceInput = document.querySelector("#responsibility-evidence");
const addResponsibilityButton = document.querySelector("#add-responsibility-button");
const responsibilitiesTableBody = document.querySelector("#responsibilities-table-body");
const detailTabs = Array.from(document.querySelectorAll("[data-detail-tab]"));
const detailPanels = Array.from(document.querySelectorAll("[data-detail-panel]"));
const printCode = document.querySelector("#print-code");
const printCode2 = document.querySelector("#print-code-2");
const printName = document.querySelector("#print-name");
const printArea = document.querySelector("#print-area");
const printLevel = document.querySelector("#print-level");
const printType = document.querySelector("#print-type");
const printStatus = document.querySelector("#print-status");
const printReportsTo = document.querySelector("#print-reports-to");
const printVersion = document.querySelector("#print-version");
const printTeamSize = document.querySelector("#print-team-size");
const printUpdatedAt = document.querySelector("#print-updated-at");
const printPurpose = document.querySelector("#print-purpose");
const printFunctionsBody = document.querySelector("#print-functions-body");
const printRequirementsList = document.querySelector("#print-requirements-list");
const printCompetenciesList = document.querySelector("#print-competencies-list");
const printObservationsList = document.querySelector("#print-observations-list");
const printFooterVersion = document.querySelector("#print-footer-version");
const printFooterDate = document.querySelector("#print-footer-date");
const printFooterApprover = document.querySelector("#print-footer-approver");
const reportsToSelect = document.querySelector("#reports-to-select");

const TAB_STATE_KEY = "sd-open-module-tabs";
const CURRENT_MODULE = "edicion-puestos";
const SELECTED_POSITION_KEY = "sd-selected-position-id";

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

let editingRecord = null;
let currentMode = "create";
let activeDetailTab = "general";
let competencyCatalog = [];
let orgUsersCatalog = [];
let selectedCompetencies = [];
let selectedResponsibilities = [];
let editingResponsibilityIndex = null;

const query = new URLSearchParams(window.location.search);
const queryMode = (query.get("mode") || "create").toLowerCase();
const queryRecordId = Number(query.get("id") || "");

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

const mapRecordFromApi = (record) => ({
  id: Number(record.id),
  code: String(record.code || ""),
  name: String(record.name || ""),
  area: String(record.area || ""),
  level: String(record.level || ""),
  manager: String(record.manager || ""),
  status: String(record.status || ""),
  version: String(record.version || "v1.0"),
  teamSize: Number(record.teamSize || 0),
  updatedAt: String(record.updatedAt || ""),
  general: record.general && typeof record.general === "object" ? record.general : {},
  responsibilities: Array.isArray(record.responsibilities) ? record.responsibilities : [],
  competencies: Array.isArray(record.competencies) ? record.competencies : [],
  requirements: record.requirements && typeof record.requirements === "object" ? record.requirements : {},
  documents: Array.isArray(record.documents) ? record.documents : []
});

const fetchPositionById = async (positionId) => {
  const response = await fetchApi(`/api/positions/${positionId}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "No se pudo cargar el puesto.");
  }
  if (!data.position) {
    throw new Error("Puesto no encontrado.");
  }
  return mapRecordFromApi(data.position);
};

const setFormMessage = (message, type = "") => {
  editorFormMessage.textContent = message;
  editorFormMessage.classList.remove("error", "success");
  if (type) editorFormMessage.classList.add(type);
};

const formatDateForUi = (value) => {
  if (!value) return "Sin fecha";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(parsed);
};

const updateSummaryDate = (value) => {
  if (!updatedAtDisplay) return;
  updatedAtDisplay.textContent = formatDateForUi(value);
};

const setReportsToValue = (value) => {
  if (!reportsToSelect) return;
  const targetValue = String(value || "").trim();
  if (!targetValue) {
    reportsToSelect.value = "";
    return;
  }

  const exists = Array.from(reportsToSelect.options).some((option) => option.value === targetValue);
  if (!exists) {
    const option = document.createElement("option");
    option.value = targetValue;
    option.textContent = targetValue;
    reportsToSelect.append(option);
  }
  reportsToSelect.value = targetValue;
};

const renderReportsToCatalog = () => {
  if (!reportsToSelect) return;
  const currentValue = String(reportsToSelect.value || "").trim();
  reportsToSelect.innerHTML = '<option value="">Selecciona jefe directo</option>';

  const uniqueRoles = [...new Set(
    orgUsersCatalog
      .map((user) => String(user.role_name || "").trim())
      .filter(Boolean)
  )];

  uniqueRoles.forEach((roleName) => {
    const option = document.createElement("option");
    option.value = roleName;
    option.textContent = roleName;
    reportsToSelect.append(option);
  });

  setReportsToValue(currentValue);
};

const syncCompetenciesText = () => {
  if (!editorForm?.elements?.competenciesText) return;
  editorForm.elements.competenciesText.value = formatPipeRows(selectedCompetencies, (row) => [
    row.competency || "",
    row.type || "",
    row.level ?? "",
    row.weight ?? "",
    row.evidenceRequired ? "Si" : "No"
  ]);
};

const syncResponsibilitiesText = () => {
  if (!editorForm?.elements?.responsibilitiesText) return;
  editorForm.elements.responsibilitiesText.value = formatPipeRows(selectedResponsibilities, (row) => [
    row.activity || "",
    row.description || "",
    row.priority || "",
    row.timePct ?? "",
    row.evidence || ""
  ]);
};

const clearResponsibilityInputs = () => {
  if (!responsibilityActivityInput) return;
  responsibilityActivityInput.value = "";
  responsibilityTypeInput.value = "Estrategica";
  responsibilityPriorityInput.value = "Alta";
  responsibilityTimeInput.value = "";
  responsibilityEvidenceInput.value = "";
  editingResponsibilityIndex = null;
  if (addResponsibilityButton) addResponsibilityButton.textContent = "Agregar";
};

const renderResponsibilitiesTable = () => {
  if (!responsibilitiesTableBody) return;

  if (!selectedResponsibilities.length) {
    responsibilitiesTableBody.innerHTML = `
      <tr>
        <td colspan="7" class="competency-empty">Sin funciones registradas.</td>
      </tr>
    `;
    syncResponsibilitiesText();
    return;
  }

  responsibilitiesTableBody.innerHTML = selectedResponsibilities
    .map(
      (item, index) => `
      <tr data-resp-index="${index}">
        <td>${index + 1}</td>
        <td>${escapeHtml(item.activity || "")}</td>
        <td>${escapeHtml(item.description || "General")}</td>
        <td>${escapeHtml(item.priority || "Media")}</td>
        <td>${escapeHtml(String(item.timePct ?? 0))}%</td>
        <td>${escapeHtml(item.evidence || "")}</td>
        <td>
          <span class="responsibility-actions">
            <button type="button" class="responsibility-action" data-resp-action="edit">Editar</button>
            <button type="button" class="responsibility-action" data-resp-action="delete">Quitar</button>
          </span>
        </td>
      </tr>
    `
    )
    .join("");

  syncResponsibilitiesText();
};

const setResponsibilitiesFromRecord = (record) => {
  selectedResponsibilities = (record?.responsibilities || []).map((item) => ({
    activity: String(item.activity || "Sin actividad"),
    description: String(item.description || "General"),
    priority: String(item.priority || "Media"),
    timePct: Number(item.timePct || 0),
    evidence: String(item.evidence || "")
  }));
  clearResponsibilityInputs();
  renderResponsibilitiesTable();
};

const saveResponsibilityFromInputs = () => {
  if (!responsibilityActivityInput) return;
  const activity = String(responsibilityActivityInput.value || "").trim();
  if (!activity) {
    setFormMessage("Captura la funcion antes de agregar.", "error");
    return;
  }

  const record = {
    activity,
    description: String(responsibilityTypeInput.value || "General").trim(),
    priority: String(responsibilityPriorityInput.value || "Media").trim(),
    timePct: Math.max(0, Math.min(100, Number(responsibilityTimeInput.value || 0))),
    evidence: String(responsibilityEvidenceInput.value || "").trim()
  };

  if (editingResponsibilityIndex === null) {
    selectedResponsibilities.push(record);
  } else {
    selectedResponsibilities[editingResponsibilityIndex] = record;
  }

  clearResponsibilityInputs();
  setFormMessage("", "");
  renderResponsibilitiesTable();
};

const renderCompetencyCatalogOptions = () => {
  if (!competencyCatalogSelect) return;
  competencyCatalogSelect.innerHTML = '<option value="">Selecciona una competencia...</option>';
  competencyCatalog.forEach((item) => {
    const option = document.createElement("option");
    option.value = String(item.id);
    option.textContent = `${item.code ? `${item.code} - ` : ""}${item.name}`;
    competencyCatalogSelect.append(option);
  });
};

const renderSelectedCompetencies = () => {
  if (!selectedCompetenciesBody) return;

  if (!selectedCompetencies.length) {
    selectedCompetenciesBody.innerHTML = `
      <tr>
        <td colspan="5" class="competency-empty">Sin competencias seleccionadas.</td>
      </tr>
    `;
    syncCompetenciesText();
    return;
  }

  const isView = currentMode === "view";
  selectedCompetenciesBody.innerHTML = selectedCompetencies
    .map(
      (item) => `
        <tr data-competency-id="${String(item.catalogId)}">
          <td>${String(item.competency || "")}</td>
          <td>${String(item.type || "")}</td>
          <td><input type="number" class="competency-level-input" min="1" max="5" step="1" value="${Number(item.level) || 1}" ${
            isView ? "disabled" : ""
          }></td>
          <td><input type="number" class="competency-weight-input" min="0" max="100" step="1" value="${
            Number(item.weight) || 0
          }" ${isView ? "disabled" : ""}></td>
          <td><button type="button" class="competency-remove-button" data-remove-id="${String(item.catalogId)}" ${
            isView ? "disabled" : ""
          }>Quitar</button></td>
        </tr>
      `
    )
    .join("");

  syncCompetenciesText();
};

const setSelectedCompetenciesFromRecord = (record) => {
  selectedCompetencies = (record?.competencies || []).map((item, index) => ({
    catalogId: Number.isFinite(Number(item.id)) ? Number(item.id) : `legacy-${index}-${item.competency || "comp"}`,
    competency: String(item.competency || "Sin competencia"),
    type: String(item.type || "Blanda"),
    level: Number(item.level) || 1,
    weight: Number(item.weight) || 0,
    evidenceRequired: Boolean(item.evidenceRequired)
  }));
  renderSelectedCompetencies();
};

const loadCompetencyCatalog = async () => {
  try {
    const response = await fetchApi("/api/competencies");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudieron cargar las competencias de BD.");
    }

    competencyCatalog = Array.isArray(data.competencies)
      ? data.competencies.map((row) => ({
          id: Number(row.id),
          code: String(row.code || ""),
          name: String(row.name || ""),
          type: String(row.type || "General"),
          weight: Number(row.weight || 0)
        }))
      : [];
    renderCompetencyCatalogOptions();
  } catch {
    competencyCatalog = [];
    renderCompetencyCatalogOptions();
    setFormMessage("No se pudo cargar el catalogo de competencias de BD.", "error");
  }
};

const normalizeVersion = (value) => {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return "";
  return raw.startsWith("v") ? raw : `v${raw}`;
};

const generateCode = (name) => {
  const cleaned = String(name || "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((token) => token.slice(0, 3))
    .join("");
  const suffix = String(Date.now()).slice(-6);
  return `PST-${suffix}${cleaned ? `-${cleaned}` : ""}`;
};

const loadOrgUsersCatalog = async () => {
  try {
    const response = await fetchApi("/api/users/organization-data");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo cargar el catalogo de jefes directos.");
    }

    orgUsersCatalog = Array.isArray(data.users) ? data.users : [];
    renderReportsToCatalog();
  } catch {
    orgUsersCatalog = [];
    renderReportsToCatalog();
  }
};

const parseCommaList = (value) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const parsePipeRows = (text) =>
  String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split("|").map((chunk) => chunk.trim()));

const formatPipeRows = (rows, mapper) =>
  (rows || [])
    .map((row) => mapper(row).join(" | "))
    .join("\n");

const readTabState = () => {
  try {
    const raw = sessionStorage.getItem(TAB_STATE_KEY);
    if (!raw) return { open: [CURRENT_MODULE, "puestos"], active: CURRENT_MODULE };
    const parsed = JSON.parse(raw);
    return {
      open: Array.isArray(parsed.open) ? parsed.open : [CURRENT_MODULE, "puestos"],
      active: typeof parsed.active === "string" ? parsed.active : CURRENT_MODULE
    };
  } catch {
    return { open: [CURRENT_MODULE, "puestos"], active: CURRENT_MODULE };
  }
};

const writeTabState = (state) => {
  sessionStorage.setItem(TAB_STATE_KEY, JSON.stringify(state));
};

const ensureCurrentModuleTab = () => {
  const state = readTabState();
  if (!state.open.includes("puestos")) state.open.push("puestos");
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
    state.active = "puestos";
    if (!state.open.includes("puestos")) state.open.push("puestos");
    writeTabState(state);
    window.location.href = "./Puestos.html";
    return;
  }

  writeTabState(state);
  renderModuleTabs();
};

const selectDetailTab = (tabName) => {
  activeDetailTab = tabName;
  detailTabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.detailTab === tabName);
  });
  detailPanels.forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.detailPanel === tabName);
  });
};

const applyMode = (mode) => {
  currentMode = mode;
  const isView = mode === "view";

  Array.from(editorForm.elements).forEach((element) => {
    if (!("name" in element) || !element.name) return;
    element.disabled = isView;
  });
  if (approveButton) approveButton.disabled = isView;
  if (newVersionButton) newVersionButton.disabled = isView;
  if (competencyCatalogSelect) competencyCatalogSelect.disabled = isView;
  if (addCompetencyButton) addCompetencyButton.disabled = isView;
  renderSelectedCompetencies();
};

const writeRecordToForm = (record) => {
  editorForm.elements.name.value = record.name || "";
  editorForm.elements.manager.value = record.manager || "";
  editorForm.elements.directReports.value = (record.general?.directReports || []).join(", ");
  editorForm.elements.area.value = record.area || "";
  editorForm.elements.teamSize.value = String(record.teamSize ?? (record.general?.directReports || []).length ?? 0);
  editorForm.elements.level.value = record.level || "";
  editorForm.elements.status.value = record.status || "";
  editorForm.elements.version.value = record.version || "";
  editorForm.elements.code.value = record.code || "";
  editorForm.elements.purpose.value = record.general?.purpose || "";
  editorForm.elements.location.value = record.general?.location || "";
  editorForm.elements.jobType.value = record.general?.jobType || "";
  setReportsToValue(record.general?.reportsTo || record.manager || "");

  setResponsibilitiesFromRecord(record);
  setSelectedCompetenciesFromRecord(record);
  editorForm.elements.education.value = record.requirements?.education || "";
  editorForm.elements.experience.value = record.requirements?.experience || "";
  editorForm.elements.technicalKnowledge.value = record.requirements?.technicalKnowledge || "";
  editorForm.elements.certifications.value = record.requirements?.certifications || "";
  editorForm.elements.tools.value = record.requirements?.tools || "";
  editorForm.elements.documentsText.value = formatPipeRows(record.documents, (row) => [
    row.name || "",
    row.module || "Documentos"
  ]);
  updateSummaryDate(record.updatedAt);
};

const buildRecordFromForm = () => {
  const data = new FormData(editorForm);
  const nameInput = String(data.get("name") || "").trim();
  const managerInput = String(data.get("manager") || "").trim();
  const directReports = parseCommaList(data.get("directReports"));
  const areaInput = String(data.get("area") || "").trim();
  const rawTeamSize = Number(data.get("teamSize"));
  const levelInput = String(data.get("level") || "").trim();
  const statusInput = String(data.get("status") || "").trim();
  const versionInput = normalizeVersion(data.get("version"));
  const purpose = String(data.get("purpose") || "").trim();
  const location = String(data.get("location") || "").trim();
  const jobType = String(data.get("jobType") || "").trim();
  const reportsTo = String(data.get("reportsTo") || "").trim();
  const manager = managerInput || reportsTo || "Sin definir";
  const education = String(data.get("education") || "").trim();
  const experience = String(data.get("experience") || "").trim();
  const technicalKnowledge = String(data.get("technicalKnowledge") || "").trim();
  const certifications = String(data.get("certifications") || "").trim();
  const tools = String(data.get("tools") || "").trim();

  const name = nameInput || "Puesto sin nombre";
  const area = areaInput || "General";
  const level = levelInput || "Operativo";
  const status = statusInput || "Activo";
  const version = versionInput || "v1.0";
  const teamSize = Number.isFinite(rawTeamSize) && rawTeamSize >= 0 ? rawTeamSize : 0;

  const typedCode = String(data.get("code") || "").trim().toUpperCase();
  const code = typedCode || editingRecord?.code || generateCode(name);

  const responsibilitiesSource = selectedResponsibilities.length
    ? selectedResponsibilities
    : parsePipeRows(data.get("responsibilitiesText")).map((row) => ({
        activity: row[0] || "Sin actividad",
        description: row[1] || "",
        priority: row[2] || "Media",
        timePct: Number(row[3] || 0),
        evidence: row[4] || ""
      }));
  const responsibilities = responsibilitiesSource.map((item) => ({
    activity: item.activity || "Sin actividad",
    description: item.description || "",
    priority: item.priority || "Media",
    timePct: Number(item.timePct || 0),
    evidence: item.evidence || ""
  }));

  const competencies = selectedCompetencies.map((row) => ({
    id: Number.isFinite(Number(row.catalogId)) ? Number(row.catalogId) : null,
    competency: row.competency || "Sin competencia",
    type: row.type || "Blanda",
    level: Number(row.level || 0),
    weight: Number(row.weight || 0),
    evidenceRequired: Boolean(row.evidenceRequired)
  }));

  const documents = parsePipeRows(data.get("documentsText")).map((row) => ({
    name: row[0] || "Documento",
    module: row[1] || "Documentos"
  }));

  return {
    id: editingRecord?.id || null,
    code,
    name,
    area,
    level,
    manager,
    status,
    version,
    teamSize,
    updatedAt: new Date().toISOString(),
    general: {
      location: location || "No aplica",
      jobType: jobType || "No definido",
      reportsTo: reportsTo || manager,
      directReports,
      purpose: purpose || "Sin resumen"
    },
    responsibilities,
    competencies,
    requirements: {
      education: education || "No definido",
      experience: experience || "No definida",
      technicalKnowledge: technicalKnowledge || "No definidos",
      certifications: certifications || "No definidas",
      tools: tools || "No definidas"
    },
    documents
  };
};

const renderPrintTemplate = () => {
  if (!printCode || !editorForm) return;

  const name = String(editorForm.elements.name?.value || "").trim();
  const code = String(editorForm.elements.code?.value || "").trim().toUpperCase() || "PST-000";
  const area = String(editorForm.elements.area?.value || "").trim() || "Sin area";
  const level = String(editorForm.elements.level?.value || "").trim() || "Sin nivel";
  const jobType = String(editorForm.elements.jobType?.value || "").trim() || "Sin tipo";
  const status = String(editorForm.elements.status?.value || "").trim() || "Sin estado";
  const reportsTo = String(editorForm.elements.reportsTo?.value || editorForm.elements.manager?.value || "").trim() || "Sin dato";
  const version = normalizeVersion(editorForm.elements.version?.value || "") || "v1.0";
  const teamSize = String(editorForm.elements.teamSize?.value || "0").trim() || "0";
  const updatedAtValue = editingRecord?.updatedAt || new Date().toISOString();
  const updatedAt = formatDateForUi(updatedAtValue);
  const purpose = String(editorForm.elements.purpose?.value || "").trim() || "Sin objetivo.";

  printCode.textContent = code;
  if (printCode2) printCode2.textContent = code;
  if (printName) printName.textContent = name || "Sin puesto";
  if (printArea) printArea.textContent = area;
  if (printLevel) printLevel.textContent = level;
  if (printType) printType.textContent = jobType;
  if (printStatus) printStatus.textContent = status;
  if (printReportsTo) printReportsTo.textContent = reportsTo;
  if (printVersion) printVersion.textContent = version;
  if (printTeamSize) printTeamSize.textContent = `${teamSize} puesto(s)`;
  if (printUpdatedAt) printUpdatedAt.textContent = updatedAt;
  if (printPurpose) printPurpose.textContent = purpose;
  if (printFooterVersion) printFooterVersion.textContent = version;
  if (printFooterDate) printFooterDate.textContent = updatedAt;
  if (printFooterApprover) printFooterApprover.textContent = reportsTo;

  const responsibilitiesRows = parsePipeRows(editorForm.elements.responsibilitiesText?.value).map((row) => ({
    activity: row[0] || "Sin funcion",
    type: row[1] || "General",
    priority: row[2] || "Media",
    timePct: row[3] || "0"
  }));

  if (printFunctionsBody) {
    if (!responsibilitiesRows.length) {
      printFunctionsBody.innerHTML = `
        <tr>
          <td colspan="5">Sin funciones registradas.</td>
        </tr>
      `;
    } else {
      printFunctionsBody.innerHTML = responsibilitiesRows
        .map(
          (row, index) => `
          <tr>
            <td>${index + 1}</td>
            <td>${escapeHtml(row.activity)}</td>
            <td>${escapeHtml(row.type)}</td>
            <td>${escapeHtml(row.priority)}</td>
            <td>${escapeHtml(String(row.timePct))}%</td>
          </tr>
        `
        )
        .join("");
    }
  }

  const requirements = [
    ["Escolaridad Minima", editorForm.elements.education?.value],
    ["Experiencia Minima", editorForm.elements.experience?.value],
    ["Conocimientos Tecnicos", editorForm.elements.technicalKnowledge?.value],
    ["Certificaciones", editorForm.elements.certifications?.value],
    ["Herramientas", editorForm.elements.tools?.value]
  ].filter((entry) => String(entry[1] || "").trim());

  if (printRequirementsList) {
    if (!requirements.length) {
      printRequirementsList.innerHTML = "<li>Sin requisitos capturados.</li>";
    } else {
      printRequirementsList.innerHTML = requirements
        .map(([label, value]) => `<li><strong>${escapeHtml(label)}:</strong> ${escapeHtml(String(value).trim())}</li>`)
        .join("");
    }
  }

  if (printCompetenciesList) {
    if (!selectedCompetencies.length) {
      printCompetenciesList.innerHTML = "<li>Sin competencias capturadas.</li>";
    } else {
      printCompetenciesList.innerHTML = selectedCompetencies
        .map(
          (item) =>
            `<li>${escapeHtml(item.competency)} (${escapeHtml(item.type || "General")}) - Nivel ${escapeHtml(
              String(item.level || 0)
            )}</li>`
        )
        .join("");
    }
  }

  const observations = parsePipeRows(editorForm.elements.documentsText?.value)
    .map((row) => row[0] || "")
    .filter((value) => String(value).trim());
  if (printObservationsList) {
    if (!observations.length) {
      printObservationsList.innerHTML = "<li>Sin observaciones.</li>";
    } else {
      printObservationsList.innerHTML = observations.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
    }
  }
};

const upsertRecord = async (record) => {
  const isEdit = Boolean(record.id);
  const endpoint = isEdit ? `/api/positions/${record.id}` : "/api/positions";
  const method = isEdit ? "PATCH" : "POST";

  const response = await fetchApi(endpoint, {
    method,
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(record)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "No se pudo guardar el puesto.");
  }

  const savedId = isEdit ? record.id : Number(data.id);
  if (!savedId) {
    throw new Error("No se recibio el id del puesto guardado.");
  }

  localStorage.setItem(SELECTED_POSITION_KEY, String(savedId));
  return fetchPositionById(savedId);
};

const saveRecord = async (goBack) => {
  try {
    const record = buildRecordFromForm();
    if (approveButton) approveButton.disabled = true;
    setFormMessage("Guardando puesto...");

    const saved = await upsertRecord(record);
    editingRecord = saved;
    writeRecordToForm(saved);
    applyMode("edit");
    updateSummaryDate(saved.updatedAt);
    setFormMessage("Puesto guardado correctamente.", "success");

    if (goBack) {
      const state = readTabState();
      state.active = "puestos";
      writeTabState(state);
      window.location.href = "./Puestos.html";
      return;
    }

    const params = new URLSearchParams();
    params.set("mode", "edit");
    params.set("id", String(saved.id));
    const targetUrl = `./PuestosEdicion.html?${params.toString()}`;
    if (`${window.location.pathname}${window.location.search}` !== `${window.location.pathname}?${params.toString()}`) {
      window.history.replaceState({}, "", targetUrl);
    }
  } catch (error) {
    setFormMessage(error?.message || "No se pudo guardar el puesto.", "error");
  } finally {
    if (approveButton && currentMode !== "view") approveButton.disabled = false;
  }
};

const initializeRecord = async () => {
  if (!["create", "edit", "view"].includes(queryMode)) {
    currentMode = "create";
  } else {
    currentMode = queryMode;
  }

  if ((currentMode === "edit" || currentMode === "view") && Number.isFinite(queryRecordId) && queryRecordId > 0) {
    try {
      const found = await fetchPositionById(queryRecordId);
      editingRecord = found;
      writeRecordToForm(found);
      applyMode(currentMode);
      return;
    } catch (error) {
      setFormMessage(error?.message || "No se encontro el puesto solicitado. Se abrio en modo alta.", "error");
    }
  }

  editingRecord = null;
  editorForm.reset();
  selectedCompetencies = [];
  selectedResponsibilities = [];
  renderSelectedCompetencies();
  renderResponsibilitiesTable();
  clearResponsibilityInputs();
  editorForm.elements.teamSize.value = "0";
  editorForm.elements.status.value = "Activo";
  editorForm.elements.version.value = "v1.0";
  updateSummaryDate("");
  applyMode("create");
};

const bumpVersion = () => {
  const raw = normalizeVersion(editorForm.elements.version.value || "v1.0");
  const match = /^v(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) {
    editorForm.elements.version.value = "v1.1";
    return;
  }
  const major = Number(match[1] || 1);
  const minor = Number(match[2] || 0) + 1;
  editorForm.elements.version.value = `v${major}.${minor}`;
};

const bindEvents = () => {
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

  detailTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const tabName = tab.dataset.detailTab || "general";
      selectDetailTab(tabName);
    });
  });

  if (addCompetencyButton) {
    addCompetencyButton.addEventListener("click", () => {
      const selectedId = Number(competencyCatalogSelect?.value || "");
      if (!Number.isFinite(selectedId)) {
        setFormMessage("Selecciona una competencia del catalogo.", "error");
        return;
      }

      if (selectedCompetencies.some((item) => Number(item.catalogId) === selectedId)) {
        setFormMessage("La competencia ya fue agregada.", "error");
        return;
      }

      const catalogItem = competencyCatalog.find((item) => item.id === selectedId);
      if (!catalogItem) {
        setFormMessage("No se encontro la competencia en BD.", "error");
        return;
      }

      selectedCompetencies.push({
        catalogId: catalogItem.id,
        competency: catalogItem.name,
        type: catalogItem.type || "General",
        level: 3,
        weight: Number(catalogItem.weight) || 0,
        evidenceRequired: true
      });
      renderSelectedCompetencies();
      setFormMessage("", "");
      if (competencyCatalogSelect) competencyCatalogSelect.value = "";
    });
  }

  if (selectedCompetenciesBody) {
    selectedCompetenciesBody.addEventListener("click", (event) => {
      const removeButton = event.target.closest("[data-remove-id]");
      if (!removeButton) return;

      const removeId = removeButton.dataset.removeId;
      selectedCompetencies = selectedCompetencies.filter((item) => String(item.catalogId) !== String(removeId));
      renderSelectedCompetencies();
    });

    selectedCompetenciesBody.addEventListener("input", (event) => {
      const row = event.target.closest("tr[data-competency-id]");
      if (!row) return;
      const rowId = row.dataset.competencyId;
      const item = selectedCompetencies.find((entry) => String(entry.catalogId) === String(rowId));
      if (!item) return;

      if (event.target.classList.contains("competency-level-input")) {
        item.level = Math.max(1, Math.min(5, Number(event.target.value) || 1));
      }
      if (event.target.classList.contains("competency-weight-input")) {
        item.weight = Math.max(0, Math.min(100, Number(event.target.value) || 0));
      }
      syncCompetenciesText();
    });
  }

  if (addResponsibilityButton) {
    addResponsibilityButton.addEventListener("click", () => {
      saveResponsibilityFromInputs();
    });
  }

  if (responsibilitiesTableBody) {
    responsibilitiesTableBody.addEventListener("click", (event) => {
      const button = event.target.closest("[data-resp-action]");
      if (!button) return;
      const row = button.closest("tr[data-resp-index]");
      if (!row) return;
      const rowIndex = Number(row.dataset.respIndex);
      if (!Number.isFinite(rowIndex)) return;

      if (button.dataset.respAction === "delete") {
        selectedResponsibilities.splice(rowIndex, 1);
        if (editingResponsibilityIndex === rowIndex) {
          clearResponsibilityInputs();
        }
        renderResponsibilitiesTable();
        return;
      }

      const target = selectedResponsibilities[rowIndex];
      if (!target) return;
      responsibilityActivityInput.value = target.activity || "";
      responsibilityTypeInput.value = target.description || "Estrategica";
      responsibilityPriorityInput.value = target.priority || "Media";
      responsibilityTimeInput.value = String(target.timePct ?? 0);
      responsibilityEvidenceInput.value = target.evidence || "";
      editingResponsibilityIndex = rowIndex;
      addResponsibilityButton.textContent = "Actualizar";
    });
  }

  if (backToCatalogButton) {
    backToCatalogButton.addEventListener("click", () => {
      const state = readTabState();
      state.active = "puestos";
      writeTabState(state);
      window.location.href = "./Puestos.html";
    });
  }

  if (approveButton) {
    approveButton.addEventListener("click", () => {
      editorForm.elements.status.value = "Activo";
      void saveRecord(true);
    });
  }

  if (newVersionButton) {
    newVersionButton.addEventListener("click", () => {
      bumpVersion();
      setFormMessage("Version incrementada. Guarda para aplicar cambios.", "success");
    });
  }

  if (exportPdfButton) {
    exportPdfButton.addEventListener("click", () => {
      renderPrintTemplate();
      window.print();
    });
  }

  window.addEventListener("beforeprint", () => {
    renderPrintTemplate();
  });

  editorForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (approveButton && !approveButton.disabled) {
      approveButton.click();
      return;
    }
    void saveRecord(true);
  });
};

const hideModuleLoadingScreen = () => {
  if (!moduleLoadingScreen) return;
  window.requestAnimationFrame(() => {
    moduleLoadingScreen.classList.add("is-hidden");
  });
};

const init = async () => {
  await loadCompetencyCatalog();
  await loadOrgUsersCatalog();
  renderModuleTabs();
  bindEvents();
  await initializeRecord();
  renderResponsibilitiesTable();
  clearResponsibilityInputs();
  selectDetailTab(activeDetailTab);
  hideModuleLoadingScreen();
};

void init();
