(function () {
    const NAV = [
        ["dashboard", "Dashboard", "dashboard.html", ["Admin", "Manager", "Employee"]],
        ["attendance", "Attendance", "attendance.html", ["Admin", "Manager", "Employee"]],
        ["employees", "Employees", "employees.html", ["Admin", "Manager"]],
        ["schedules", "Schedules", "schedules.html", ["Admin", "Manager"]],
        ["reports", "Reports", "reports.html", ["Admin", "Manager", "Employee"]],
        ["profile", "Profile", "profile.html", ["Admin", "Manager", "Employee"]],
        ["settings", "Settings", "settings.html", ["Admin"]]
    ];
    const PAGE_ROLES = {
        dashboard: ["Admin", "Manager", "Employee"], attendance: ["Admin", "Manager", "Employee"],
        employees: ["Admin", "Manager"], schedules: ["Admin", "Manager"], reports: ["Admin", "Manager", "Employee"], profile: ["Admin", "Manager", "Employee"], settings: ["Admin"]
    };

    async function start(activePage, title, body) {
        const root = document.getElementById("app-root");
        if (root && title && body) root.innerHTML = shell(activePage, title, body);
        await BTDB.init();
        const user = await Auth.currentUser();
        if (!user) {
            window.location.href = "login.html";
            return null;
        }
        if (!PAGE_ROLES[activePage]?.includes(user.role)) {
            window.location.href = "dashboard.html";
            return null;
        }
        const [branch, employeeMatches] = await Promise.all([
            BTDB.get("branches", user.branchId),
            user.role === "Employee"
                ? BTDB.byIndex("employees", "employeeId", user.employeeId)
                : Promise.resolve([])
        ]);
        const employee = employeeMatches[0];
        const branchName = branch?.name || "Unassigned";
        document.getElementById("user-name").textContent = user.name;
        setAvatar(document.querySelector(".user-avatar"), user);
        document.getElementById("user-role").textContent = user.role === "Employee"
            ? `${user.role} · ${branchName} · ${employee?.employeeType || "Regular"}`
            : `${user.role} · ${branchName}`;
        document.querySelectorAll("[data-role-nav]").forEach((link) => {
            if (!link.dataset.roleNav.split(",").includes(user.role)) link.hidden = true;
        });
        document.querySelectorAll("[data-page]").forEach((link) => {
            if (link.dataset.page === activePage) link.setAttribute("aria-current", "page");
        });
        document.getElementById("logout-button").addEventListener("click", () => Auth.logout());
        document.getElementById("menu-button")?.addEventListener("click", () => {
            document.querySelector(".app-nav").classList.toggle("nav-open");
        });
        document.querySelectorAll("[data-logout]").forEach((button) => button.addEventListener("click", () => Auth.logout()));
        return user;
    }

    function todayKey(date = new Date()) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    }

    function formatTime(value) {
        return value ? new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "—";
    }

    function formatDate(value) {
        return new Date(`${value}T12:00:00`).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
    }

    function setAvatar(node, user) {
        if (!node) return;
        node.replaceChildren();
        if (user?.profilePicture) {
            const image = document.createElement("img");
            image.src = user.profilePicture;
            image.alt = `${user.name || "User"} profile picture`;
            node.append(image);
        } else {
            node.textContent = (user?.name || "?").trim().charAt(0).toUpperCase();
        }
    }

    function toast(message) {
        const node = document.getElementById("toast");
        if (!node) return;
        node.textContent = message;
        node.classList.add("visible");
        clearTimeout(toast.timer);
        toast.timer = setTimeout(() => node.classList.remove("visible"), 2600);
    }

    function shell(activePage, title, body) {
        return `<div class="app-layout">
          <header class="app-topbar"><button id="menu-button" class="icon-button" type="button" aria-label="Open navigation">☰</button>
            <a class="app-brand" href="dashboard.html"><span class="brand-dot">B</span><span>BisdakTime</span></a>
            <button class="top-logout" data-logout type="button">Log out</button></header>
          <aside class="app-nav"><div class="nav-user"><div class="user-avatar">${title.slice(0, 1)}</div><div><strong id="user-name">Loading…</strong><small id="user-role"></small></div></div>
            <nav aria-label="Main navigation">${NAV.map(([key, label, href, roles]) => `<a data-page="${key}" data-role-nav="${roles.join(",")}" href="${href}"><span class="nav-glyph" aria-hidden="true">${({ dashboard: "⌂", attendance: "◷", employees: "♙", schedules: "▦", reports: "▤", profile: "○", settings: "⚙" })[key]}</span>${label}</a>`).join("")}</nav>
            <button class="nav-logout" id="logout-button" type="button">Log out</button></aside>
          <main class="app-content"><div class="page-heading"><p class="app-kicker">BISDAK VAPESHOP</p><h1>${title}</h1></div>${body}</main>
          <div class="toast" id="toast" role="status" aria-live="polite"></div>
        </div>`;
    }

    window.openLogin = () => { window.location.href = "pages/login.html"; };
    window.App = { start, todayKey, formatTime, formatDate, escapeHtml, setAvatar, toast, shell };
})();
