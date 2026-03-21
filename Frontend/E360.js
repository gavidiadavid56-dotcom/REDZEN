const moduleTabs = document.querySelector("#module-tabs");
const moduleLoadingScreen = document.querySelector("#module-loading-screen");
const filtersRow = document.querySelector("#filters-row");
const toggleFiltersButton = document.querySelector("#toggle-filters-button");
const competencyFilter = document.querySelector("#competency-filter");
const questionStatusFilter = document.querySelector("#question-status-filter");
const questionSearch = document.querySelector("#question-search");
const questionnaireBody = document.querySelector("#questionnaire-body");
const overallCommentInput = document.querySelector("#overall-comment");
const saveMessage = document.querySelector("#save-message");
const saveButton = document.querySelector("#save-e360-button");
const refreshButton = document.querySelector("#refresh-e360-button");
const backButton = document.querySelector("#back-to-evaluations-button");
const evaluatedName = document.querySelector("#evaluated-name");
const evaluatedRole = document.querySelector("#evaluated-role");
const evaluatorName = document.querySelector("#evaluator-name");
const evaluationRelationship = document.querySelector("#evaluation-relationship");
const evaluationPeriod = document.querySelector("#evaluation-period");
const evaluationCreatedAt = document.querySelector("#evaluation-created-at");
const evaluationStatus = document.querySelector("#evaluation-status");

const totalQuestions = document.querySelector("#total-questions");
const answeredQuestions = document.querySelector("#answered-questions");
const pendingQuestions = document.querySelector("#pending-questions");
const averageScore = document.querySelector("#average-score");

const TAB_STATE_KEY = "sd-open-module-tabs";
const E360_ACTIVE_EVALUATION_KEY = "sd-e360-active-evaluation";
const CURRENT_MODULE = "e360";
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

const RELATIONSHIP_LABELS = {
  self: "Autoevaluacion",
  manager: "Jefe",
  peer: "Par",
  subordinate: "Subordinado"
};

const readActiveEvaluationId = () => {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = Number(params.get("evaluation_id") || 0);
  if (fromQuery) {
    sessionStorage.setItem(E360_ACTIVE_EVALUATION_KEY, String(fromQuery));
    return fromQuery;
  }

  const fromSession = Number(sessionStorage.getItem(E360_ACTIVE_EVALUATION_KEY) || 0);
  return fromSession || 0;
};

let evaluationId = readActiveEvaluationId();
let evaluationRecord = null;
let questions = [];
let answers = new Map();
let filtersVisible = false;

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

const navigateToModule = (moduleName) => {
  const module = MODULES[moduleName];
  if (!module) return;
  const state = readTabState();
  state.active = moduleName;
  writeTabState(state);

  if (moduleName === "e360" && evaluationId) {
    window.location.href = `${module.href}?evaluation_id=${evaluationId}`;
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
    navigateToModule(nextModule);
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

const formatDateTime = (value) => {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
};

const normalizeRelationship = (value) =>
  RELATIONSHIP_LABELS[String(value || "").trim().toLowerCase()] || "Sin definir";

const resolveEvaluationStatus = () => {
  const answered = Array.from(answers.values()).filter((item) => Number(item.score) >= 1).length;
  if (!answered) return "Pendiente";
  if (answered < questions.length) return "En Proceso";
  return "Finalizada";
};

const setSaveMessage = (message, isError = false) => {
  saveMessage.textContent = message;
  saveMessage.style.color = isError ? "var(--danger)" : "var(--muted)";
};

const setTableState = (message) => {
  questionnaireBody.innerHTML = `
    <tr>
      <td colspan="8" class="table-state">${escapeHtml(message)}</td>
    </tr>
  `;
};

const syncFiltersVisibility = () => {
  if (!filtersRow || !toggleFiltersButton) return;
  filtersRow.classList.toggle("hidden", !filtersVisible);
  toggleFiltersButton.setAttribute("aria-pressed", String(filtersVisible));
  toggleFiltersButton.classList.toggle("is-active", filtersVisible);
};

const populateSummary = () => {
  if (!evaluationRecord) {
    evaluatedName.textContent = "--";
    evaluatedRole.textContent = "--";
    evaluatorName.textContent = "--";
    evaluationRelationship.textContent = "--";
    evaluationPeriod.textContent = "--";
    evaluationCreatedAt.textContent = "--";
    evaluationStatus.textContent = "--";
    return;
  }

  evaluatedName.textContent = String(evaluationRecord.evaluated_employee_name || "Sin colaborador");
  evaluatedRole.textContent = `ID evaluacion: ${String(evaluationRecord.id || "--")}`;
  evaluatorName.textContent = String(
    evaluationRecord.evaluator_employee_name || evaluationRecord.evaluator_name || "Sin evaluador"
  );
  evaluationRelationship.textContent = normalizeRelationship(evaluationRecord.evaluator_relationship);
  evaluationPeriod.textContent = String(evaluationRecord.period_label || "--");
  evaluationCreatedAt.textContent = `Inicio: ${formatDateTime(evaluationRecord.created_at)}`;
  evaluationStatus.textContent = resolveEvaluationStatus();
};

const populateCompetencyFilter = () => {
  const currentValue = competencyFilter.value;
  const names = [...new Set(questions.map((question) => question.competencyName))];
  competencyFilter.innerHTML = '<option value="">Competencia</option>';
  names.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    competencyFilter.append(option);
  });
  competencyFilter.value = names.includes(currentValue) ? currentValue : "";
};

