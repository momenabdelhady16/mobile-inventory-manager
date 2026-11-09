import * as memory from "./modules/memory/memory.js";
import * as test from "./modules/test/test.js";
import * as ui from "./modules/ui/ui.js";

const SYNC_INTERVAL_MS = 5000;
const logicFunctions = {
    save,
    deleteEntry,
    edit,
    cancel: cancelEdit,
    createModelSelect,
};

let validationCatalog = {};
let isSaving = false;
let isSyncing = false;
let isEditing = false;

function createUUID() {
    return crypto.randomUUID();
}

async function startApp() {
    const { brands, entries } = await memory.initMemory();
    validationCatalog = await memory.getValidationCatalog();
    const checkedEntries = test.checkLoadedAll(entries, validationCatalog);
    const validEntries = [];

    for (const checked of checkedEntries) {
        if (checked.next === "RENDER") {
            memory.putInMap(checked.uuid, checked.data);
            validEntries.push([checked.uuid, checked.data]);
        } else {
            memory.addCorrupted(
                checked.uuid,
                checked.raw,
                checked.issues,
                checked.data,
            );
        }
    }

    const storedEntrySchema = await memory.getEntrySchema();
    const entrySchema = ui.initUI(
        logicFunctions,
        validEntries,
        brands,
        storedEntrySchema,
        checkedEntries.map((entry) => [entry.uuid, entry.data ?? {}]),
    );
    await memory.setEntrySchema(entrySchema);

    for (const corruptedEntry of memory.getCorruptedEntries()) {
        ui.renderCorruptedRecord(corruptedEntry);
    }
    refreshCorruptedState();
    window.setInterval(() => void syncCycle(), SYNC_INTERVAL_MS);
}

async function save(entryData, uuid, record) {
    if (isSaving) return false;
    isSaving = true;
    const form = document.querySelector(uuid ? "#edit-form" : "#add-form");

    try {
        const existingEntry = uuid
            ? (await memory.getAllEntries()).find(([entryUUID]) => entryUUID === uuid)?.[1] ??
              memory.getCorruptedEntries().find((entry) => entry.uuid === uuid)?.data ??
              {}
            : {};
        const candidate = { ...existingEntry, ...entryData };
        const checked = test.checkSubmission(
            candidate,
            await memory.getAllEntries(),
            uuid,
            validationCatalog,
        );

        if (checked.next !== "SAVE") {
            ui.showValidationIssues(form, checked.issues);
            return false;
        }

        const entryUUID = uuid ?? createUUID();
        if (!(await memory.commitEntry(entryUUID, checked.data))) {
            ui.showValidationIssues(form, [
                { code: "STORAGE_FAILURE", field: "*" },
            ]);
            return false;
        }

        memory.removeFromCorrupted(entryUUID);
        ui.clearValidationIssues(form);
        ui.renderRecord(memory.getEntry(entryUUID), record);
        refreshCorruptedState();
        isEditing = false;
        return true;
    } catch {
        ui.showValidationIssues(form, [{ code: "STORAGE_FAILURE", field: "*" }]);
        return false;
    } finally {
        isSaving = false;
    }
}

async function deleteEntry(uuid, record) {
    try {
        await memory.removeOne(uuid);
        ui.removeRecord(record);
        refreshCorruptedState();
    } catch {
        // Keep the row visible when persistent deletion fails.
    }
}

async function edit(uuid, record) {
    const corruptedEntry = memory
        .getCorruptedEntries()
        .find((entry) => entry.uuid === uuid);
    const entryValues =
        (await memory.getAllEntries()).find(([entryUUID]) => entryUUID === uuid)?.[1] ??
        corruptedEntry?.data ??
        {};
    const catalogs = {
        brands: await memory.getCatalog("brandDB"),
        models: await memory.getModelsByBrand(entryValues.brand),
    };
    isEditing = true;
    return ui.convertToEditMode(
        [uuid, entryValues],
        catalogs,
        record,
        corruptedEntry?.issues ?? [],
    );
}

