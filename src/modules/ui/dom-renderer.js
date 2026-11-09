import { createSelectField, selectOption } from "./components/select.js";
import { createRecordRow } from "./components/record.js";

const recordsBody = document.querySelector(".records-table__body");
const headerRow = document.querySelector(".records-table__header-row");
const actionsHeader = document.querySelector("#actions");
const addForm = document.querySelector("#add-form");
const brandSelectMount = document.querySelector("#brand-select-mount");
const inventorySummary = document.querySelector("#inventory-summary");
const inventoryEmpty = document.querySelector("#inventory-empty");
const inventoryTable = document.querySelector(".records-table");
const corruptedSummary = document.querySelector("#corrupted-count");
const addFieldset = document.querySelector("#add-fieldset");
let dataFields = [];

export function initTable(allEntries, storedEntrySchema = {}, schemaEntries = allEntries) {
    const schema = deriveEntrySchema(schemaEntries, storedEntrySchema);
    dataFields = deriveRenderableFields(schema.fields);
    renderTableHeader(dataFields);
    return schema;
}

export function initSelects(brands) {
    const brandSelect = createSelectField("add", "brand", brands);
    brandSelect.setAttribute("name", "brand");
    brandSelect.dataset.optionsGroup = brandSelectMount.dataset.optionsGroup;
    brandSelect.setAttribute("aria-label", getFieldLabel("brand"));
    brandSelectMount.replaceWith(brandSelect);

    const modelSelectMount = document.querySelector("#add-model");
    createModelSelect([], modelSelectMount, "add");
}

export function showAll(allEntries) {
    for (const entryData of allEntries) {
        recordsBody.appendChild(createRecordRow(entryData, dataFields, "view"));
    }
    updateInventorySummary();
}

export function showRecord(entryData, record, issues = []) {
    const updatedRecord = createRecordRow(entryData, dataFields, "view");
    applyRecordIssues(updatedRecord, issues);
    if (record) {
        record.replaceWith(updatedRecord);
    } else {
        recordsBody.appendChild(updatedRecord);
    }
    updateInventorySummary();
}

export function showCorruptedRecord(entry) {
    const updatedRecord = createRecordRow(
        [entry.uuid, entry.data ?? {}],
        dataFields,
        "view",
    );
    updatedRecord.classList.add("records-table__row--corrupted");
    applyRecordIssues(updatedRecord, entry.issues ?? []);
    if (entry.issues?.some((entryIssue) => entryIssue.field === "*")) {
        const identifier = document.createElement("span");
        identifier.className = "records-table__corruption-id";
        identifier.textContent = `UUID: ${entry.uuid}`;
        updatedRecord.querySelector(".records-table__actions")?.prepend(identifier);
    }
    const previousRecord = findRecord(entry.uuid);
    if (previousRecord) previousRecord.replaceWith(updatedRecord);
    else recordsBody.appendChild(updatedRecord);
    updateInventorySummary();
}

export function removeRecord(record) {
    if (!record) return;
    record.remove();
    updateInventorySummary();
}

export function removeRows(uuid) {
    for (const record of findRecords(uuid)) removeRecord(record);
}

export function removeDuplicateRows(uuid) {
    const duplicateRows = findRecords(uuid);
    for (const duplicate of duplicateRows.slice(1)) duplicate.remove();
    updateInventorySummary();
}

export function getRowSnapshot() {
    return [...recordsBody.querySelectorAll(".records-table__row")].map((record) => {
        let data = null;
        try {
            data = JSON.parse(record.dataset.entryData ?? "null");
        } catch {
            data = null;
        }
        return { uuid: record.dataset.uuid, data };
    });
}