const updateStats = () => {
  const total = questions.length;
  const answered = Array.from(answers.values()).filter((item) => Number(item.score) >= 1).length;
  const pending = Math.max(0, total - answered);
  const answeredScores = Array.from(answers.values())
    .map((item) => Number(item.score))
    .filter((score) => score >= 1 && score <= 5);
  const average =
    answeredScores.length > 0
      ? (answeredScores.reduce((sum, score) => sum + score, 0) / answeredScores.length).toFixed(2)
      : "--";

  totalQuestions.textContent = String(total);
  answeredQuestions.textContent = String(answered);
  pendingQuestions.textContent = String(pending);
  averageScore.textContent = average;
  evaluationStatus.textContent = resolveEvaluationStatus();
};

const getVisibleQuestions = () => {
  const selectedCompetency = competencyFilter.value;
  const selectedStatus = questionStatusFilter.value;
  const search = questionSearch.value.trim().toLowerCase();

  return questions.filter((question) => {
    const answer = answers.get(question.id) || { score: 0, comment: "" };
    if (selectedCompetency && question.competencyName !== selectedCompetency) return false;
    if (selectedStatus === "answered" && !(Number(answer.score) >= 1)) return false;
    if (selectedStatus === "pending" && Number(answer.score) >= 1) return false;
    if (!search) return true;
    return `${question.competencyName} ${question.prompt}`.toLowerCase().includes(search);
  });
};

const renderQuestions = () => {
  const visibleQuestions = getVisibleQuestions();
  if (!visibleQuestions.length) {
    setTableState("No hay preguntas para los filtros seleccionados.");
    updateStats();
    return;
  }

  questionnaireBody.innerHTML = visibleQuestions
    .map((question) => {
      const answer = answers.get(question.id) || { score: 0, comment: "" };
      const answeredClass = Number(answer.score) >= 1 ? "is-answered" : "";
      const ratingCells = [1, 2, 3, 4, 5]
        .map(
          (score) => `
            <td>
              <label class="e360-rating">
                <input
                  type="radio"
                  name="score-${question.id}"
                  value="${score}"
                  data-question-id="${question.id}"
                  ${Number(answer.score) === score ? "checked" : ""}
                />
              </label>
            </td>
          `
        )
        .join("");

      return `
        <tr class="e360-question-row ${answeredClass}" data-question-row="${question.id}">
          <td>${question.order}</td>
          <td>${escapeHtml(question.prompt)}</td>
          <td>
            <button class="e360-row-link" type="button" data-open-questionnaire="${question.id}" aria-label="Ir a cuestionario">
              <img src="./icons/icon-documentos.png" alt="" aria-hidden="true" />
            </button>
          </td>
          ${ratingCells}
        </tr>
      `;
    })
    .join("");

  updateStats();
};

const applyEvaluationData = (payload) => {
  evaluationRecord = payload.evaluation || null;
  overallCommentInput.value = String(evaluationRecord?.overall_comment || "");

  const itemByQuestionId = new Map();
  (Array.isArray(payload.items) ? payload.items : []).forEach((item) => {
    const questionId = Number(item.question_id);
    if (questionId) itemByQuestionId.set(questionId, item);
  });

  answers = new Map();
  questions.forEach((question) => {
    const existing = itemByQuestionId.get(Number(question.id));
    answers.set(question.id, {
      questionId: question.id,
      competencyId: question.competencyId,
      score: Number(existing?.score) || 0,
      comment: String(existing?.comment || "")
    });
  });
};

const loadQuestions = async () => {
  const response = await fetch("/api/performance360/questions?active_only=1&skill_type=soft");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "No se pudieron cargar las preguntas.");
  }

  questions = (Array.isArray(data.questions) ? data.questions : []).map((row, index) => ({
    id: Number(row.id),
    order: index + 1,
    competencyId: Number(row.competency_id),
    competencyName: String(row.competency_name || "Competencia"),
    prompt: String(row.prompt || "")
  }));
  populateCompetencyFilter();
};

