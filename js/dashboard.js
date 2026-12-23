document.addEventListener("DOMContentLoaded", async () => {
    const body = `<p class="welcome-line" id="welcome-line"></p>
      <section class="panel" id="assigned-location-panel" hidden><p class="app-kicker">YOUR ASSIGNED LOCATION</p><h2 id="assigned-location-name">Loading…</h2>
        <form id="assigned-location-form" class="form-grid two" hidden>
          <div class="field"><label for="assigned-location-select">Change assigned location</label><select id="assigned-location-select" name="branchId" required></select></div>
          <div class="action-row"><button class="button" id="save-assigned-location" type="submit">SAVE LOCATION</button></div>
        </form>
        <p class="muted" id="assigned-location-message" role="status"></p>
        <p class="muted" id="assigned-location-note" hidden></p>
      </section>
      <section class="summary-grid" aria-label="Today's attendance summary">
        <article class="summary-card"><span class="summary-icon" aria-hidden="true">✓</span><strong class="summary-value" id="present-count">0</strong><span class="summary-label">Employees present</span></article>
        <article class="summary-card"><span class="summary-icon" aria-hidden="true">—</span><strong class="summary-value" id="absent-count">0</strong><span class="summary-label">Absent today</span></article>
        <article class="summary-card"><span class="summary-icon" aria-hidden="true">◷</span><strong class="summary-value" id="duty-count">0</strong><span class="summary-label">On duty</span></article>
      </section>
      <section class="panel attendance-card"><div class="attendance-card-head"><div><p class="app-kicker">YOUR ATTENDANCE</p><h2>Today’s shift</h2></div><span class="attendance-status" id="attendance-status">Not timed in</span></div>
        <div class="attendance-clock" id="live-clock">--:--</div><p class="attendance-date" id="today-date"></p>
        <div class="attendance-actions"><button class="button" id="attendance-action" type="button">TIME IN</button><button class="button secondary" id="undo-action" type="button">UNDO</button></div>
        <p class="attendance-hint" id="attendance-hint">Tap when you arrive at the branch.</p>
      </section>
      <section class="panel" id="manual-attendance-panel" hidden><h2>Manual attendance entry</h2><p class="muted">Add or correct your own attendance for a selected date. Changes are recorded.</p>
        <form id="manual-attendance-form" class="form-grid two">
          <div class="field"><label for="manual-date">Work date</label><input id="manual-date" name="manualDate" type="date" required></div>
          <div class="field"><label for="manual-time-in">Time in</label><input id="manual-time-in" name="manualTimeIn" type="time" required></div>
          <div class="field"><label for="manual-time-out">Time out</label><input id="manual-time-out" name="manualTimeOut" type="time"></div>
          <div class="action-row"><button class="button" id="save-manual-attendance" type="submit">SAVE ATTENDANCE</button></div>
        </form><p class="muted" id="manual-attendance-message" role="status"></p>
      </section>
      <section class="panel" id="branch-panel" hidden><h2>Branch overview</h2><div class="branch-summary" id="branch-summary"></div></section>
      <section class="panel recent-section"><h2>Recent attendance</h2><div class="recent-list" id="recent-list"></div></section>`;
    const user = await App.start("dashboard", "Dashboard", body);
    if (!user) return;
    const manualPanel = document.getElementById("manual-attendance-panel");
    const manualForm = document.getElementById("manual-attendance-form");
    const manualMessage = document.getElementById("manual-attendance-message");
    manualPanel.hidden = user.role === "Admin";
    const assignedLocationPanel = document.getElementById("assigned-location-panel");
    const assignedLocationForm = document.getElementById("assigned-location-form");
    const assignedLocationSelect = document.getElementById("assigned-location-select");
    const assignedLocationMessage = document.getElementById("assigned-location-message");
    const assignedLocationNote = document.getElementById("assigned-location-note");
    assignedLocationForm.hidden = user.role !== "Employee";
    assignedLocationNote.hidden = user.role !== "Employee";
    document.getElementById("manual-date").value = App.todayKey();

    function nextAction(record) {
        if (!record?.timeIn || record.timeOut) return "Time In";
        return "Time Out";
    }

    const updateClock = () => {
        const now = new Date();
        document.getElementById("live-clock").textContent = App.formatTime(now);
        document.getElementById("today-date").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
        const hour = now.getHours();
        document.getElementById("welcome-line").textContent = `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}, ${user.name.split(" ")[0]}.`;
    };

    async function refresh() {
        const date = App.todayKey();
        const [allEmployees, allAttendance, branches] = await Promise.all([
            BTDB.all("employees"), BTDB.byIndex("attendance", "date", date), BTDB.all("branches")
        ]);
        if (user.role !== "Admin") {
            const employee = allEmployees.find((item) => item.employeeId === user.employeeId);
            const branchId = employee ? employee.branchId : user.branchId;
            const branch = branches.find((item) => item.id === branchId);
            assignedLocationPanel.hidden = false;
            document.getElementById("assigned-location-name").textContent = branch
                ? `${branch.name}${branch.active ? "" : " (inactive)"}`
                : "No location assigned";
            if (user.role === "Employee") {
                const availableBranches = branches.filter((item) => item.active || item.id === branchId);
                assignedLocationSelect.innerHTML = `<option value="">Choose a location</option>${availableBranches.map((item) => `<option value="${App.escapeHtml(item.id)}">${App.escapeHtml(item.name)}${item.active ? "" : " (inactive)"}</option>`).join("")}`;
                assignedLocationSelect.value = branchId || "";
            }
        }
        const employees = allEmployees.filter((employee) => employee.active && (user.role !== "Manager" || employee.branchId === user.branchId));
        const scopedAttendance = allAttendance.filter((record) => user.role !== "Manager" || record.branchId === user.branchId);
        const employeeIds = new Set(employees.map((employee) => employee.employeeId));
        const presentIds = new Set(scopedAttendance.filter((record) => record.timeIn && employeeIds.has(record.employeeId)).map((record) => record.employeeId));
        const ownRecords = allAttendance.filter((record) => record.employeeId === user.employeeId).sort((a, b) => (a.timeIn || "").localeCompare(b.timeIn || ""));
        const active = [...ownRecords].reverse().find((record) => record.timeIn && !record.timeOut);
        const onDutyIds = new Set(scopedAttendance.filter((record) => record.timeIn && !record.timeOut && employeeIds.has(record.employeeId)).map((record) => record.employeeId));
        if (user.role === "Employee") {
            const hasTimedIn = ownRecords.some((record) => record.timeIn);
            document.getElementById("present-count").textContent = hasTimedIn ? "1" : "0";
            document.getElementById("absent-count").textContent = hasTimedIn ? "0" : "1";
            document.getElementById("duty-count").textContent = String(active ? 1 : 0);
        } else {
            document.getElementById("present-count").textContent = String(presentIds.size);
            document.getElementById("absent-count").textContent = String(Math.max(0, employees.length - presentIds.size));
            document.getElementById("duty-count").textContent = String(onDutyIds.size);
        }

        const action = document.getElementById("attendance-action");
        const undo = document.getElementById("undo-action");
        const status = document.getElementById("attendance-status");
        const hint = document.getElementById("attendance-hint");
        const next = nextAction(active);
        action.textContent = next.toUpperCase();
        action.dataset.next = next;
        undo.disabled = !ownRecords.some((record) => record.timeIn || record.timeOut);
        status.textContent = active ? (active.late ? `Late by ${active.lateMinutes}m` : `Timed in at ${App.formatTime(active.timeIn)}`) : "Not timed in";
        hint.textContent = active ? "Use the next action when your shift changes." : "Tap when you arrive at the branch.";

        const recent = document.getElementById("recent-list");
        const events = [];
        ownRecords.forEach((record) => ["timeIn", "timeOut"].forEach((key) => {
            if (record[key]) events.push({ label: ({ timeIn: "Time In", timeOut: "Time Out" })[key], time: record[key] });
        }));
        recent.innerHTML = events.length ? events.slice(-4).reverse().map((event) => `<div class="recent-row"><span class="recent-dot" aria-hidden="true"></span><strong>${event.label}</strong><time>${App.formatTime(event.time)}</time></div>`).join("") : '<p class="empty">No attendance entries recorded today.</p>';

        if (user.role !== "Employee") {
            document.getElementById("branch-panel").hidden = false;
            document.getElementById("branch-summary").innerHTML = branches.filter((branch) => branch.active && (user.role !== "Manager" || branch.id === user.branchId)).map((branch) => {
                const branchEmployees = allEmployees.filter((employee) => employee.active && employee.branchId === branch.id);
                const branchEmployeeIds = new Set(branchEmployees.map((employee) => employee.employeeId));
                const branchPresent = new Set(allAttendance.filter((record) => record.branchId === branch.id && record.timeIn && branchEmployeeIds.has(record.employeeId)).map((record) => record.employeeId)).size;
                return `<div class="branch-mini"><strong>${App.escapeHtml(branch.name)}</strong><span>${branchPresent} present · ${Math.max(0, branchEmployees.length - branchPresent)} absent</span></div>`;
            }).join("") || '<p class="empty">Add branches in Settings to see an overview.</p>';
        }
    }

    if (user.role === "Employee") {
        assignedLocationForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            const submit = document.getElementById("save-assigned-location");
            submit.disabled = true;
            assignedLocationMessage.textContent = "";
            try {
                const branchId = assignedLocationSelect.value;
                const [employee, account, branch] = await Promise.all([
                    BTDB.byIndex("employees", "employeeId", user.employeeId).then((matches) => matches[0]),
                    BTDB.get("users", user.id),
                    BTDB.get("branches", branchId)
                ]);
                if (!employee || employee.userId && employee.userId !== user.id) throw new Error("Your employee profile could not be verified. Contact an Admin.");
                if (!account?.active || account.role !== "Employee" || account.employeeId !== user.employeeId) throw new Error("Your account could not be verified. Sign in again or contact an Admin.");
                if (!branch?.active) throw new Error("Choose an active location.");
                if (employee.branchId === branchId && account.branchId === branchId) {
                    assignedLocationMessage.textContent = "You are already assigned to this location.";
                    return;
                }
                const updatedAt = new Date().toISOString();
                await BTDB.put("employees", { ...employee, branchId, updatedAt });
                await BTDB.put("users", { ...account, branchId, updatedAt });
                user.branchId = branchId;
                document.getElementById("user-role").textContent = `${user.role} · ${branch.name}`;
                assignedLocationMessage.textContent = "Your assigned location has been updated.";
                await refresh();
            } catch (error) {
                assignedLocationMessage.textContent = error.message || "Could not update your assigned location.";
            } finally {
                submit.disabled = false;
            }
        });
    }

    if (user.role !== "Admin") {
        manualForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            const submit = document.getElementById("save-manual-attendance");
            submit.disabled = true;
            manualMessage.textContent = "";
            try {
                const date = document.getElementById("manual-date").value;
                const timeIn = document.getElementById("manual-time-in").value;
                const timeOut = document.getElementById("manual-time-out").value;
                if (!date || !timeIn) throw new Error("Choose a work date and enter Time In.");
                const enteredIn = new Date(`${date}T${timeIn}:00`);
                const records = (await BTDB.byIndex("attendance", "date", date)).filter((record) => record.employeeId === user.employeeId);
                if (records.length > 1) throw new Error("Multiple records exist for this date. Ask an Admin to correct them.");
                const existing = records[0];
                const enteredOut = timeOut ? new Date(`${date}T${timeOut}:00`) : (existing?.timeOut ? new Date(existing.timeOut) : null);
                if (enteredOut && enteredOut <= enteredIn) throw new Error("Time Out must be later than Time In.");
                const before = existing ? { ...existing } : null;
                const updatedAt = new Date().toISOString();
                const next = existing || {
                    id: crypto.randomUUID(), employeeId: user.employeeId, name: user.name,
                    branchId: user.branchId, date, createdAt: updatedAt
                };
                const previousTimeIn = next.timeIn;
                Object.assign(next, {
                    name: user.name,
                    branchId: existing?.branchId || user.branchId,
                    date,
                    timeIn: enteredIn.toISOString(),
                    timeOut: enteredOut?.toISOString(),
                    manualEntry: true,
                    updatedAt,
                    updatedBy: user.employeeId
                });
                if (!next.timeOut) delete next.timeOut;
                if (previousTimeIn !== next.timeIn) {
                    delete next.late;
                    delete next.lateMinutes;
                }
                next.status = next.timeOut ? "complete" : "on-duty";
                await BTDB.put("attendance", next);
                await BTDB.put("audit", {
                    id: crypto.randomUUID(), type: "employee-manual-entry", date, recordId: next.id,
                    actorId: user.id, actorName: user.name, createdAt: updatedAt, before, after: { ...next }
                });
                manualMessage.textContent = "Attendance saved and recorded.";
                manualForm.reset();
                document.getElementById("manual-date").value = App.todayKey();
                if (date === App.todayKey()) await refresh();
            } catch (error) {
                manualMessage.textContent = error.message || "Could not save manual attendance.";
            } finally {
                submit.disabled = false;
            }
        });
    }

    document.getElementById("attendance-action").addEventListener("click", async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        const now = new Date();
        const next = button.dataset.next;
        try {
            const records = await BTDB.byIndex("attendance", "date", App.todayKey());
            const own = records.filter((record) => record.employeeId === user.employeeId).sort((a, b) => (a.timeIn || "").localeCompare(b.timeIn || ""));
            let active = [...own].reverse().find((record) => record.timeIn && !record.timeOut);
            if (nextAction(active) !== next) {
                await refresh();
                throw new Error("Your attendance status changed. Please try again.");
            }
            if (next === "Time In") {
                const schedules = (await BTDB.byIndex("schedules", "employeeId", user.employeeId)).filter((schedule) => schedule.active && schedule.branchId === user.branchId);
                const weekday = now.toLocaleDateString("en-US", { weekday: "short" });
                const schedule = schedules.find((item) => item.days.includes(weekday));
                const currentClock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                const lateMinutes = schedule && currentClock > schedule.startTime
                    ? Math.max(0, Math.round((new Date(`2000-01-01T${currentClock}:00`) - new Date(`2000-01-01T${schedule.startTime}:00`)) / 60000)) : 0;
                const id = crypto.randomUUID ? crypto.randomUUID() : `attendance-${Date.now()}-${Math.random().toString(16).slice(2)}`;
                active = { id, employeeId: user.employeeId, name: user.name, branchId: user.branchId, date: App.todayKey(), timeIn: now.toISOString(), status: "on-duty", late: lateMinutes > 0, lateMinutes };
                await BTDB.put("attendance", active);
                if (!(await BTDB.get("attendance", id))) throw new Error("Attendance was not saved. Please try again.");
            } else {
                if (!active) throw new Error("No active shift was found. Please refresh and try again.");
                const property = ({ "Time Out": "timeOut" })[next];
                if (!property) throw new Error("That attendance action is unavailable. Please refresh and try again.");
                active[property] = now.toISOString();
                active.status = "complete";
                active.updatedAt = now.toISOString();
                await BTDB.put("attendance", active);
            }
            await refresh();
            App.toast(`${next} recorded at ${App.formatTime(now)}`);
        } catch (error) {
            App.toast(error.message || "Could not save attendance. Please try again.");
        } finally {
            button.disabled = false;
        }
    });

    document.getElementById("undo-action").addEventListener("click", async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
            const records = (await BTDB.byIndex("attendance", "date", App.todayKey())).filter((record) => record.employeeId === user.employeeId).sort((a, b) => (a.timeIn || "").localeCompare(b.timeIn || ""));
            const latest = [...records].reverse().find((record) => record.timeIn || record.timeOut);
            if (!latest) return;
            const fields = ["timeOut", "timeIn"];
            const field = fields.find((key) => latest[key]);
            if (!field) return;
            if (field === "timeIn") await BTDB.remove("attendance", latest.id);
            else {
                delete latest[field];
                latest.status = "on-duty";
                latest.updatedAt = new Date().toISOString();
                await BTDB.put("attendance", latest);
            }
            await refresh();
            App.toast("Last attendance action undone.");
        } catch (error) {
            App.toast(error.message || "Could not undo the last attendance action. Please try again.");
        } finally {
            button.disabled = false;
        }
    });

    updateClock();
    window.setInterval(updateClock, 30000);
    try {
        await refresh();
    } catch (error) {
        App.toast(error.message || "Could not load the dashboard. Please try again.");
    }
});
