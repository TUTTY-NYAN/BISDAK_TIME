document.addEventListener("DOMContentLoaded", async () => {
    const body = `<section class="panel"><h2>Account details</h2><div class="profile-details"><div><span class="muted">Name</span><strong id="profile-name"></strong></div><div><span class="muted">Employee ID</span><strong id="profile-id"></strong></div><div><span class="muted">Role</span><strong id="profile-role"></strong></div><div><span class="muted">Branch</span><strong id="profile-branch"></strong></div><div id="profile-employment-type-row" hidden><span class="muted">Employment type</span><strong id="profile-employment-type"></strong></div></div></section>
      <section class="panel"><h2>Profile picture</h2><div class="profile-picture-editor"><div class="profile-picture-preview user-avatar" id="profile-picture-preview"></div><form id="profile-picture-form" class="form-grid"><div class="field"><label for="profile-picture-input">Choose picture</label><input id="profile-picture-input" type="file" accept="image/jpeg,image/png,image/webp" required></div><div class="action-row"><button class="button" id="save-profile-picture" type="submit">SAVE PICTURE</button></div></form></div><p class="muted" id="profile-picture-message" role="status"></p></section>
      <section class="panel"><h2>Edit name</h2><form id="name-form" class="form-grid"><div class="field"><label for="profile-name-input">Full name</label><input id="profile-name-input" type="text" maxlength="100" autocomplete="name" required></div><div class="action-row"><button class="button" id="save-profile-name" type="submit">SAVE NAME</button></div></form><p class="muted" id="name-message" role="status"></p></section>
      <section class="panel"><h2>Change password</h2><form id="password-form" class="form-grid"><div class="field"><label for="current-password">Current password</label><input id="current-password" type="password" autocomplete="current-password" required></div><div class="field"><label for="new-password">New password</label><input id="new-password" type="password" minlength="8" autocomplete="new-password" required></div><div class="field"><label for="confirm-password">Confirm new password</label><input id="confirm-password" type="password" minlength="8" autocomplete="new-password" required></div><div class="action-row"><button class="button" type="submit">UPDATE PASSWORD</button></div></form><p class="muted" id="password-message" role="status"></p></section>`;
    const user = await App.start("profile", "Profile", body);
    if (!user) return;
    const [branch, employeeMatches] = await Promise.all([
        BTDB.get("branches", user.branchId),
        user.role === "Employee"
            ? BTDB.byIndex("employees", "employeeId", user.employeeId)
            : Promise.resolve([])
    ]);
    document.getElementById("profile-name").textContent = user.name;
    document.getElementById("profile-id").textContent = user.employeeId;
    document.getElementById("profile-role").textContent = user.role;
    document.getElementById("profile-branch").textContent = branch?.name || "Unassigned";
    if (user.role === "Employee") {
        const employee = employeeMatches.find((record) => record.userId === user.id) || employeeMatches[0];
        document.getElementById("profile-employment-type-row").hidden = false;
        document.getElementById("profile-employment-type").textContent = employee?.employeeType || "Regular";
    }
    const picturePreview = document.getElementById("profile-picture-preview");
    const pictureInput = document.getElementById("profile-picture-input");
    const pictureForm = document.getElementById("profile-picture-form");
    const pictureMessage = document.getElementById("profile-picture-message");
    App.setAvatar(picturePreview, user);

    function resizeProfilePicture(file) {
        return new Promise((resolve, reject) => {
            if (!file.type.startsWith("image/")) {
                reject(new Error("Choose a JPG, PNG, or WebP image."));
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                reject(new Error("Choose an image smaller than 5 MB."));
                return;
            }
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("Could not read that image."));
            reader.onload = () => {
                const image = new Image();
                image.onerror = () => reject(new Error("That image is not supported."));
                image.onload = () => {
                    const size = 256;
                    const canvas = document.createElement("canvas");
                    canvas.width = size;
                    canvas.height = size;
                    const context = canvas.getContext("2d");
                    const scale = Math.max(size / image.width, size / image.height);
                    const width = image.width * scale;
                    const height = image.height * scale;
                    context.fillStyle = "#ffffff";
                    context.fillRect(0, 0, size, size);
                    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
                    resolve(canvas.toDataURL("image/jpeg", 0.82));
                };
                image.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }

    pictureInput.addEventListener("change", () => {
        const file = pictureInput.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            picturePreview.replaceChildren();
            const image = document.createElement("img");
            image.src = reader.result;
            image.alt = "Profile picture preview";
            picturePreview.append(image);
        };
        reader.readAsDataURL(file);
    });

    pictureForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const saveButton = document.getElementById("save-profile-picture");
        const file = pictureInput.files?.[0];
        pictureMessage.textContent = "";
        if (!file) {
            pictureMessage.textContent = "Choose a picture first.";
            return;
        }
        saveButton.disabled = true;
        try {
            const profilePicture = await resizeProfilePicture(file);
            const account = await BTDB.get("users", user.id);
            if (!account?.active || account.employeeId !== user.employeeId) throw new Error("Your account could not be verified. Sign in again.");
            const employeeRecords = await BTDB.byIndex("employees", "employeeId", user.employeeId);
            const employee = employeeRecords.find((record) => record.userId === user.id) || employeeRecords[0];
            if (employee?.userId && employee.userId !== user.id) throw new Error("Your employee profile could not be verified. Contact an Admin.");
            const updatedAt = new Date().toISOString();
            await BTDB.put("users", { ...account, profilePicture, updatedAt });
            if (employee) await BTDB.put("employees", { ...employee, profilePicture, updatedAt });
            user.profilePicture = profilePicture;
            App.setAvatar(document.querySelector(".user-avatar"), user);
            App.setAvatar(picturePreview, user);
            pictureMessage.textContent = "Profile picture updated.";
            pictureForm.reset();
        } catch (error) {
            pictureMessage.textContent = error.message || "Could not update your profile picture.";
        } finally {
            saveButton.disabled = false;
        }
    });
    const nameForm = document.getElementById("name-form");
    const nameInput = document.getElementById("profile-name-input");
    nameInput.value = user.name;
    nameForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const saveButton = document.getElementById("save-profile-name");
        const message = document.getElementById("name-message");
        const name = nameInput.value.trim();
        message.textContent = "";
        if (!name) {
            message.textContent = "Enter your name.";
            return;
        }
        saveButton.disabled = true;
        try {
            const account = await BTDB.get("users", user.id);
            if (!account?.active || account.employeeId !== user.employeeId) throw new Error("Your account could not be verified. Sign in again.");
            const employeeRecords = await BTDB.byIndex("employees", "employeeId", user.employeeId);
            const employee = employeeRecords.find((record) => record.userId === user.id) || employeeRecords[0];
            if (employee?.userId && employee.userId !== user.id) throw new Error("Your employee profile could not be verified. Contact an Admin.");

            const updatedAt = new Date().toISOString();
            await BTDB.put("users", { ...account, name, updatedAt });
            if (employee) await BTDB.put("employees", { ...employee, name, updatedAt });
            user.name = name;
            document.getElementById("profile-name").textContent = name;
            document.getElementById("user-name").textContent = name;
            App.setAvatar(document.querySelector(".user-avatar"), user);
            message.textContent = "Name updated.";
        } catch (error) {
            message.textContent = error.message || "Could not update your name.";
        } finally {
            saveButton.disabled = false;
        }
    });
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
