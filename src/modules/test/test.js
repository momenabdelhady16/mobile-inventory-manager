// Pure validation and consistency rules. This module does not access the DOM,
// storage, or application state; callers provide snapshots and handle actions.

const NUMERIC_FIELD_NAMES = new Set(["price", "quantity"]);

function issue(code, field, extra = {}) {
    return { code, field, ...extra };
}

function toNumber(value) {
    if (typeof value === "string" && value.trim() === "") return 0;
    if (typeof value !== "number" && typeof value !== "string") return NaN;
    const number = Number(value);
    return Number.isFinite(number) ? number : NaN;
}

function trimIfText(value) {
    return typeof value === "string" ? value.trim() : value;
}

function isPlainObject(value) {
    if (typeof value !== "object" || value === null) return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

function normalizeEntry(entryValues) {
    const normalized = Object.create(null);
    for (const [fieldName, value] of Object.entries(entryValues)) {
        if (NUMERIC_FIELD_NAMES.has(fieldName)) {
            const number = toNumber(value);
            normalized[fieldName] = Number.isFinite(number) ? number : value;
        } else {
            normalized[fieldName] = trimIfText(value);
        }
    }
    return normalized;
}

function checkEntry(entryValues, catalog = null) {
    const issues = [];
    const data = normalizeEntry(entryValues);

    for (const fieldName of ["brand", "model"]) {
        const value = data[fieldName];
        if (typeof value !== "string" || value.trim() === "") {
            issues.push(issue("REQUIRED", fieldName));
        }
    }

    if (catalog && typeof data.brand === "string" && data.brand !== "") {
        if (!Object.hasOwn(catalog, data.brand)) {
            issues.push(issue("UNKNOWN_BRAND", "brand"));
        }
    }
    if (
        catalog &&
        typeof data.brand === "string" &&
        typeof data.model === "string" &&
        data.model !== "" &&
        Object.hasOwn(catalog, data.brand) &&
        !catalog[data.brand].includes(data.model)
    ) {
        issues.push(issue("UNKNOWN_MODEL", "model"));
    }

    for (const fieldName of NUMERIC_FIELD_NAMES) {
        const value = toNumber(data[fieldName]);
        if (!Number.isFinite(value)) {
            issues.push(issue("NOT_A_NUMBER", fieldName));
            continue;
        }
        data[fieldName] = value;
        if (value < 0) issues.push(issue("NEGATIVE", fieldName));
        if (fieldName === "quantity" && !Number.isInteger(value)) {
            issues.push(issue("NOT_INTEGER", fieldName));
        }
    }

    return { data, issues };
}

function comparableModel(model) {
    return model.trim().toLowerCase();
}

function checkDuplicate(model, allEntries, excludeUUID) {
    const target = comparableModel(model);
    for (const [uuid, entry] of allEntries) {
        if (uuid === excludeUUID || typeof entry?.model !== "string") continue;
        if (comparableModel(entry.model) === target) return uuid;
    }
    return null;
}

export function checkLoaded(entryRecord, catalog = null) {
    const { uuid, raw, parsed } = entryRecord;
    if (!isPlainObject(parsed)) {
        return {
            uuid,
            raw,
            data: null,
            issues: [issue("UNREADABLE", "*")],
            next: "MARK_CORRUPTED",
        };
    }

    const checked = checkEntry(parsed, catalog);
    return {
        uuid,
        raw,
        data: checked.data,
        issues: checked.issues,
        next: checked.issues.length ? "MARK_CORRUPTED" : "RENDER",
    };
}

export function checkSubmission(entryValues, allEntries, uuid = null, catalog = {}) {
    if (!isPlainObject(entryValues)) {
        return {
            data: entryValues,
            issues: [issue("UNREADABLE", "*")],
            next: "SHOW_ERRORS",
        };
    }

    const { data, issues } = checkEntry(entryValues, catalog);
    if (typeof data.model === "string" && data.model.trim() !== "") {
        const duplicateUUID = checkDuplicate(data.model, allEntries, uuid);
        if (duplicateUUID) {
            issues.push(
                issue("DUPLICATE_MODEL", "model", {
                    existingUUID: duplicateUUID,
                }),
            );
        }
    }

    return {
        data,
        issues,
        next: issues.length ? "SHOW_ERRORS" : "SAVE",
    };
}

export function checkLoadedAll(entryRecords, catalog = null) {
    const results = entryRecords.map((entryRecord) => checkLoaded(entryRecord, catalog));
    const modelGroups = new Map();
    for (const result of results) {
        if (result.next !== "RENDER" || typeof result.data.model !== "string") {
            continue;
        }
        const key = comparableModel(result.data.model);
        const group = modelGroups.get(key) ?? [];
        group.push(result);
        modelGroups.set(key, group);
    }

    for (const group of modelGroups.values()) {
        if (group.length < 2) continue;
        for (const result of group) {
            result.issues.push(
                issue("DUPLICATE_MODEL", "model", {
                    conflictingUUIDs: group
                        .filter((candidate) => candidate.uuid !== result.uuid)
                        .map((candidate) => candidate.uuid),
                }),
            );
            result.next = "MARK_CORRUPTED";
        }
    }
    return results;
}

function sameValue(left, right) {
    if (Object.is(left, right)) return true;
    if (Array.isArray(left) || Array.isArray(right)) {
        return (
            Array.isArray(left) &&
            Array.isArray(right) &&
            left.length === right.length &&
            left.every((value, index) => sameValue(value, right[index]))
        );
    }
    if (!isPlainObject(left) || !isPlainObject(right)) return false;
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    return (
        leftKeys.length === rightKeys.length &&
        leftKeys.every(
            (key, index) =>
                key === rightKeys[index] && sameValue(left[key], right[key]),
        )
    );
}

function unique(values) {
    return [...new Set(values)];
}

export function checkSync(snapshot) {
    const storageUUIDs = unique(snapshot.storageUUIDs ?? []);
    const memoryUUIDs = unique(snapshot.memoryUUIDs ?? []);
    const corruptedUUIDs = unique(snapshot.corruptedUUIDs ?? []);
    const uiRows = snapshot.uiRows ?? (snapshot.uiUUIDs ?? []).map((uuid) => ({ uuid }));
    const uiUUIDs = uiRows.map((row) => row.uuid);
    const actions = [];

    const rowsByUUID = new Map();
    for (const row of uiRows) {
        const rows = rowsByUUID.get(row.uuid) ?? [];
        rows.push(row);
        rowsByUUID.set(row.uuid, rows);
    }
    for (const [uuid, rows] of rowsByUUID) {
        if (rows.length > 1) {
            actions.push({ type: "REMOVE_DUPLICATE_ROW", uuid, keepCount: 1 });
        }
    }

    const knownUUIDs = new Set([...memoryUUIDs, ...corruptedUUIDs]);
    for (const uuid of storageUUIDs) {
        if (!knownUUIDs.has(uuid)) actions.push({ type: "RELOAD", uuid });
    }
    for (const uuid of memoryUUIDs) {
        if (!storageUUIDs.includes(uuid)) actions.push({ type: "RESTORE", uuid });
    }
    for (const uuid of corruptedUUIDs) {
        if (!storageUUIDs.includes(uuid)) {
            actions.push({ type: "REMOVE_CORRUPTED", uuid });
        }
    }

    const currentUUIDs = new Set([...memoryUUIDs, ...corruptedUUIDs]);
    for (const uuid of currentUUIDs) {
        if (!uiUUIDs.includes(uuid)) actions.push({ type: "RENDER", uuid });
    }
    for (const uuid of unique(uiUUIDs)) {
        if (currentUUIDs.has(uuid)) continue;
        if (storageUUIDs.includes(uuid)) continue;
        const row = uiRows.find((candidate) => candidate.uuid === uuid);
        if (isPlainObject(row?.data)) {
            actions.push({ type: "ADD_AS_NEW", uuid, data: row.data });
        } else {
            actions.push({ type: "REMOVE_ROW", uuid });
        }
    }

    const memoryEntries = new Map(snapshot.memoryEntries ?? []);
    for (const row of uiRows) {
        if (!memoryEntries.has(row.uuid) || !row.data) continue;
        if (!sameValue(memoryEntries.get(row.uuid), row.data)) {
            actions.push({ type: "RENDER", uuid: row.uuid });
        }
    }

    return {
        inSync: actions.length === 0 && uiRows.length === currentUUIDs.size,
        actions,
    };
}

export { checkEntry, checkDuplicate, isPlainObject, normalizeEntry, toNumber };
