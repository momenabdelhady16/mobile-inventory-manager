import * as domEV from "./dom-events.js";
import * as render from "./dom-renderer.js";

export function initUI(
    logicFunctions,
    allEntries,
    brands,
    storedEntrySchema,
    schemaEntries = allEntries,
) {
    const entrySchema = render.initTable(allEntries, storedEntrySchema, schemaEntries);
    renderAll(allEntries);
    render.initSelects(brands);
    domEV.initEvents(logicFunctions);
    return entrySchema;
}

export function renderAll(allEntries) {
    render.showAll(allEntries);
}

export function renderRecord(entryData, record) {
    render.showRecord(entryData, record);
}

export function renderCorruptedRecord(entry) {
    render.showCorruptedRecord(entry);
}

export function removeRecord(record) {
    render.removeRecord(record);
}

export function removeRows(uuid) {
    render.removeRows(uuid);
}

export function removeDuplicateRows(uuid) {
    render.removeDuplicateRows(uuid);
}

export function getRowSnapshot() {
    return render.getRowSnapshot();
}

export function showValidationIssues(form, issues) {
    render.showValidationIssues(form, issues);
}

export function clearValidationIssues(form) {
    render.clearValidationIssues(form);
}

export function updateCorruptedState(count) {
    render.updateCorruptedState(count);
}

export function convertToEditMode(entryData, catalogs, record, issues = []) {
    return render.edit(entryData, catalogs, record, issues);
}

export function createModelSelect(models, currentSelect, context) {
    return render.createModelSelect(models, currentSelect, context);
}
