document.addEventListener("DOMContentLoaded", async () => {
    const body = `<section class="panel toolbar"><div class="form-grid two"><div class="field"><label for="filter-date">Date</label><input id="filter-date" type="date"></div><div class="field" id="filter-branch-wrap"><label for="filter-branch">Branch</label><select id="filter-branch"></select></div></div></section>
      <section class="panel" id="correction-panel" hidden><h2>Record attendance correction</h2><form id="correction-form" class="form-grid two">
       <div class="field"><label for="correction-employee">Employee</label><select id="correction-employee" required></select></div>
       <div class="field"><label for="correction-date">Work date</label><input id="correction-date" type="date" required></div>
       <div class="field"><label for="correction-in">Time in</label><input id="correction-in" type="time"></div>
       <div class="field"><label for="correction-out">Time out</label><input id="correction-out" type="time"></div>
       <div class="action-row"><button class="button" type="submit">SAVE CORRECTION</button></div>
      </form><p class="muted" id="correction-message" role="status"></p></section>
       <section class="panel"><h2 id="attendance-list-title">Attendance records</h2><div class="table-wrap"><table><thead><tr id="attendance-list-header"><th>Date</th><th>Employee</th><th>Branch</th><th>In</th><th>Out</th><th>Status</th><th id="payment-header">Paid</th><th id="attendance-action-header" hidden>Action</th></tr></thead><tbody id="attendance-list"></tbody></table></div></section>
      <section class="panel" id="audit-panel" hidden><h2>Recent attendance changes</h2><div class="table-wrap"><table><thead><tr><th>Changed</th><th>Employee</th><th>By</th><th>Recorded at</th></tr></thead><tbody id="audit-list"></tbody></table></div></section>`;
    const user = await App.start("attendance", "Attendance", body);
    if (!user) return;
    const dateInput = document.getElementById("filter-date");
    const branchSelect = document.getElementById("filter-branch");
    dateInput.value = App.todayKey();
    const [branches, employees] = await Promise.all([BTDB.all("branches"), BTDB.all("employees")]);
    const activeEmployees = employees.filter((employee) => employee.active);
    const employeesByEmployeeId = new Map(employees.map((employee) => [employee.employeeId, employee]));
    const paymentHeader = document.getElementById("payment-header");
    const scopedBranches = branches.filter((branch) => branch.active && (user.role !== "Manager" || branch.id === user.branchId));
    branchSelect.innerHTML = `<option value="all">All branches</option>${scopedBranches.map((branch) => `<option value="${App.escapeHtml(branch.id)}">${App.escapeHtml(branch.name)}</option>`).join("")}`;
    if (user.role === "Employee") document.getElementById("filter-branch-wrap").hidden = true;
    if (user.role === "Employee") document.getElementById("attendance-action-header").hidden = false;
    if (user.role === "Manager") branchSelect.value = user.branchId;
    if (user.role === "Manager") paymentHeader.hidden = true;

    function paymentId(employeeId, date) {
        return JSON.stringify([employeeId, date]);
    }

    function paymentCell(employeeId, paymentsByEmployee, date) {
        if (user.role === "Manager") return "";
        const payment = paymentsByEmployee.get(employeeId);
        if (user.role === "Employee") {
            return `<td><label class="payment-checkbox"><input type="checkbox" data-payment-checkbox ${payment ? "checked" : ""} ${date ? "" : "disabled"} aria-label="Mark pay received for the selected date"><span>${payment ? "Paid" : "Mark paid"}</span></label></td>`;
        }
        return `<td>${payment ? '<span class="badge good">Paid</span>' : '<span class="muted">—</span>'}</td>`;
    }

    function attachPaymentHandlers(date) {
        if (user.role !== "Employee") return;
        document.querySelectorAll("[data-payment-checkbox]").forEach((checkbox) => checkbox.addEventListener("change", async () => {
            const checked = checkbox.checked;
            const id = paymentId(user.employeeId, date);
            checkbox.disabled = true;
            try {
                if (checked) {
                    await BTDB.put("payments", { id, employeeId: user.employeeId, name: user.name, date, paidAt: new Date().toISOString() });
                } else {
                    await BTDB.remove("payments", id);
                }
                checkbox.closest(".payment-checkbox").querySelector("span").textContent = checked ? "Paid" : "Mark paid";
                checkbox.closest("tr")?.classList.toggle("attendance-paid-row", checked);
            } catch (error) {
                checkbox.checked = !checked;
                App.toast(error.message || "Could not save your payment confirmation.");
            } finally {
                checkbox.disabled = false;
            }
        }));
    }

    function attendanceActionCell(record) {
        if (user.role !== "Employee") return "";
        return `<td>${record.id ? `<button class="button secondary small" type="button" data-delete-attendance="${App.escapeHtml(record.id)}">Delete</button>` : "—"}</td>`;
    }

    function attachDeleteHandlers() {
        if (user.role !== "Employee") return;
        document.querySelectorAll("[data-delete-attendance]").forEach((button) => button.addEventListener("click", async () => {
            button.disabled = true;
            try {
                const record = await BTDB.get("attendance", button.dataset.deleteAttendance);
                if (!record || record.employeeId !== user.employeeId) throw new Error("This attendance record could not be verified.");
                const confirmed = window.confirm(`Delete your attendance for ${App.formatDate(record.date)}? This cannot be undone.`);
                if (!confirmed) return;
                const createdAt = new Date().toISOString();
                await BTDB.deleteAttendanceRecord(record.id, {
                    id: crypto.randomUUID(), type: "employee-attendance-deletion", date: record.date,
                    recordId: record.id, actorId: user.id, actorName: user.name, createdAt,
                    before: { ...record }, after: null
                });
                await refresh();
                App.toast("Attendance deleted.");
            } catch (error) {
                App.toast(error.message || "Could not delete attendance.");
            } finally {
                button.disabled = false;
            }
        }));
    }

    if (user.role === "Admin") {
        const form = document.getElementById("correction-form");
        document.getElementById("correction-panel").hidden = false;
        document.getElementById("audit-panel").hidden = false;
        document.getElementById("attendance-list-title").textContent = "All employee attendance";
        document.getElementById("attendance-list-header").innerHTML = "<th>Employee ID</th><th>Name</th><th>Branch</th><th>In</th><th>Out</th><th>Status</th><th>Paid</th>";
        document.getElementById("correction-employee").innerHTML = activeEmployees.map((employee) => `<option value="${App.escapeHtml(employee.employeeId)}">${App.escapeHtml(employee.name)} · ${App.escapeHtml(employee.employeeId)}</option>`).join("");
        document.getElementById("correction-date").value = App.todayKey();
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            const employeeId = form.elements.namedItem("correction-employee").value;
            const employee = activeEmployees.find((item) => item.employeeId === employeeId);
            const date = form.elements.namedItem("correction-date").value;
            if (!employee || !date) return;
            const entered = [form.elements.namedItem("correction-in").value, form.elements.namedItem("correction-out").value];
            if (entered[1] && !entered[0]) { document.getElementById("correction-message").textContent = "Enter Time In before Time Out."; return; }
            const enteredDates = entered.map((time) => time ? new Date(`${date}T${time}:00`) : null).filter(Boolean);
            if (enteredDates.some((time, index) => index > 0 && time <= enteredDates[index - 1])) { document.getElementById("correction-message").textContent = "Attendance times must be in chronological order."; return; }
            const toIso = (time) => time ? new Date(`${date}T${time}:00`).toISOString() : undefined;
            const existing = (await BTDB.byIndex("attendance", "date", date)).find((record) => record.employeeId === employeeId);
            const before = existing ? { ...existing } : null;
            const next = existing || { id: crypto.randomUUID(), employeeId, name: employee.name, branchId: employee.branchId, date };
            Object.assign(next, { name: employee.name, branchId: employee.branchId, timeIn: toIso(form.elements.namedItem("correction-in").value), timeOut: toIso(form.elements.namedItem("correction-out").value), updatedAt: new Date().toISOString(), updatedBy: user.employeeId, correction: true });
            Object.keys(next).forEach((key) => next[key] === undefined && delete next[key]);
            next.status = next.timeOut ? "complete" : next.timeIn ? "on-duty" : "incomplete";
            await BTDB.put("attendance", next);
            await BTDB.put("audit", { id: crypto.randomUUID(), type: "attendance-correction", date, recordId: next.id, actorId: user.id, actorName: user.name, createdAt: new Date().toISOString(), before, after: { ...next } });
            document.getElementById("correction-message").textContent = "Correction saved with an audit timestamp.";
            await refresh();
        });
    }

    async function refresh() {
        const paymentRequest = user.role === "Admin"
            ? BTDB.all("payments")
            : user.role === "Employee"
                ? BTDB.get("payments", paymentId(user.employeeId, dateInput.value)).then((payment) => payment ? [payment] : [])
                : Promise.resolve([]);
        const [dateRecords, allPayments] = await Promise.all([
            BTDB.byIndex("attendance", "date", dateInput.value), paymentRequest
        ]);
        const paymentsByEmployee = new Map(allPayments.filter((payment) => payment.date === dateInput.value).map((payment) => [payment.employeeId, payment]));
        const records = dateRecords.filter((record) => {
            if (user.role === "Employee" && record.employeeId !== user.employeeId) return false;
            if (user.role === "Manager" && record.branchId !== user.branchId) return false;
            return branchSelect.value === "all" || record.branchId === branchSelect.value;
        }).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
        if (user.role === "Admin") {
            const recordsByEmployee = new Map();
            records.forEach((record) => {
                const current = recordsByEmployee.get(record.employeeId);
                const isActive = record.timeIn && !record.timeOut;
                const currentIsActive = current?.timeIn && !current.timeOut;
                if (!current || (isActive && !currentIsActive) || (Boolean(isActive) === Boolean(currentIsActive) && (record.timeIn || "").localeCompare(current.timeIn || "") > 0)) {
                    recordsByEmployee.set(record.employeeId, record);
                }
            });
            const rosterByEmployeeId = new Map(activeEmployees.map((employee) => [employee.employeeId, employee]));
            records.forEach((record) => {
                if (!rosterByEmployeeId.has(record.employeeId)) {
                    const employee = employeesByEmployeeId.get(record.employeeId);
                    rosterByEmployeeId.set(record.employeeId, {
                        employeeId: record.employeeId,
                        name: employee?.name || record.name || record.employeeId,
                        branchId: employee?.branchId || record.branchId
                    });
                }
            });
            const roster = [...rosterByEmployeeId.values()].filter((employee) => {
                const record = recordsByEmployee.get(employee.employeeId);
                return branchSelect.value === "all" || (record ? record.branchId : employee.branchId) === branchSelect.value;
            }).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
            document.getElementById("attendance-list").innerHTML = roster.length ? roster.map((employee) => {
                const record = recordsByEmployee.get(employee.employeeId);
                const branch = branches.find((item) => item.id === (record?.branchId || employee.branchId))?.name || "—";
                const status = !record ? "Absent" : record.timeOut ? "Complete" : record.timeIn ? "On duty" : "Incomplete";
                return `<tr><td>${App.escapeHtml(employee.employeeId)}</td><td>${App.escapeHtml(employee.name)}</td><td>${App.escapeHtml(branch)}</td><td>${App.escapeHtml(App.formatTime(record?.timeIn))}</td><td>${App.escapeHtml(App.formatTime(record?.timeOut))}</td><td><span class="badge ${status === "Complete" ? "good" : status === "Absent" ? "warn" : ""}">${status}</span></td>${paymentCell(employee.employeeId, paymentsByEmployee, dateInput.value)}</tr>`;
            }).join("") : '<tr><td colspan="7" class="empty">No active employees match this branch.</td></tr>';
        } else {
            const visibleRecords = records;
            document.getElementById("attendance-list").innerHTML = visibleRecords.length ? visibleRecords.map((record) => {
                const branch = branches.find((item) => item.id === record.branchId)?.name || "—";
                const status = record.timeOut ? "Complete" : record.timeIn ? "On duty" : record.id ? "Incomplete" : "Absent";
                const statusClass = status === "Complete" ? "good" : status === "Absent" ? "warn" : "";
                const displayDate = record.date ? App.formatDate(record.date) : "—";
                const paidClass = user.role === "Employee" && paymentsByEmployee.has(record.employeeId) ? ' class="attendance-paid-row"' : "";
                return `<tr${paidClass}><td>${App.escapeHtml(displayDate)}</td><td>${App.escapeHtml(record.name || record.employeeId)}</td><td>${App.escapeHtml(branch)}</td><td>${App.escapeHtml(App.formatTime(record.timeIn))}</td><td>${App.escapeHtml(App.formatTime(record.timeOut))}</td><td><span class="badge ${statusClass}">${status}</span></td>${paymentCell(record.employeeId, paymentsByEmployee, dateInput.value)}${attendanceActionCell(record)}</tr>`;
            }).join("") : `<tr><td colspan="${user.role === "Manager" ? 6 : user.role === "Employee" ? 8 : 7}" class="empty">No attendance records for this date.</td></tr>`;
        }
        attachPaymentHandlers(dateInput.value);
        attachDeleteHandlers();
        if (user.role === "Admin") {
            const audits = (await BTDB.all("audit")).filter((entry) => ["attendance-correction", "employee-manual-entry", "employee-attendance-deletion"].includes(entry.type)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 15);
            document.getElementById("audit-list").innerHTML = audits.length ? audits.map((entry) => `<tr><td>${App.escapeHtml(App.formatDate(entry.date))}</td><td>${App.escapeHtml(entry.after?.name || entry.before?.name || entry.after?.employeeId || entry.before?.employeeId || "—")}</td><td>${App.escapeHtml(entry.actorName)}</td><td>${App.escapeHtml(new Date(entry.createdAt).toLocaleString())}</td></tr>`).join("") : '<tr><td colspan="4" class="empty">No attendance changes have been recorded.</td></tr>';
        }
    }
    dateInput.addEventListener("change", refresh);
    branchSelect.addEventListener("change", refresh);
    await refresh();
});
