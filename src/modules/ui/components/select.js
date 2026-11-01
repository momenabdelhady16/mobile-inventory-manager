export function createSelectField(context = "", fieldName = "", optionValues = []) {
    const selectElement = document.createElement("select");
    const optionTemplate = document.createElement("option");
    selectElement.setAttribute("id", `${context}-${fieldName}`);
    selectElement.classList.add("input-field");
    if (context === "edit") {
        selectElement.classList.add("input-field--edit");
    }
    if (context === "add") {
        const placeholder = optionTemplate.cloneNode(true);
        placeholder.setAttribute("value", "");
        placeholder.setAttribute("disabled", "");
        placeholder.setAttribute("selected", "");
        placeholder.textContent = "Choose Option";
        selectElement.appendChild(placeholder);
    }
    for (const optionValue of optionValues) {
        const option = optionTemplate.cloneNode(true);
        option.setAttribute("value", optionValue);
        option.textContent = optionValue;
        selectElement.appendChild(option);
    }
    return selectElement;
}

export function selectOption(selectElement, value) {
    const hasValue = [...selectElement.options].some(
        (option) => option.value === value,
    );
    if (!hasValue) {
        const legacyOption = document.createElement("option");
        legacyOption.value = value;
        legacyOption.textContent = value;
        legacyOption.dataset.legacy = "true";
        selectElement.appendChild(legacyOption);
    }
    selectElement.value = value;
    return selectElement;
}
