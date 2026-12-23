(function () {
    const SESSION_KEY = "bisdakTimeSession";
    const makeId = () => crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    function makeSalt() {
        return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    }

    async function passwordHash(password, salt) {
        const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
        const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 120000, hash: "SHA-256" }, key, 256);
        return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join("");
    }

    async function createFirstAdmin({ name, employeeId, password, branchId }) {
        const [users, existingUsers, existingEmployees] = await Promise.all([
            BTDB.all("users"),
            BTDB.byIndex("users", "employeeId", employeeId.trim()),
            BTDB.byIndex("employees", "employeeId", employeeId.trim())
        ]);
        if (users.some((user) => user.role === "Admin" && user.active)) throw new Error("An active admin account already exists.");
        if (existingUsers.length) throw new Error("That Employee ID already has a login account. Choose a new Employee ID.");
        if (existingEmployees.length) throw new Error("That Employee ID is already assigned to an employee. Choose a new Employee ID.");
        const salt = makeSalt();
        const user = {
            id: makeId(), employeeId: employeeId.trim(), name: name.trim(), role: "Admin",
            branchId, salt, passwordHash: await passwordHash(password, salt), active: true,
            createdAt: new Date().toISOString()
        };
        await BTDB.put("users", user);
        sessionStorage.setItem(SESSION_KEY, user.id);
        return user;
    }

    async function login(employeeId, password, portal = "employee") {
        const matches = await BTDB.byIndex("users", "employeeId", employeeId.trim());
        const user = matches[0];
        if (!user || !user.active) throw new Error("Employee ID or password is incorrect.");
        if (await passwordHash(password, user.salt) !== user.passwordHash) throw new Error("Employee ID or password is incorrect.");
        if (portal === "admin" && user.role !== "Admin") throw new Error("This account is not an Admin account. Choose Employee Portal.");
        if (portal === "employee" && user.role === "Admin") throw new Error("Admin accounts must use Admin Portal.");
        sessionStorage.setItem(SESSION_KEY, user.id);
        return user;
    }

    async function currentUser() {
        const id = sessionStorage.getItem(SESSION_KEY);
        if (!id) return null;
        const user = await BTDB.get("users", id);
        return user?.active ? user : null;
    }

    function logout() {
        sessionStorage.removeItem(SESSION_KEY);
        window.location.href = "../pages/login.html";
    }

    async function addUser({ employeeId, name, role, branchId, password }) {
        const [duplicateUsers, duplicateEmployees] = await Promise.all([
            BTDB.byIndex("users", "employeeId", employeeId.trim()),
            BTDB.byIndex("employees", "employeeId", employeeId.trim())
        ]);
        if (duplicateUsers.length) throw new Error("That Employee ID already has a login account.");
        if (duplicateEmployees.length) throw new Error("That Employee ID is already assigned to an employee.");
        const salt = makeSalt();
        return BTDB.put("users", {
            id: makeId(), employeeId: employeeId.trim(), name: name.trim(), role, branchId,
            salt, passwordHash: await passwordHash(password, salt), active: true,
            createdAt: new Date().toISOString()
        });
    }

    async function changePassword(user, currentPassword, nextPassword) {
        const stored = await BTDB.get("users", user.id);
        if (!stored || !stored.active) throw new Error("This account is unavailable.");
        if (await passwordHash(currentPassword, stored.salt) !== stored.passwordHash) throw new Error("Current password is incorrect.");
        if (nextPassword.length < 8) throw new Error("Use a password with at least 8 characters.");
        const salt = makeSalt();
        await BTDB.put("users", { ...stored, salt, passwordHash: await passwordHash(nextPassword, salt), updatedAt: new Date().toISOString() });
    }

    window.Auth = { createFirstAdmin, login, currentUser, logout, addUser, changePassword };
})();
