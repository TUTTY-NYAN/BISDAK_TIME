(function () {
    const DB_NAME = "bisdakTimeDB";
    const DB_VERSION = 2;
    let dbPromise;

    function open() {
        if (dbPromise) return dbPromise;
        dbPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = () => {
                const db = request.result;
                const ensure = (name, options) => db.objectStoreNames.contains(name)
                    ? request.transaction.objectStore(name)
                    : db.createObjectStore(name, options);
                const users = ensure("users", { keyPath: "id" });
                if (!users.indexNames.contains("employeeId")) users.createIndex("employeeId", "employeeId", { unique: true });
                const employees = ensure("employees", { keyPath: "id" });
                if (!employees.indexNames.contains("employeeId")) employees.createIndex("employeeId", "employeeId", { unique: true });
                if (!employees.indexNames.contains("branchId")) employees.createIndex("branchId", "branchId");
                const branches = ensure("branches", { keyPath: "id" });
                const attendance = ensure("attendance", { keyPath: "id" });
                for (const [name, key] of [["employeeId", "employeeId"], ["branchId", "branchId"], ["date", "date"]]) {
                    if (!attendance.indexNames.contains(name)) attendance.createIndex(name, key);
                }
                const schedules = ensure("schedules", { keyPath: "id" });
                if (!schedules.indexNames.contains("employeeId")) schedules.createIndex("employeeId", "employeeId");
                if (!schedules.indexNames.contains("branchId")) schedules.createIndex("branchId", "branchId");
                ensure("settings", { keyPath: "id" });
                const audit = ensure("audit", { keyPath: "id" });
                if (!audit.indexNames.contains("date")) audit.createIndex("date", "date");
                ensure("payments", { keyPath: "id" });
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        return dbPromise;
    }

    async function transaction(storeNames, mode, work) {
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(storeNames, mode);
            let result;
            try { result = work(tx); } catch (error) { reject(error); return; }
            tx.oncomplete = () => resolve(result?.result ?? result);
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error("Database transaction was cancelled."));
        });
    }

    function requestResult(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function init() {
        const db = await open();
        const tx = db.transaction("branches", "readwrite");
        const store = tx.objectStore("branches");
        const existing = await requestResult(store.getAll());
        if (!existing.length) {
            store.put({ id: "manolo", name: "Manolo", active: true });
            store.put({ id: "damilag", name: "Damilag", active: true });
        }
        return db;
    }

    async function all(name) {
        const db = await open();
        return requestResult(db.transaction(name, "readonly").objectStore(name).getAll());
    }

    async function get(name, id) {
        const db = await open();
        return requestResult(db.transaction(name, "readonly").objectStore(name).get(id));
    }

    async function byIndex(name, index, value) {
        const db = await open();
        return requestResult(db.transaction(name, "readonly").objectStore(name).index(index).getAll(value));
    }

    async function put(name, value) {
        const db = await open();
        return requestResult(db.transaction(name, "readwrite").objectStore(name).put(value));
    }

    async function remove(name, id) {
        const db = await open();
        return requestResult(db.transaction(name, "readwrite").objectStore(name).delete(id));
    }

    async function deleteAttendanceRecord(id, audit) {
        return transaction(["attendance", "audit"], "readwrite", (tx) => {
            tx.objectStore("attendance").delete(id);
            tx.objectStore("audit").put(audit);
        });
    }

    async function removeEmployeeRecord(id, employeeId, userId) {
        return transaction(["employees", "users", "schedules"], "readwrite", (tx) => {
            tx.objectStore("employees").delete(id);
            if (userId) tx.objectStore("users").delete(userId);
            const schedules = tx.objectStore("schedules");
            const request = schedules.index("employeeId").getAll(employeeId);
            request.onsuccess = () => request.result.forEach((schedule) => schedules.delete(schedule.id));
        });
    }

    async function exportAll() {
        const names = ["users", "employees", "branches", "attendance", "schedules", "settings", "audit", "payments"];
        const data = {};
        for (const name of names) data[name] = await all(name);
        return { app: "BisdakTime", version: 1, exportedAt: new Date().toISOString(), data };
    }

    async function restore(payload) {
        if (!payload || payload.app !== "BisdakTime" || payload.version !== 1 || !payload.data) {
            throw new Error("This file is not a supported BisdakTime backup.");
        }
        const requiredNames = ["users", "employees", "branches", "attendance", "schedules", "settings", "audit"];
        if (requiredNames.some((name) => !Array.isArray(payload.data[name]))) {
            const missing = requiredNames.find((name) => !Array.isArray(payload.data[name]));
            throw new Error(`Backup is missing ${missing} data.`);
        }
        if (payload.data.payments !== undefined && !Array.isArray(payload.data.payments)) {
            throw new Error("Backup contains invalid payment data.");
        }
        const names = [...requiredNames, "payments"];
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(names, "readwrite");
            for (const name of names) {
                const store = tx.objectStore(name);
                store.clear();
                (payload.data[name] || []).forEach((item) => store.put(item));
            }
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error("Restore was cancelled."));
        });
    }

    window.BTDB = { init, all, get, byIndex, put, remove, deleteAttendanceRecord, removeEmployeeRecord, exportAll, restore };
})();
