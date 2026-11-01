export function createFieldInput({
    id,
    name,
    type = "text",
    value,
    valueType = "string",
    formId = "",
    label = "",
    required = false,
}) {
    const input =
        type === "textarea"
            ? document.createElement("textarea")
            : document.createElement("input");

    if (id) input.id = id;
    if (name) input.name = name;
    if (type !== "textarea") input.type = type;
    input.classList.add("input-field", "input-field--edit");
    if (formId) input.setAttribute("form", formId);
    if (label) input.setAttribute("aria-label", label);
    if (required) input.required = true;
    input.dataset.valueType = valueType;

    if (type === "checkbox") {
        input.checked = valueType === "boolean"
            ? Boolean(value)
            : value === "true";
        input.value = valueType === "string" ? `${value ?? "true"}` : "true";
    } else if (value !== undefined && value !== null) {
        input.value =
            type === "textarea" ? JSON.stringify(value, null, 2) : value;
    }

    return input;
}
