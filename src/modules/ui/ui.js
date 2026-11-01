import * as domEV from "./dom-events.js";
import * as render from "./dom-renderer.js";

export function initUI(
    logicFunctions,
    allEntries,
    brands,
    storedEntrySchema,
) {
    const entrySchema = render.initTable(allEntries, storedEntrySchema);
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

export function removeRecord(record) {
    render.removeRecord(record);
}

export function convertToEditMode(entryData, catalogs, record) {
    return render.edit(entryData, catalogs, record);
}

export function createModelSelect(models, currentSelect, context) {
    return render.createModelSelect(models, currentSelect, context);
}
