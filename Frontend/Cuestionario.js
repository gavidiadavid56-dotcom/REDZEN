const tableBody = document.querySelector("#questions-table-body");
const competencyFilter = document.querySelector("#competency-filter");
const statusFilter = document.querySelector("#status-filter");
const questionSearch = document.querySelector("#question-search");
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
const newQuestionButton = document.querySelector("#new-question-button");
const editQuestionButton = document.querySelector("#edit-question-button");
const deleteQuestionButton = document.querySelector("#delete-question-button");
const refreshButton = document.querySelector("#refresh-button");
const questionModal = document.querySelector("#question-modal");
const questionModalClose = document.querySelector("#question-modal-close");
const questionModalTitle = document.querySelector("#question-modal-title");
const questionForm = document.querySelector("#question-form");
const questionFormCancel = document.querySelector("#question-form-cancel");
const questionFormMessage = document.querySelector("#question-form-message");
const questionFormSubmit = document.querySelector("#question-form-submit");
const questionCompetencySelect = document.querySelector("#question-competency-select");

const pageSize = Number.MAX_SAFE_INTEGER;
let questions = [];
let competencies = [];
let selectedQuestionId = null;
let editingQuestionId = null;
let currentPage = 1;
let filtersEnabled = false;
let formMode = "create";

const TAB_STATE_KEY = "sd-open-module-tabs";
const E360_ACTIVE_EVALUATION_KEY = "sd-e360-active-evaluation";
const CURRENT_MODULE = "cuestionario";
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
  if (!state.open.includes(CURRENT_MODULE)) state.open.push(CURRENT_MODULE);
  state.active = CURRENT_MODULE;
  writeTabState(state);
  return state;
};

const hideModuleLoadingScreen = () => {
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
  if (moduleName === "e360") {
    const evaluationId = Number(sessionStorage.getItem(E360_ACTIVE_EVALUATION_KEY) || 0);
    window.location.href = evaluationId ? `${module.href}?evaluation_id=${evaluationId}` : module.href;
    return;
  }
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
    const nextModule = state.open[index - 1] || state.open[index] || "evaluaciones";
    state.active = nextModule;
    writeTabState(state);
    handleModuleTabNavigation(nextModule);
    return;
  }

  writeTabState(state);
  renderModuleTabs();
};

const fillSelect = (select, items, getter) => {
  const firstOption = select.querySelector("option");
  select.innerHTML = "";
  if (firstOption) select.append(firstOption);
  items.forEach((item) => {
    const option = document.createElement("option");
    option.value = getter(item).value;
    option.textContent = getter(item).label;
    select.append(option);
  });
};

const setFormMessage = (message, type = "") => {
  questionFormMessage.textContent = message;
  questionFormMessage.classList.remove("error", "success");
  if (type) questionFormMessage.classList.add(type);
};

const setTableState = (message) => {
  tableBody.innerHTML = `
    <tr>
      <td colspan="4" class="table-state">${escapeHtml(message)}</td>
    </tr>
  `;
};

const updateSelectionControls = () => {
  const hasSelection = Boolean(questions.find((row) => row.id === selectedQuestionId));
  editQuestionButton.disabled = !hasSelection;
  deleteQuestionButton.disabled = !hasSelection;
  fileMenuPanel.querySelector("[data-file-action='edit']").disabled = !hasSelection;
  fileMenuPanel.querySelector("[data-file-action='delete']").disabled = !hasSelection;
};

