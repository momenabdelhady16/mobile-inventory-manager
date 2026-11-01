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
    const input = document.createElement("input");

    if (id) input.id = id;
    if (name) input.name = name;
    input.type = type;
    input.classList.add("input-field", "input-field--edit");
    if (formId) input.setAttribute("form", formId);
    if (label) input.setAttribute("aria-label", label);
    if (required) input.required = true;
    input.dataset.valueType = valueType;

    if (value !== undefined && value !== null) input.value = value;

    return input;
}
