import { createFieldInput } from "./input-field.js";
import { createSelectField, selectOption } from "./select.js";

const editTemplate = document.querySelector("#edit-template");
const doneTemplate = document.querySelector("#done-template");
const cancelTemplate = document.querySelector("#cancel-template");
const deleteTemplate = document.querySelector("#delete-template");
const actionTemplates = {
    edit: editTemplate,
    done: doneTemplate,
    cancel: cancelTemplate,
    delete: deleteTemplate,
};
const cellTemplate = document.createElement("td");
cellTemplate.classList.add("records-table__cell");

export function createRecordRow(
    entryData,
    fields,
    mode,
    editConfiguration = {},
) {
    const [uuid, entryValues] = entryData;
    const record = createRecordElement(uuid);
    record.dataset.entryData = JSON.stringify(entryValues ?? {});

    appendRecordDataCells(record, fields, entryValues, mode, editConfiguration);
    appendRecordActionButtons(
        record,
        getAccessibleNamesByAction(entryValues, mode),
    );

    return record;
}

function createRecordElement(uuid) {
    const record = document.createElement("tr");
    record.classList.add("records-table__row");
    record.dataset.uuid = uuid;
    return record;
}

function appendRecordDataCells(
    record,
    fields,
    entryValues,
    mode,
    editConfiguration,
) {
    for (const field of fields) {
        const value = entryValues[field.name];
        const cell =
            mode === "edit"
                ? createEditableCell(field, value, editConfiguration)
                : createDisplayCell(field, value);
        record.appendChild(cell);
    }
}

function createDisplayCell(field, value) {
    const cell = createDataCell(field);
    cell.appendChild(document.createTextNode(formatValue(value)));
    return cell;
}

function createEditableCell(field, value, editConfiguration) {
    const cell = createDataCell(field);
    cell.classList.add("records-table__cell--edit");
    const editor = createEditor(field, value, editConfiguration);
    if (editor) cell.appendChild(editor);
    return cell;
}

function createDataCell(field) {
    const cell = cellTemplate.cloneNode(true);
    cell.dataset.label = field.label;
    cell.dataset.field = field.name;
    return cell;
}

function createEditor(
    field,
    value,
    { sourceControls = new Map(), optionGroups = {} } = {},
) {
    const sourceControl = sourceControls.get(field.name);
    if (sourceControl?.tagName === "SELECT") {
        const optionGroup = sourceControl.dataset.optionsGroup;
        const options =
            optionGroups?.[optionGroup] ??
            [...sourceControl.options]
                .map((option) => option.value)
                .filter(Boolean);
        const select = createSelectField("edit", field.name, options);
        select.name = field.name;
        select.required = sourceControl.required;
        select.setAttribute("form", "edit-form");
        select.setAttribute("aria-label", field.label);
        copySelectMetadata(sourceControl, select);
        select.dataset.valueType = field.valueType;
        if (value !== undefined && value !== null && value !== "") {
            selectOption(select, value);
        } else {
            select.value = "";
        }
        return select;
    }

    const input = createFieldInput({
        id: `edit-${field.name}`,
        name: field.name,
        type: field.editorType,
        value,
        valueType: field.valueType,
        formId: "edit-form",
        label: field.label,
        required: sourceControl?.required ?? false,
    });
    for (const attributeName of ["min", "max", "step"]) {
        if (sourceControl?.hasAttribute(attributeName)) {
            input.setAttribute(
                attributeName,
                sourceControl.getAttribute(attributeName),
            );
        }
    }
    return input;
}

function copySelectMetadata(sourceControl, select) {
    for (const key of ["optionsGroup", "dependsOn", "valueType"]) {
        if (sourceControl.dataset[key]) {
            select.dataset[key] = sourceControl.dataset[key];
        }
    }
}

function appendRecordActionButtons(record, accessibleNamesByAction) {
    const actionsCell = cellTemplate.cloneNode(true);
    actionsCell.classList.add("records-table__actions");
    for (const [actionName, accessibleName] of Object.entries(
        accessibleNamesByAction,
    )) {
        const template = actionTemplates[actionName];
        const actionButton = template?.content.querySelector(
            `[data-action="${actionName}"]`,
        );
        if (!actionButton) {
            throw new Error(`Missing button template for action: ${actionName}`);
        }
        const button = actionButton.cloneNode(true);
        button.setAttribute("aria-label", accessibleName);
        actionsCell.appendChild(button);
    }
    record.appendChild(actionsCell);
}

function getAccessibleNamesByAction(entryValues, mode) {
    const deviceName = getDeviceName(entryValues);
    if (mode === "edit") {
        return {
            done: `Save changes to ${deviceName}`,
            cancel: `Cancel editing ${deviceName}`,
        };
    }

    return {
        edit: `Edit ${deviceName}`,
        delete: `Delete ${deviceName}`,
    };
}

function getDeviceName(entryValues) {
    return (
        [entryValues.brand, entryValues.model].filter(Boolean).join(" ") ||
        "this mobile"
    );
}

function formatValue(value) {
    if (value === undefined || value === null) return "";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "object") return JSON.stringify(value);
    return `${value}`;
}
