document.addEventListener("DOMContentLoaded", async () => {
    const body = `<section class="panel"><h2>Account details</h2><div class="profile-details"><div><span class="muted">Name</span><strong id="profile-name"></strong></div><div><span class="muted">Employee ID</span><strong id="profile-id"></strong></div><div><span class="muted">Role</span><strong id="profile-role"></strong></div><div><span class="muted">Branch</span><strong id="profile-branch"></strong></div></div></section>
      <section class="panel"><h2>Change password</h2><form id="password-form" class="form-grid"><div class="field"><label for="current-password">Current password</label><input id="current-password" type="password" autocomplete="current-password" required></div><div class="field"><label for="new-password">New password</label><input id="new-password" type="password" minlength="8" autocomplete="new-password" required></div><div class="field"><label for="confirm-password">Confirm new password</label><input id="confirm-password" type="password" minlength="8" autocomplete="new-password" required></div><div class="action-row"><button class="button" type="submit">UPDATE PASSWORD</button></div></form><p class="muted" id="password-message" role="status"></p></section>`;
    const user = await App.start("profile", "Profile", body);
    if (!user) return;
    const branch = await BTDB.get("branches", user.branchId);
    document.getElementById("profile-name").textContent = user.name;
    document.getElementById("profile-id").textContent = user.employeeId;
    document.getElementById("profile-role").textContent = user.role;
    document.getElementById("profile-branch").textContent = branch?.name || "Unassigned";
    const form = document.getElementById("password-form");
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const current = document.getElementById("current-password").value;
        const next = document.getElementById("new-password").value;
        const confirm = document.getElementById("confirm-password").value;
        const message = document.getElementById("password-message");
        if (next !== confirm) { message.textContent = "The new passwords do not match."; return; }
        try {
            await Auth.changePassword(user, current, next);
            message.textContent = "Password updated.";
            form.reset();
        } catch (error) { message.textContent = error.message || "Could not update the password."; }
    });
});
