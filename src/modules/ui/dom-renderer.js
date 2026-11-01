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
let dataFields = [];

export function initTable(allEntries, storedEntrySchema = {}) {
    const schema = deriveEntrySchema(allEntries, storedEntrySchema);
    dataFields = deriveRenderableFields(allEntries, schema.fields);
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

export function showRecord(entryData, record) {
    const updatedRecord = createRecordRow(entryData, dataFields, "view");
    if (record) {
        record.replaceWith(updatedRecord);
    } else {
        recordsBody.appendChild(updatedRecord);
    }
    updateInventorySummary();
}

export function removeRecord(record) {
    if (!record) return;
    record.remove();
    updateInventorySummary();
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

export function edit(entryData, optionGroups, record) {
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
    const fields = storedFields.length
        ? mergeDiscoveredFields(storedFields, [...fieldNames])
        : discoverInitialFieldOrder(
              allEntries,
              [...fieldNames],
              identityName,
          ).map(
              (name) => ({ name, render: true }),
          );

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

function deriveRenderableFields(allEntries, schemaFields) {
    return schemaFields.filter((field) => field.render).map(({ name }) => {
        const values = allEntries
            .map(([, entryValues]) => entryValues[name])
            .filter((value) => value !== undefined && value !== null);
        const sourceControl = [...addForm.elements].find(
            (control) => control.name === name,
        );
        const valueType = inferValueType(values, sourceControl);

        return {
            name,
            label: getFieldLabel(name),
            valueType,
            editorType: inferEditorType(sourceControl, valueType),
        };
    });
}

function discoverInitialFieldOrder(
    allEntries,
    discoveredFieldNames,
    identityName,
) {
    const mostCompleteEntry = allEntries.reduce(
        (mostComplete, [, entryValues]) =>
            Object.keys(entryValues).length > Object.keys(mostComplete).length
                ? entryValues
                : mostComplete,
        {},
    );
    const observedFieldNames = mergeFieldNames(
        Object.keys(mostCompleteEntry).filter(
            (name) => name !== identityName,
        ),
        discoveredFieldNames,
    );
    const formFieldNames = [...addForm.elements]
        .map((control) => control.name)
        .filter(Boolean);

    return insertMissingFieldsByNeighbors(observedFieldNames, formFieldNames);
}

function mergeFieldNames(preferredFieldNames, additionalFieldNames) {
    return [...new Set([...preferredFieldNames, ...additionalFieldNames])];
}

function insertMissingFieldsByNeighbors(fieldNames, suggestedOrder) {
    const orderedFieldNames = [...fieldNames];

    for (const [index, fieldName] of suggestedOrder.entries()) {
        if (orderedFieldNames.includes(fieldName)) continue;

        const nextKnownField = suggestedOrder
            .slice(index + 1)
            .find((name) => orderedFieldNames.includes(name));
        if (nextKnownField) {
            orderedFieldNames.splice(
                orderedFieldNames.indexOf(nextKnownField),
                0,
                fieldName,
            );
            continue;
        }

        const previousKnownField = suggestedOrder
            .slice(0, index)
            .reverse()
            .find((name) => orderedFieldNames.includes(name));
        const insertionIndex = previousKnownField
            ? orderedFieldNames.indexOf(previousKnownField) + 1
            : orderedFieldNames.length;
        orderedFieldNames.splice(insertionIndex, 0, fieldName);
    }

    return orderedFieldNames;
}

function inferValueType(values, sourceControl) {
    if (values.length === 0) {
        return sourceControl?.type === "checkbox" ? "boolean" : "string";
    }

    const valueTypes = new Set(
        values.map((value) => {
            if (Array.isArray(value)) return "array";
            return typeof value;
        }),
    );
    return valueTypes.size === 1 ? valueTypes.values().next().value : "string";
}

function inferEditorType(sourceControl, valueType) {
    if (sourceControl?.tagName === "SELECT") return "select";
    if (valueType === "boolean") return "checkbox";
    if (valueType === "object" || valueType === "array") return "textarea";
    if (valueType === "number") return "number";
    if (sourceControl?.type) return sourceControl.type;
    return "text";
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
