document.addEventListener("DOMContentLoaded", async () => {
    const form = document.getElementById("login-form");
    const password = document.getElementById("password");
    const toggle = document.getElementById("toggle-password");
    const status = document.getElementById("login-status");
    const setupFields = document.getElementById("first-admin-fields");
    const submit = document.getElementById("submit-login");
    const portalSwitch = document.getElementById("portal-switch");
    const employeePortal = document.getElementById("employee-portal");
    const adminPortal = document.getElementById("admin-portal");
    const employeeSignupButton = document.getElementById("employee-signup-button");
    const cancelSignupButton = document.getElementById("cancel-signup-button");
    const fullNameInput = document.getElementById("full-name");
    const confirmPasswordInput = document.getElementById("confirm-password");
    const branchInput = document.getElementById("branch-id");
    const employeeTypeField = document.getElementById("employee-type-field");
    const employeeTypeInput = document.getElementById("employee-type");
    let adminSetup = false;
    let employeeSignup = false;
    let selectedPortal = "employee";
    let activeBranches = [];

    try {
        await BTDB.init();
        const currentUser = await Auth.currentUser();
        if (currentUser) {
            window.location.href = "dashboard.html";
            return;
        }
        const users = await BTDB.all("users");
        adminSetup = !users.some((user) => user.role === "Admin" && user.active);
        if (adminSetup) {
            const recovering = users.length > 0;
            document.getElementById("login-eyebrow").textContent = recovering ? "ADMIN ACCOUNT SETUP" : "FIRST-TIME SETUP";
            document.getElementById("login-title").textContent = "Create administrator account";
            document.getElementById("login-intro").textContent = recovering
                ? "No active admin account exists. Choose a new Employee ID; existing employee and attendance records will be kept."
                : "Create the administrator sign-in for this device.";
            setupFields.hidden = false;
            fullNameInput.required = true;
            confirmPasswordInput.required = true;
            branchInput.required = true;
            submit.textContent = "CREATE ADMIN ACCOUNT";
            activeBranches = (await BTDB.all("branches")).filter((branch) => branch.active);
            branchInput.innerHTML = activeBranches.map((branch) => `<option value="${escapeLoginHtml(branch.id)}">${escapeLoginHtml(branch.name)}</option>`).join("");
        } else {
            portalSwitch.hidden = false;
            employeeSignupButton.hidden = false;
            activeBranches = (await BTDB.all("branches")).filter((branch) => branch.active);
            branchInput.innerHTML = activeBranches.map((branch) => `<option value="${escapeLoginHtml(branch.id)}">${escapeLoginHtml(branch.name)}</option>`).join("");
        }
    } catch (error) {
        status.textContent = `Could not open local database: ${error.message}`;
        submit.disabled = true;
    }

    toggle.addEventListener("click", () => {
        const showing = password.type === "text";
        password.type = showing ? "password" : "text";
        toggle.textContent = showing ? "Show" : "Hide";
        toggle.setAttribute("aria-pressed", String(!showing));
    });

    function closeEmployeeSignup() {
        employeeSignup = false;
        setupFields.hidden = true;
        fullNameInput.required = false;
        confirmPasswordInput.required = false;
        branchInput.required = false;
        employeeTypeField.hidden = true;
        employeeTypeInput.required = false;
        password.autocomplete = "current-password";
        cancelSignupButton.hidden = true;
        portalSwitch.hidden = adminSetup;
        employeeSignupButton.hidden = adminSetup || selectedPortal === "admin";
    }

    function selectPortal(portal) {
        if (employeeSignup) closeEmployeeSignup();
        selectedPortal = portal;
        const isAdmin = portal === "admin";
        employeePortal.setAttribute("aria-pressed", String(!isAdmin));
        adminPortal.setAttribute("aria-pressed", String(isAdmin));
        document.getElementById("login-eyebrow").textContent = isAdmin ? "ADMIN PORTAL" : "EMPLOYEE PORTAL";
        document.getElementById("login-title").textContent = isAdmin ? "Admin sign in" : "Welcome back";
        document.getElementById("login-intro").textContent = isAdmin ? "Sign in with your administrator account." : "Sign in to access your attendance.";
        submit.textContent = isAdmin ? "ADMIN SIGN IN" : "SIGN IN";
        employeeSignupButton.hidden = adminSetup || isAdmin;
        status.textContent = "";
    }

    function openEmployeeSignup() {
        employeeSignup = true;
        setupFields.hidden = false;
        fullNameInput.required = true;
        confirmPasswordInput.required = true;
        branchInput.required = true;
        employeeTypeField.hidden = false;
        employeeTypeInput.required = true;
        password.autocomplete = "new-password";
        portalSwitch.hidden = true;
        employeeSignupButton.hidden = true;
        cancelSignupButton.hidden = false;
        document.getElementById("login-eyebrow").textContent = "EMPLOYEE SIGN-UP";
        document.getElementById("login-title").textContent = "Create employee account";
        document.getElementById("login-intro").textContent = "Create an employee sign-in for this device.";
        submit.textContent = "CREATE EMPLOYEE ACCOUNT";
        status.textContent = "";
    }

    employeePortal.addEventListener("click", () => selectPortal("employee"));
    adminPortal.addEventListener("click", () => selectPortal("admin"));
    employeeSignupButton.addEventListener("click", openEmployeeSignup);
    cancelSignupButton.addEventListener("click", () => {
        closeEmployeeSignup();
        selectPortal("employee");
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        status.textContent = "";
        const data = new FormData(form);
        const employeeId = String(data.get("employeeId") || "").trim();
        const passwordValue = String(data.get("password") || "");
        try {
            if (adminSetup) {
                const name = String(data.get("fullName") || "").trim();
                const confirm = String(data.get("confirmPassword") || "");
                if (!employeeId || !name) throw new Error("Enter your name and Employee ID.");
                if (passwordValue.length < 8) throw new Error("Use a password with at least 8 characters.");
                if (passwordValue !== confirm) throw new Error("The passwords do not match.");
                const branchId = String(data.get("branchId"));
                if (!activeBranches.some((branch) => branch.id === branchId)) throw new Error("Choose an active branch.");
                const user = await Auth.createFirstAdmin({ name, employeeId, password: passwordValue, branchId });
                await BTDB.put("employees", { id: `emp-${user.id}`, employeeId, name, role: "Admin", branchId, active: true, userId: user.id, createdAt: new Date().toISOString() });
            } else if (employeeSignup) {
                const name = String(data.get("fullName") || "").trim();
                const confirm = String(data.get("confirmPassword") || "");
                const branchId = String(data.get("branchId") || "");
                const employeeType = String(data.get("employeeType") || "");
                if (!employeeId || !name) throw new Error("Enter your name and Employee ID.");
                if (passwordValue.length < 8) throw new Error("Use a password with at least 8 characters.");
                if (passwordValue !== confirm) throw new Error("The passwords do not match.");
                if (!activeBranches.some((branch) => branch.id === branchId)) throw new Error("Choose an active branch.");
                if (!["Regular", "Part-time"].includes(employeeType)) throw new Error("Choose your employment type.");
                const userId = await Auth.addUser({ employeeId, name, role: "Employee", branchId, password: passwordValue });
                try {
                    await BTDB.put("employees", { id: `emp-${userId}`, employeeId, name, role: "Employee", branchId, employeeType, active: true, userId, createdAt: new Date().toISOString() });
                } catch (error) {
                    await BTDB.remove("users", userId);
                    throw error;
                }
                form.reset();
                closeEmployeeSignup();
                status.textContent = "Employee account created. Sign in with your new credentials.";
                return;
            } else {
                await Auth.login(employeeId, passwordValue, selectedPortal);
            }
            window.location.href = "dashboard.html";
        } catch (error) {
            status.textContent = error.message || "Could not sign in.";
        }
    });
});

function escapeLoginHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
