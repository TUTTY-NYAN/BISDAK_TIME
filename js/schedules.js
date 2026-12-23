document.addEventListener("DOMContentLoaded", async () => {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const body = `<section class="panel"><h2 id="schedule-form-title">Assign a shift</h2><form id="schedule-form" class="form-grid two">
      <div class="field"><label for="schedule-employee">Employee</label><select id="schedule-employee" required></select></div>
      <div class="field"><label for="schedule-branch">Branch</label><select id="schedule-branch" required></select></div>
      <div class="field"><label for="schedule-start">Start time</label><input id="schedule-start" type="time" required></div>
      <div class="field"><label for="schedule-end">End time</label><input id="schedule-end" type="time" required></div>
      <fieldset class="days-field"><legend>Working days</legend>${days.map((day) => `<label><input type="checkbox" name="schedule-day" value="${day}" ${["Mon", "Tue", "Wed", "Thu", "Fri"].includes(day) ? "checked" : ""}> ${day}</label>`).join("")}</fieldset>
      <div class="action-row"><button class="button" id="save-schedule" type="submit">SAVE SCHEDULE</button><button class="button secondary" id="cancel-schedule" type="button" hidden>Cancel</button></div>
    </form><p class="muted" id="schedule-message" role="status"></p></section>
    <section class="panel"><h2>Assigned schedules</h2><div class="table-wrap"><table><thead><tr><th>Employee</th><th>Branch</th><th>Days</th><th>Shift</th><th>Action</th></tr></thead><tbody id="schedule-list"></tbody></table></div></section>`;
    const user = await App.start("schedules", "Schedules", body);
    if (!user) return;
    const form = document.getElementById("schedule-form");
    const [employees, branches] = await Promise.all([BTDB.all("employees"), BTDB.all("branches")]);
    const activeEmployees = employees.filter((employee) => employee.active && (user.role !== "Manager" || (employee.branchId === user.branchId && employee.role !== "Admin")));
    const activeBranches = branches.filter((branch) => branch.active && (user.role !== "Manager" || branch.id === user.branchId));
    document.getElementById("schedule-employee").innerHTML = activeEmployees.map((employee) => `<option value="${App.escapeHtml(employee.employeeId)}">${App.escapeHtml(employee.name)} · ${App.escapeHtml(employee.employeeId)}</option>`).join("");
    document.getElementById("schedule-branch").innerHTML = activeBranches.map((branch) => `<option value="${App.escapeHtml(branch.id)}">${App.escapeHtml(branch.name)}</option>`).join("");
    let editingId = null;

    async function load() {
        const schedules = (await BTDB.all("schedules")).filter((schedule) => user.role !== "Manager" || schedule.branchId === user.branchId);
        document.getElementById("schedule-list").innerHTML = schedules.length ? schedules.map((schedule) => {
            const employee = employees.find((item) => item.employeeId === schedule.employeeId);
            const branch = branches.find((item) => item.id === schedule.branchId)?.name || "—";
            return `<tr><td>${App.escapeHtml(employee?.name || schedule.employeeId)}</td><td>${App.escapeHtml(branch)}</td><td>${App.escapeHtml((schedule.days || []).join(", "))}</td><td>${App.escapeHtml(schedule.startTime)}–${App.escapeHtml(schedule.endTime)}</td><td><button type="button" class="button secondary small" data-edit-schedule="${App.escapeHtml(schedule.id)}">Edit</button></td></tr>`;
        }).join("") : '<tr><td colspan="5" class="empty">No schedules have been assigned.</td></tr>';
        document.querySelectorAll("[data-edit-schedule]").forEach((button) => button.addEventListener("click", () => edit(button.dataset.editSchedule)));
    }

    async function edit(id) {
        const schedule = await BTDB.get("schedules", id);
        if (!schedule) return;
        editingId = id;
        document.getElementById("schedule-employee").value = schedule.employeeId;
        document.getElementById("schedule-branch").value = schedule.branchId;
        document.getElementById("schedule-start").value = schedule.startTime;
        document.getElementById("schedule-end").value = schedule.endTime;
        document.querySelectorAll("[name=schedule-day]").forEach((input) => { input.checked = schedule.days.includes(input.value); });
        document.getElementById("schedule-form-title").textContent = "Edit shift";
        document.getElementById("save-schedule").textContent = "UPDATE SCHEDULE";
        document.getElementById("cancel-schedule").hidden = false;
        form.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function reset() {
        editingId = null;
        form.reset();
        document.getElementById("schedule-form-title").textContent = "Assign a shift";
        document.getElementById("save-schedule").textContent = "SAVE SCHEDULE";
        document.getElementById("cancel-schedule").hidden = true;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const employeeId = document.getElementById("schedule-employee").value;
        const branchId = document.getElementById("schedule-branch").value;
        const startTime = document.getElementById("schedule-start").value;
        const endTime = document.getElementById("schedule-end").value;
        const selectedDays = [...document.querySelectorAll("[name=schedule-day]:checked")].map((input) => input.value);
        const message = document.getElementById("schedule-message");
        if (!selectedDays.length) { message.textContent = "Choose at least one working day."; return; }
        if (startTime >= endTime) { message.textContent = "End time must be later than start time."; return; }
        if (user.role === "Manager" && branchId !== user.branchId) { message.textContent = "Managers can only schedule their assigned branch."; return; }
        const value = { id: editingId || crypto.randomUUID(), employeeId, branchId, startTime, endTime, days: selectedDays, active: true, updatedAt: new Date().toISOString() };
        await BTDB.put("schedules", value);
        message.textContent = "Schedule saved.";
        reset();
        await load();
    });
    document.getElementById("cancel-schedule").addEventListener("click", reset);
    await load();
});