const loadEvaluation = async () => {
  if (!evaluationId) {
    throw new Error("Selecciona una evaluacion desde el modulo de Evaluaciones para abrir E360.");
  }

  const response = await fetch(`/api/performance360/evaluations/${evaluationId}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "No se pudo cargar la evaluacion seleccionada.");
  }

  applyEvaluationData(data);
  populateSummary();
};

const buildPayload = () => {
  if (!evaluationRecord) {
    throw new Error("No hay una evaluacion cargada.");
  }

  const items = questions
    .map((question) => {
      const answer = answers.get(question.id) || {};
      return {
        competency_id: question.competencyId,
        question_id: question.id,
        score: Number(answer.score) || 0,
        comment: String(answer.comment || "").trim() || null
      };
    })
    .filter((item) => item.score >= 1 && item.score <= 5);

  if (!items.length) {
    throw new Error("Debes responder al menos una pregunta.");
  }

  return {
    evaluated_employee_id: Number(evaluationRecord.evaluated_employee_id),
    evaluator_employee_id: Number(evaluationRecord.evaluator_employee_id) || null,
    evaluator_name: String(
      evaluationRecord.evaluator_employee_name || evaluationRecord.evaluator_name || "Evaluador"
    ),
    evaluator_relationship: String(evaluationRecord.evaluator_relationship || ""),
    period_label: String(evaluationRecord.period_label || ""),
    overall_comment: String(overallCommentInput.value || "").trim() || null,
    items
  };
};

const saveEvaluation = async () => {
  saveButton.disabled = true;
  setSaveMessage("Guardando evaluacion...");

  try {
    const payload = buildPayload();
    const response = await fetch(`/api/performance360/evaluations/${evaluationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo guardar la evaluacion.");
    }

    setSaveMessage("Evaluacion guardada correctamente.");
    await loadEvaluation();
    renderQuestions();
    sessionStorage.setItem(E360_ACTIVE_EVALUATION_KEY, String(evaluationId));
  } catch (error) {
    setSaveMessage(error?.message || "No se pudo guardar la evaluacion.", true);
  } finally {
    saveButton.disabled = false;
  }
};

const goBackToEvaluations = () => {
  const state = readTabState();
  if (!state.open.includes("evaluaciones")) state.open.push("evaluaciones");
  state.active = "evaluaciones";
  writeTabState(state);
  window.location.href = "./Evaluaciones.html";
};

const openQuestionnaireModule = () => {
  const state = readTabState();
  if (!state.open.includes("cuestionario")) state.open.push("cuestionario");
  state.active = "cuestionario";
  writeTabState(state);
  window.location.href = "./Cuestionario.html";
};

questionnaireBody.addEventListener("change", (event) => {
  const radio = event.target.closest("[data-question-id]");
  if (!radio) return;
  const questionId = Number(radio.dataset.questionId || 0);
  const current = answers.get(questionId) || { score: 0, comment: "" };
  answers.set(questionId, {
    ...current,
    score: Number(radio.value) || 0
  });
  renderQuestions();
});

questionnaireBody.addEventListener("click", (event) => {
  const link = event.target.closest("[data-open-questionnaire]");
  if (!link) return;
  openQuestionnaireModule();
});

moduleTabs.addEventListener("click", (event) => {
  const closeTarget = event.target.closest("[data-close-module]");
  if (closeTarget) {
    event.stopPropagation();
    handleModuleTabClose(closeTarget.dataset.closeModule || "");
    return;
  }

  const tabTarget = event.target.closest("[data-tab-module]");
  if (!tabTarget) return;
  navigateToModule(tabTarget.dataset.tabModule || CURRENT_MODULE);
});

[competencyFilter, questionStatusFilter].forEach((control) => {
  control.addEventListener("change", renderQuestions);
});
questionSearch.addEventListener("input", renderQuestions);
overallCommentInput.addEventListener("input", () => setSaveMessage("Cambios sin guardar."));
saveButton.addEventListener("click", saveEvaluation);
refreshButton.addEventListener("click", async () => {
  setSaveMessage("Recargando datos...");
  await init();
});
backButton.addEventListener("click", goBackToEvaluations);
toggleFiltersButton.addEventListener("click", () => {
  filtersVisible = !filtersVisible;
  syncFiltersVisibility();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    goBackToEvaluations();
  }
});

const init = async () => {
  renderModuleTabs();
  syncFiltersVisibility();
  setTableState("Cargando cuestionario...");

  try {
    await loadQuestions();
    if (!questions.length) {
      throw new Error("No hay preguntas activas ligadas a habilidades blandas. Configuralas en Cuestionario.");
    }
    await loadEvaluation();
    renderQuestions();
  } catch (error) {
    setTableState(error?.message || "No se pudo cargar el cuestionario.");
    populateSummary();
    setSaveMessage(error?.message || "No se pudo cargar el cuestionario.", true);
  } finally {
    hideModuleLoadingScreen();
  }
};

init();
