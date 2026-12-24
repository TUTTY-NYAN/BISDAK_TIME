document.addEventListener("DOMContentLoaded", async () => {
    const body = `<section class="panel"><h2 id="form-title">Add employee</h2><form id="employee-form" class="form-grid two">
      <div class="field"><label for="employee-id">Employee ID</label><input id="employee-id" required></div>
      <div class="field"><label for="employee-name">Full name</label><input id="employee-name" required></div>
      <div class="field"><label for="employee-role">Role</label><select id="employee-role"><option>Employee</option><option>Manager</option><option>Admin</option></select></div>
      <div class="field"><label for="employee-branch">Branch</label><select id="employee-branch" required></select></div>
      <div class="field"><label for="employee-type">Employment type</label><select id="employee-type" required><option value="Regular">Regular</option><option value="Part-time">Part-time</option></select></div>
      <div class="field" id="password-field"><label for="employee-password">Initial password</label><input id="employee-password" type="password" minlength="8" required autocomplete="new-password"></div>
      <div class="field"><label for="employee-active">Status</label><select id="employee-active"><option value="true">Active</option><option value="false">Inactive</option></select></div>
      <div class="action-row"><button class="button" id="save-employee" type="submit">ADD EMPLOYEE</button><button class="button secondary" id="cancel-edit" type="button" hidden>Cancel</button></div>
    </form><p class="muted" id="employee-message" role="status"></p></section>
    <section class="panel"><h2>Employee records</h2><div class="table-wrap"><table><thead><tr><th>ID</th><th>Name / Role</th><th>Branch</th><th>Employment type</th><th>Status</th><th>Action</th></tr></thead><tbody id="employee-list"></tbody></table></div></section>`;
    const user = await App.start("employees", "Employees", body);
    if (!user) return;
    const form = document.getElementById("employee-form");
    let editingId = null;

    async function load() {
        const [employees, branches] = await Promise.all([BTDB.all("employees"), BTDB.all("branches")]);
        const availableBranches = branches.filter((branch) => branch.active && (user.role !== "Manager" || branch.id === user.branchId));
        document.getElementById("employee-branch").innerHTML = availableBranches.map((branch) => `<option value="${App.escapeHtml(branch.id)}">${App.escapeHtml(branch.name)}</option>`).join("");
        const visible = employees.filter((employee) => user.role !== "Manager" || (employee.branchId === user.branchId && employee.role !== "Admin"));
        document.getElementById("employee-list").innerHTML = visible.length ? visible.map((employee) => {
            const branch = branches.find((item) => item.id === employee.branchId)?.name || "Unknown";
            const deleteButton = user.role === "Admin" && employee.role !== "Admin"
                ? `<button class="button secondary small" data-delete="${App.escapeHtml(employee.id)}">Delete</button>`
                : "";
            return `<tr><td>${App.escapeHtml(employee.employeeId)}</td><td><strong>${App.escapeHtml(employee.name)}</strong><br><span class="muted">${App.escapeHtml(employee.role)}</span></td><td>${App.escapeHtml(branch)}</td><td>${App.escapeHtml(employee.employeeType || "Regular")}</td><td><span class="badge ${employee.active ? "good" : "warn"}">${employee.active ? "Active" : "Inactive"}</span></td><td><button class="button secondary small" data-edit="${App.escapeHtml(employee.id)}">Edit</button> ${deleteButton}</td></tr>`;
        }).join("") : '<tr><td colspan="6" class="empty">No employee records yet.</td></tr>';
        document.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => edit(button.dataset.edit)));
        document.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", async () => {
            button.disabled = true;
            try {
                const employee = await BTDB.get("employees", button.dataset.delete);
                if (!employee) throw new Error("Employee record was not found.");
                if (user.role !== "Admin" || employee.role === "Admin" || employee.userId === user.id) {
                    throw new Error("Only an Admin can delete a non-Admin employee account.");
                }
                const confirmed = window.confirm(`Delete ${employee.name} (${employee.employeeId})? This removes the employee profile, linked login, and schedules. Historical attendance, payments, and audit history will be kept. This cannot be undone.`);
                if (!confirmed) return;

                let linkedUser = employee.userId ? await BTDB.get("users", employee.userId) : null;
                if (!linkedUser) {
                    linkedUser = (await BTDB.byIndex("users", "employeeId", employee.employeeId)).find((account) => account.role !== "Admin") || null;
                }
                if (linkedUser && (linkedUser.employeeId !== employee.employeeId || linkedUser.role === "Admin" || linkedUser.id === user.id)) {
                    throw new Error("The linked login could not be verified. No records were deleted.");
                }
                await BTDB.removeEmployeeRecord(employee.id, employee.employeeId, linkedUser?.id);
                if (editingId === employee.id) resetForm();
                await load();
                App.toast("Employee deleted. Historical records were kept.");
            } catch (error) {
                App.toast(error.message || "Could not delete employee.");
            } finally {
                button.disabled = false;
            }
        }));
    }

    async function edit(id) {
        const employee = await BTDB.get("employees", id);
        if (!employee) return;
        editingId = id;
        form.elements.namedItem("employee-id").value = employee.employeeId;
        form.elements.namedItem("employee-id").readOnly = true;
        form.elements.namedItem("employee-name").value = employee.name;
        form.elements.namedItem("employee-role").value = employee.role;
        form.elements.namedItem("employee-branch").value = employee.branchId;
        form.elements.namedItem("employee-type").value = employee.employeeType || "Regular";
        form.elements.namedItem("employee-active").value = String(employee.active);
        document.getElementById("employee-password").required = false;
        document.getElementById("password-field").hidden = true;
        document.getElementById("form-title").textContent = "Edit employee";
        document.getElementById("save-employee").textContent = "SAVE CHANGES";
        document.getElementById("cancel-edit").hidden = false;
        form.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function resetForm() {
        editingId = null;
        form.reset();
        form.elements.namedItem("employee-id").readOnly = false;
        document.getElementById("employee-password").required = true;
        document.getElementById("password-field").hidden = false;
        document.getElementById("form-title").textContent = "Add employee";
        document.getElementById("save-employee").textContent = "ADD EMPLOYEE";
        document.getElementById("cancel-edit").hidden = true;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const employeeId = form.elements.namedItem("employee-id").value.trim();
        const name = form.elements.namedItem("employee-name").value.trim();
        const role = form.elements.namedItem("employee-role").value;
        const branchId = form.elements.namedItem("employee-branch").value;
        const employeeType = form.elements.namedItem("employee-type").value;
        const active = form.elements.namedItem("employee-active").value === "true";
        const message = document.getElementById("employee-message");
        try {
            if (role === "Admin" && user.role !== "Admin") throw new Error("Only an admin can create another admin account.");
            if (user.role === "Manager" && branchId !== user.branchId) throw new Error("Managers can only manage their assigned branch.");
            if (editingId) {
                const employee = await BTDB.get("employees", editingId);
                Object.assign(employee, { name, role, branchId, employeeType, active, updatedAt: new Date().toISOString() });
                await BTDB.put("employees", employee);
                const linked = employee.userId ? await BTDB.get("users", employee.userId) : null;
                if (linked) await BTDB.put("users", { ...linked, name, role, branchId, active });
            } else {
                if (user.role === "Manager" && role === "Admin") throw new Error("Managers can’t create admin accounts.");
                const loginId = await Auth.addUser({ employeeId, name, role, branchId, password: form.elements.namedItem("employee-password").value });
                await BTDB.put("employees", { id: `emp-${crypto.randomUUID()}`, employeeId, name, role, branchId, employeeType, active, userId: loginId, createdAt: new Date().toISOString() });
            }
            message.textContent = "Employee record saved.";
            resetForm();
            await load();
        } catch (error) { message.textContent = error.message || "Could not save employee."; }
    });
    document.getElementById("cancel-edit").addEventListener("click", resetForm);
    await load();
});