async function createModelSelect(brandName, currentSelect, context) {
    const models = await memory.getModelsByBrand(brandName);
    return ui.createModelSelect(models, currentSelect, context);
}

async function cancelEdit(uuid, record) {
    const corruptedEntry = memory
        .getCorruptedEntries()
        .find((entry) => entry.uuid === uuid);
    if (corruptedEntry) ui.renderCorruptedRecord(corruptedEntry);
    else ui.renderRecord(memory.getEntry(uuid), record);
    isEditing = false;
}

function refreshCorruptedState() {
    ui.updateCorruptedState(memory.getCorruptedEntries().length);
}

async function syncCycle() {
    if (isSyncing || isSaving || isEditing) return;
    isSyncing = true;
    try {
        const snapshot = await memory.getSnapshot();
        const uiRows = ui.getRowSnapshot();
        const result = test.checkSync({
            storageUUIDs: [...snapshot.storage.keys()],
            memoryUUIDs: [...snapshot.map.keys()],
            corruptedUUIDs: [...snapshot.corrupted.keys()],
            memoryEntries: [...snapshot.map.entries()],
            uiRows,
        });
        for (const action of result.actions) {
            await applySyncAction(action);
        }
        refreshCorruptedState();
    } catch {
        // A failed storage read is retried on the next scheduled cycle.
    } finally {
        isSyncing = false;
    }
}

async function applySyncAction(action) {
    switch (action.type) {
        case "REMOVE_DUPLICATE_ROW":
            ui.removeDuplicateRows(action.uuid);
            break;
        case "RELOAD":
            await reloadAndValidate(action.uuid);
            break;
        case "RESTORE": {
            const entryValues = memory.getEntry(action.uuid)[1];
            if (entryValues) await memory.commitEntry(action.uuid, entryValues);
            break;
        }
        case "REMOVE_CORRUPTED":
            memory.removeFromCorrupted(action.uuid);
            ui.removeRows(action.uuid);
            break;
        case "RENDER": {
            const corruptedEntry = memory
                .getCorruptedEntries()
                .find((entry) => entry.uuid === action.uuid);
            if (corruptedEntry) ui.renderCorruptedRecord(corruptedEntry);
            else ui.renderRecord(memory.getEntry(action.uuid));
            break;
        }
        case "REMOVE_ROW":
            ui.removeRows(action.uuid);
            break;
        case "ADD_AS_NEW":
            await addOrphanRowAsNew(action.uuid, action.data);
            break;
        default:
            break;
    }
}

async function reloadAndValidate(uuid) {
    const storedEntry = await memory.reloadOne(uuid);
    let checked = test.checkLoaded(storedEntry, validationCatalog);
    if (checked.next === "RENDER") {
        const submission = test.checkSubmission(
            checked.data,
            await memory.getAllEntries(),
            uuid,
            validationCatalog,
        );
        if (submission.next !== "SAVE") {
            checked = { ...checked, data: submission.data, issues: submission.issues, next: "MARK_CORRUPTED" };
        }
    }
    if (checked.next === "RENDER") {
        memory.putInMap(uuid, checked.data);
        ui.renderRecord(memory.getEntry(uuid));
    } else {
        memory.addCorrupted(uuid, checked.raw, checked.issues, checked.data);
        ui.renderCorruptedRecord({ ...checked, data: checked.data });
    }
}

async function addOrphanRowAsNew(oldUUID, entryData) {
    const checked = test.checkSubmission(
        entryData,
        await memory.getAllEntries(),
        null,
        validationCatalog,
    );
    const newUUID = createUUID();
    if (checked.next === "SAVE") {
        const saved = await memory.commitEntry(newUUID, checked.data);
        if (saved) ui.renderRecord(memory.getEntry(newUUID));
        else ui.showValidationIssues(document.querySelector("#add-form"), [
            { code: "STORAGE_FAILURE", field: "*" },
        ]);
    } else {
        ui.showValidationIssues(document.querySelector("#add-form"), checked.issues);
    }
    ui.removeRows(oldUUID);
}

await startApp();
