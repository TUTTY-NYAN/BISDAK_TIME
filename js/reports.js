document.addEventListener("DOMContentLoaded", async () => {
    const body = `<section class="panel"><div class="form-grid two"><div class="field"><label for="from-date">From</label><input id="from-date" type="date"></div><div class="field"><label for="to-date">To</label><input id="to-date" type="date"></div><div class="field" id="report-branch-wrap"><label for="report-branch">Branch</label><select id="report-branch"></select></div></div><p class="muted" id="selected-report-branch"></p><div class="action-row"><button class="button" id="run-report" type="button">RUN REPORT</button><button class="button secondary" id="export-csv" type="button">EXPORT CSV</button><button class="button secondary" id="print-report" type="button">PRINT</button></div></section>
      <section class="summary-grid report-summary"><article class="summary-card"><span class="summary-label">Records</span><strong id="report-record-count" class="summary-value">0</strong></article><article class="summary-card"><span class="summary-label">Completed shifts</span><strong id="report-complete-count" class="summary-value">0</strong></article><article class="summary-card"><span class="summary-label">Hours worked</span><strong id="report-hours" class="summary-value">0.0</strong></article></section>
      <section class="panel" id="report-panel"><h2>DTR summary</h2><div class="table-wrap"><table><thead><tr><th>Date</th><th>Employee</th><th>Branch</th><th>In</th><th>Out</th><th>Hours</th><th>Status</th></tr></thead><tbody id="report-list"></tbody></table></div></section>`;
    const user = await App.start("reports", "DTR Reports", body);
    if (!user) return;
    const today = new Date();
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    const dateValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    document.getElementById("from-date").value = dateValue(first);
    document.getElementById("to-date").value = App.todayKey();
    const [branches, employees] = await Promise.all([BTDB.all("branches"), BTDB.all("employees")]);
    const branchSelect = document.getElementById("report-branch");
    branchSelect.innerHTML = `<option value="all">All branches</option>${branches.filter((branch) => branch.active && (user.role !== "Manager" || branch.id === user.branchId)).map((branch) => `<option value="${App.escapeHtml(branch.id)}">${App.escapeHtml(branch.name)}</option>`).join("")}`;
    if (user.role === "Employee") document.getElementById("report-branch-wrap").hidden = true;
    if (user.role === "Manager") branchSelect.value = user.branchId;
    let reportRows = [];

    function hours(record) {
        if (!record.timeIn || !record.timeOut) return 0;
        const ms = new Date(record.timeOut) - new Date(record.timeIn);
        return Math.max(0, ms / 3600000);
    }

    async function run() {
        const selectedBranch = branches.find((branch) => branch.id === branchSelect.value);
        document.getElementById("selected-report-branch").textContent =
            `Showing branch: ${branchSelect.value === "all" ? "All branches" : selectedBranch?.name || "Unknown branch"}`;
        const from = document.getElementById("from-date").value;
        const to = document.getElementById("to-date").value;
        reportRows = (await BTDB.all("attendance")).filter((record) => record.date >= from && record.date <= to)
            .filter((record) => user.role !== "Employee" || record.employeeId === user.employeeId)
            .filter((record) => user.role !== "Manager" || record.branchId === user.branchId)
            .filter((record) => branchSelect.value === "all" || record.branchId === branchSelect.value)
            .sort((a, b) => a.date.localeCompare(b.date) || (a.name || "").localeCompare(b.name || ""));
        const totalHours = reportRows.reduce((sum, record) => sum + hours(record), 0);
        document.getElementById("report-record-count").textContent = String(reportRows.length);
        document.getElementById("report-complete-count").textContent = String(reportRows.filter((record) => record.timeOut).length);
        document.getElementById("report-hours").textContent = totalHours.toFixed(1);
        document.getElementById("report-list").innerHTML = reportRows.length ? reportRows.map((record) => {
            const branch = branches.find((item) => item.id === record.branchId)?.name || "—";
            const status = record.timeOut ? "Complete" : record.timeIn ? "Incomplete" : "No time in";
            const badge = record.late ? `<span class="badge warn">Late ${record.lateMinutes}m</span>` : `<span class="badge ${record.timeOut ? "good" : ""}">${status}</span>`;
            return `<tr><td>${App.escapeHtml(App.formatDate(record.date))}</td><td>${App.escapeHtml(record.name || employees.find((item) => item.employeeId === record.employeeId)?.name || record.employeeId)}</td><td>${App.escapeHtml(branch)}</td><td>${App.escapeHtml(App.formatTime(record.timeIn))}</td><td>${App.escapeHtml(App.formatTime(record.timeOut))}</td><td>${hours(record).toFixed(2)}</td><td>${badge}</td></tr>`;
        }).join("") : '<tr><td colspan="7" class="empty">No DTR records match these filters.</td></tr>';
    }

    document.getElementById("run-report").addEventListener("click", run);
    branchSelect.addEventListener("change", run);
    document.getElementById("export-csv").addEventListener("click", () => {
        const header = ["Date", "Employee ID", "Employee", "Branch", "Time In", "Time Out", "Hours"];
        const rows = reportRows.map((record) => [record.date, record.employeeId, record.name, branches.find((item) => item.id === record.branchId)?.name || "", record.timeIn || "", record.timeOut || "", hours(record).toFixed(2)]);
        const csvCell = (value) => {
            let text = String(value ?? "");
            if (/^[=+\-@]/.test(text)) text = `'${text}`;
            return `"${text.replaceAll('"', '""')}"`;
        };
        const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `bisdaktime-dtr-${document.getElementById("from-date").value}-to-${document.getElementById("to-date").value}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    });
    document.getElementById("print-report").addEventListener("click", () => window.print());
    await run();
});