export function showValidationIssues(form, issues) {
    clearValidationIssues(form);
    for (const entryIssue of issues) {
        const control = [...form.elements].find(
            (element) => element.name === entryIssue.field,
        );
        if (control) {
            control.classList.add("input-field--error");
            control.setAttribute("aria-invalid", "true");
            const tooltip = createErrorTooltip(entryIssue);
            tooltip.id = `form-error-${entryIssue.field}-${crypto.randomUUID()}`;
            control.setAttribute("aria-describedby", tooltip.id);
            control.insertAdjacentElement("afterend", tooltip);
        } else if (entryIssue.field === "*") {
            const tooltip = createErrorTooltip(entryIssue);
            tooltip.classList.add("field-error-tooltip--form");
            form.prepend(tooltip);
        }
    }
    const firstInvalid = form.querySelector('[aria-invalid="true"]');
    firstInvalid?.focus({ preventScroll: true });
}

export function clearValidationIssues(form) {
    for (const control of form.elements) {
        control.classList.remove("input-field--error");
        control.removeAttribute("aria-invalid");
        control.removeAttribute("aria-describedby");
    }
    form.querySelectorAll(".field-error-tooltip").forEach((tooltip) => tooltip.remove());
}

export function updateCorruptedState(count) {
    if (corruptedSummary) {
        corruptedSummary.hidden = count === 0;
        corruptedSummary.textContent = `⚠ ${count} corrupted ${count === 1 ? "entry" : "entries"}.`;
    }
    if (addFieldset) addFieldset.disabled = count > 0;
}

export function createModelSelect(models, currentSelect, context) {
    const selectedModel = currentSelect.value;
    const modelSelect = createSelectField(context, currentSelect.name, models);
    modelSelect.name = currentSelect.name;
    modelSelect.required = currentSelect.required;
    const formId = currentSelect.getAttribute("form");
    if (formId) modelSelect.setAttribute("form", formId);
    modelSelect.setAttribute(
        "aria-label",
        currentSelect.getAttribute("aria-label") ||
            getFieldLabel(currentSelect.name),
    );
    copySelectMetadata(currentSelect, modelSelect);
    if (models.includes(selectedModel)) {
        selectOption(modelSelect, selectedModel);
    }
    currentSelect.replaceWith(modelSelect);
    return modelSelect;
}

export function edit(entryData, optionGroups, record, issues = []) {
    if (!record) return;
    const sourceControls = new Map(
        [...addForm.elements]
            .filter((control) => control.name)
            .map((control) => [control.name, control]),
    );
    const editRecord = createRecordRow(entryData, dataFields, "edit", {
        sourceControls,
        optionGroups,
    });
    applyRecordIssues(editRecord, issues);
    record.replaceWith(editRecord);
    updateInventorySummary();
    return editRecord;
}

function copySelectMetadata(sourceSelect, targetSelect) {
    for (const key of ["optionsGroup", "dependsOn", "valueType"]) {
        if (sourceSelect.dataset[key]) {
            targetSelect.dataset[key] = sourceSelect.dataset[key];
        }
    }
}

function deriveEntrySchema(allEntries, storedEntrySchema) {
    const identityName = storedEntrySchema.identity?.name || "uuid";
    const fieldNames = new Set();
    for (const [, entryValues] of allEntries) {
        for (const fieldName of Object.keys(entryValues)) {
            if (fieldName !== identityName) fieldNames.add(fieldName);
        }
    }

    const storedFields = Array.isArray(storedEntrySchema.fields)
        ? storedEntrySchema.fields
        : [];
    const formFieldNames = [...addForm.elements]
        .map((control) => control.name)
        .filter((name) => name && name !== identityName);
    const fields = storedFields.length
        ? mergeDiscoveredFields(storedFields, [...fieldNames])
        : [...new Set([...formFieldNames, ...fieldNames])].map((name) => ({
              name,
              render: true,
          }));

    return {
        identity: { name: "uuid", render: false },
        fields,
    };
}

function mergeDiscoveredFields(storedFields, discoveredFieldNames) {
    const fieldsByName = new Map(
        storedFields.map((field) => [field.name, { ...field }]),
    );
    for (const name of discoveredFieldNames) {
        if (!fieldsByName.has(name)) {
            fieldsByName.set(name, { name, render: true });
        }
    }
    return [...fieldsByName.values()];
}

