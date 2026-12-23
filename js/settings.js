document.addEventListener("DOMContentLoaded", async () => {
    const body = `<section class="panel"><h2>Branches</h2><form id="branch-form" class="form-grid two"><div class="field"><label for="branch-name">Branch name</label><input id="branch-name" placeholder="For example, Manolo" required></div><div class="action-row"><button class="button" type="submit">ADD BRANCH</button></div></form><p class="muted" id="branch-message" role="status"></p><div class="table-wrap"><table><thead><tr><th>Branch</th><th>Status</th><th>Action</th></tr></thead><tbody id="branch-list"></tbody></table></div></section>
      <section class="panel"><h2>Backup and restore</h2><p class="muted">Export a backup before changing devices. Backups include branch, employee, schedule, attendance, payment confirmation, and account records.</p><div class="action-row"><button class="button" id="backup-button" type="button">DOWNLOAD BACKUP</button></div><hr class="divider"><div class="field"><label for="restore-file">Restore a BisdakTime backup</label><input id="restore-file" type="file" accept="application/json,.json"></div><div class="action-row"><button class="button secondary" id="restore-button" type="button">RESTORE BACKUP</button></div><p class="muted" id="backup-message" role="status"></p></section>
      <section class="panel"><h2>Local data</h2><p class="muted">This copy stores data in this browser on this device. It does not sync live between Manolo and Damilag. Use the backup file to move or protect records.</p><p class="muted" id="storage-summary"></p></section>`;
    const user = await App.start("settings", "Settings", body);
    if (!user) return;

    async function loadBranches() {
        const branches = await BTDB.all("branches");
        document.getElementById("branch-list").innerHTML = branches.length ? branches.map((branch) => `<tr><td>${App.escapeHtml(branch.name)}</td><td><span class="badge ${branch.active ? "good" : "warn"}">${branch.active ? "Active" : "Inactive"}</span></td><td><button class="button secondary small" data-toggle-branch="${App.escapeHtml(branch.id)}">${branch.active ? "Deactivate" : "Activate"}</button></td></tr>`).join("") : '<tr><td colspan="3" class="empty">No branches found.</td></tr>';
        document.querySelectorAll("[data-toggle-branch]").forEach((button) => button.addEventListener("click", async () => {
            const branch = await BTDB.get("branches", button.dataset.toggleBranch);
            if (branch) {
                await BTDB.put("branches", { ...branch, active: !branch.active });
                await loadBranches();
            }
        }));
        document.getElementById("storage-summary").textContent = `${(await BTDB.all("employees")).length} employee record(s) · ${(await BTDB.all("attendance")).length} attendance record(s)`;
    }

    document.getElementById("branch-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const name = document.getElementById("branch-name").value.trim();
        const id = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        const existing = await BTDB.get("branches", id);
        if (!name || !id || existing) {
            document.getElementById("branch-message").textContent = existing ? "That branch already exists." : "Enter a valid branch name.";
            return;
        }
        await BTDB.put("branches", { id, name, active: true });
        document.getElementById("branch-name").value = "";
        document.getElementById("branch-message").textContent = "Branch added.";
        await loadBranches();
    });

    document.getElementById("backup-button").addEventListener("click", async () => {
        const data = await BTDB.exportAll();
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `bisdaktime-backup-${App.todayKey()}.json`;
        link.click();
        URL.revokeObjectURL(url);
        document.getElementById("backup-message").textContent = "Backup downloaded.";
    });

    document.getElementById("restore-button").addEventListener("click", async () => {
        const file = document.getElementById("restore-file").files[0];
        const message = document.getElementById("backup-message");
        if (!file) { message.textContent = "Choose a backup file first."; return; }
        if (!window.confirm("Restoring replaces the data currently stored in this browser. Continue?")) return;
        try {
            const payload = JSON.parse(await file.text());
            await BTDB.restore(payload);
            message.textContent = "Backup restored. Refreshing the page…";
            window.setTimeout(() => window.location.reload(), 700);
        } catch (error) { message.textContent = error.message || "Could not restore this backup."; }
    });

    await loadBranches();
});
