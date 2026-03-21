const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const loginSubmit = document.querySelector("#login-submit");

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

if (window.self !== window.top) {
  const query = window.location.search || "";
  navigateTop(`/login.html${query}`);
}

const setMessage = (message, type = "") => {
  loginMessage.textContent = message;
  loginMessage.classList.remove("error");
  if (type === "error") {
    loginMessage.classList.add("error");
  }
};

const submitLogin = async (event) => {
  event.preventDefault();

  const formData = new FormData(loginForm);
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    setMessage("Completa correo y contrasena.", "error");
    return;
  }

  loginSubmit.disabled = true;
  setMessage("Validando acceso...");

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "same-origin",
      body: JSON.stringify({ email, password })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || "No se pudo iniciar sesion.");
    }

    navigateTop("/Index.html");
  } catch (error) {
    setMessage(error?.message || "No se pudo iniciar sesion.", "error");
    loginSubmit.disabled = false;
  }
};

loginForm.addEventListener("submit", submitLogin);