function deriveRenderableFields(schemaFields) {
    return schemaFields.filter((field) => field.render).map(({ name }) => {
        const sourceControl = [...addForm.elements].find(
            (control) => control.name === name,
        );
        const valueType = sourceControl?.dataset.valueType || "string";

        return {
            name,
            label: getFieldLabel(name),
            valueType,
            editorType:
                sourceControl?.tagName === "SELECT"
                    ? "select"
                    : sourceControl?.type || "text",
        };
    });
}

function renderTableHeader(fields) {
    for (const header of headerRow.querySelectorAll("th")) {
        if (header !== actionsHeader) header.remove();
    }

    for (const field of fields) {
        const header = document.createElement("th");
        header.className = "records-table__header";
        header.scope = "col";
        header.textContent = field.label;
        headerRow.insertBefore(header, actionsHeader);
    }
}

function getFieldLabel(fieldName) {
    return fieldName
        .replace(/([a-z\d])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function updateInventorySummary() {
    const entryCount = recordsBody.querySelectorAll(
        ".records-table__row",
    ).length;
    inventorySummary.textContent = `${entryCount} inventory ${
        entryCount === 1 ? "entry" : "entries"
    }.`;
    inventoryEmpty.hidden = entryCount > 0;
    inventoryTable.hidden = entryCount === 0;
}

function findRecord(uuid) {
    return findRecords(uuid)[0] ?? null;
}

function findRecords(uuid) {
    return [...recordsBody.querySelectorAll(".records-table__row")].filter(
        (record) => record.dataset.uuid === uuid,
    );
}

function applyRecordIssues(record, issues) {
    for (const entryIssue of issues) {
        record.classList.add("records-table__row--corrupted");
        const actionsCell = record.querySelector(".records-table__actions");
        const fieldCell = [...record.querySelectorAll(".records-table__cell")].find(
            (cell) => cell.dataset.field === entryIssue.field,
        );
        const target = entryIssue.field === "*" ? actionsCell : fieldCell ?? actionsCell;
        if (!target) continue;
        target.classList.add("records-table__cell--error");
        target.tabIndex = 0;
        const tooltip = createErrorTooltip(entryIssue);
        tooltip.id = `row-error-${record.dataset.uuid}-${entryIssue.field}`;
        target.setAttribute("aria-describedby", tooltip.id);
        const control = target.querySelector("input, select, textarea");
        if (control) {
            control.classList.add("input-field--error");
            control.setAttribute("aria-invalid", "true");
            control.setAttribute("aria-describedby", tooltip.id);
        }
        target.appendChild(tooltip);
    }
}

function createErrorTooltip(entryIssue) {
    const tooltip = document.createElement("span");
    tooltip.className = "field-error-tooltip";
    tooltip.setAttribute("role", "tooltip");
    tooltip.appendChild(document.createTextNode(issueMessage(entryIssue)));
    if (entryIssue.existingUUID) {
        const action = document.createElement("button");
        action.type = "button";
        action.className = "field-error-tooltip__action";
        action.dataset.openExisting = entryIssue.existingUUID;
        action.textContent = "Edit existing entry";
        tooltip.appendChild(action);
    }
    return tooltip;
}

function issueMessage(entryIssue) {
    const fieldLabel = getFieldLabel(entryIssue.field);
    switch (entryIssue.code) {
        case "REQUIRED": return `${fieldLabel} is required.`;
        case "NOT_A_NUMBER": return `${fieldLabel} must be a valid number.`;
        case "NEGATIVE": return `${fieldLabel} must be 0 or greater.`;
        case "NOT_INTEGER": return `${fieldLabel} must be a whole number.`;
        case "DUPLICATE_MODEL": return "This model already exists. Edit the existing entry to update its data.";
        case "UNKNOWN_BRAND": return "Choose a brand from the available list.";
        case "UNKNOWN_MODEL": return "Choose a model that belongs to the selected brand.";
        case "UNREADABLE": return "This entry is corrupted and cannot be read.";
        case "STORAGE_FAILURE": return "The entry could not be saved. Check browser storage and try again.";
        default: return `${fieldLabel} is invalid.`;
    }
}