const getFilteredRows = () => {
  const search = questionSearch.value.trim().toLowerCase();
  return questions.filter((row) => {
    if (competencyFilter.value && String(row.competency_id) !== competencyFilter.value) return false;
    if (statusFilter.value && String(Number(row.active)) !== statusFilter.value) return false;
    if (!search) return true;
    return `${row.competency_name} ${row.prompt}`.toLowerCase().includes(search);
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

const renderTable = () => {
  const filtered = getFilteredRows();
  if (!filtered.length) {
    setTableState("No hay preguntas para mostrar.");
    resultsCount.textContent = "0-0 de 0";
    updatePagination(0);
    updateSelectionControls();
    return;
  }

  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, filtered.length);
  const rows = filtered.slice(start, end);

  tableBody.innerHTML = rows
    .map((row) => `
      <tr data-record-id="${row.id}" class="${row.id === selectedQuestionId ? "is-selected" : ""}">
        <td>${escapeHtml(row.competency_name)}</td>
        <td>${escapeHtml(row.prompt)}</td>
        <td>${escapeHtml(row.skill_type === "soft" ? "Blanda" : "Dura")}</td>
        <td>${Number(row.active) === 1 ? "Activa" : "Inactiva"}</td>
      </tr>
    `)
    .join("");

  tableBody.querySelectorAll("tr[data-record-id]").forEach((row) => {
    row.addEventListener("click", () => {
      selectedQuestionId = Number(row.dataset.recordId);
      renderTable();
    });
  });

  resultsCount.textContent = `${start + 1}-${end} de ${filtered.length}`;
  updatePagination(filtered.length);
  updateSelectionControls();
};

const resetFilters = () => {
  competencyFilter.value = "";
  statusFilter.value = "";
  questionSearch.value = "";
};

const setFiltersEnabled = (enabled) => {
  filtersEnabled = enabled;
  filtersRow.classList.toggle("is-disabled", !enabled);
  toggleFiltersButton.classList.toggle("is-active", enabled);
  [competencyFilter, statusFilter, questionSearch, searchButton].forEach((control) => {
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

const loadCompetencies = async () => {
  const response = await fetch("/api/performance360/competencies");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "No se pudieron cargar las competencias.");
  }
  competencies = Array.isArray(data.competencies) ? data.competencies : [];
  fillSelect(competencyFilter, competencies, (item) => ({
    value: String(item.id),
    label: `${String(item.name || "")} (${item.skill_type === "soft" ? "Blanda" : "Dura"})`
  }));
  fillSelect(questionCompetencySelect, competencies, (item) => ({
    value: String(item.id),
    label: `${String(item.name || "")} (${item.skill_type === "soft" ? "Blanda" : "Dura"})`
  }));
};

const loadQuestions = async () => {
  setTableState("Cargando preguntas...");
  const response = await fetch("/api/performance360/questions");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "No se pudieron cargar las preguntas.");
  }
  questions = Array.isArray(data.questions) ? data.questions : [];
  if (selectedQuestionId && !questions.some((row) => row.id === selectedQuestionId)) {
    selectedQuestionId = null;
  }
  renderTable();
};

const openModal = (questionId = null) => {
  formMode = questionId ? "edit" : "create";
  editingQuestionId = questionId ? Number(questionId) : null;
  questionForm.reset();
  setFormMessage("");

  if (editingQuestionId) {
    const record = questions.find((row) => row.id === editingQuestionId);
    if (!record) return;
    questionModalTitle.textContent = "Editar Pregunta";
    questionFormSubmit.textContent = "Actualizar";
    questionForm.elements.competency_id.value = String(record.competency_id);
    questionForm.elements.prompt.value = String(record.prompt || "");
    questionForm.elements.active.value = String(Number(record.active) === 1 ? 1 : 0);
  } else {
    questionModalTitle.textContent = "Nueva Pregunta";
    questionFormSubmit.textContent = "Guardar";
    questionForm.elements.active.value = "1";
  }

  questionModal.classList.remove("hidden");
  questionModal.setAttribute("aria-hidden", "false");
};

const closeModal = () => {
  questionModal.classList.add("hidden");
  questionModal.setAttribute("aria-hidden", "true");
  editingQuestionId = null;
  formMode = "create";
  questionForm.reset();
  setFormMessage("");
};

const submitForm = async (event) => {
  event.preventDefault();
  questionFormSubmit.disabled = true;
  setFormMessage(formMode === "edit" ? "Actualizando pregunta..." : "Guardando pregunta...");

  try {
    const formData = new FormData(questionForm);
    const payload = {
      competency_id: Number(formData.get("competency_id")),
      prompt: String(formData.get("prompt") || "").trim(),
      active: String(formData.get("active")) === "1"
    };

    const response = await fetch(
      formMode === "edit" && editingQuestionId
        ? `/api/performance360/questions/${editingQuestionId}`
        : "/api/performance360/questions",
      {
        method: formMode === "edit" && editingQuestionId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo guardar la pregunta.");
    }

    setFormMessage("Pregunta guardada correctamente.", "success");
    await loadQuestions();
    setTimeout(closeModal, 250);
  } catch (error) {
    setFormMessage(error?.message || "No se pudo guardar la pregunta.", "error");
  } finally {
    questionFormSubmit.disabled = false;
  }
};

const deleteQuestion = async () => {
  const record = questions.find((row) => row.id === selectedQuestionId);
  if (!record) return;
  const confirmed = window.confirm(`Se eliminara la pregunta seleccionada. Esta accion no se puede deshacer.`);
  if (!confirmed) return;

  const response = await fetch(`/api/performance360/questions/${record.id}`, { method: "DELETE" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    window.alert(data.message || "No se pudo eliminar la pregunta.");
    return;
  }
  selectedQuestionId = null;
  await loadQuestions();
};

const goToE360 = () => {
  const state = readTabState();
  if (!state.open.includes("e360")) state.open.push("e360");
  state.active = "e360";
  writeTabState(state);
  const evaluationId = Number(sessionStorage.getItem(E360_ACTIVE_EVALUATION_KEY) || 0);
  window.location.href = evaluationId ? `./E360.html?evaluation_id=${evaluationId}` : "./E360.html";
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
  if (!item || item.disabled) return;
  const action = item.dataset.fileAction;
  closeFileMenu();

  if (action === "insert") openModal();
  if (action === "edit" && selectedQuestionId) openModal(selectedQuestionId);
  if (action === "delete" && selectedQuestionId) void deleteQuestion();
  if (action === "refresh") void loadQuestions();
  if (action === "filter") setFiltersEnabled(!filtersEnabled);
  if (action === "back-e360") goToE360();
});

toggleFiltersButton.addEventListener("click", () => {
  setFiltersEnabled(!filtersEnabled);
});

[competencyFilter, statusFilter].forEach((control) => control.addEventListener("change", resetPageAndRender));
questionSearch.addEventListener("input", resetPageAndRender);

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
    const totalPages = Math.max(1, Math.ceil(getFilteredRows().length / pageSize));
    currentPage = Math.min(totalPages, currentPage + 1);
    renderTable();
  });
}

newQuestionButton.addEventListener("click", () => openModal());
editQuestionButton.addEventListener("click", () => {
  if (selectedQuestionId) openModal(selectedQuestionId);
});
deleteQuestionButton.addEventListener("click", () => {
  if (selectedQuestionId) void deleteQuestion();
});
refreshButton.addEventListener("click", () => void loadQuestions());
questionModalClose.addEventListener("click", closeModal);
questionFormCancel.addEventListener("click", closeModal);
questionModal.addEventListener("click", (event) => {
  if (event.target === questionModal) closeModal();
});
questionForm.addEventListener("submit", submitForm);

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

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeFileMenu();
    closeModal();
  }
});

const init = async () => {
  renderModuleTabs();
  setFiltersEnabled(false);
  try {
    await loadCompetencies();
    await loadQuestions();
  } catch (error) {
    setTableState(error?.message || "No se pudieron cargar las preguntas.");
  } finally {
    hideModuleLoadingScreen();
  }
};

init();
