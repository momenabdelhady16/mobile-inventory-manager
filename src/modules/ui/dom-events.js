export function initEvents({
    save,
    deleteEntry,
    edit,
    cancel,
    createModelSelect,
}) {
    const addForm = document.querySelector("#add-form");
    const editForm = document.querySelector("#edit-form");
    const recordsBody = document.querySelector(".records-table__body");
    const themeToggle = document.querySelector("#theme-toggle");
    let editingRecord;

    themeToggle.addEventListener("click", () => {
        const isDarkTheme =
            document.documentElement.dataset.theme === "dark";

        document.documentElement.dataset.theme = isDarkTheme
            ? "light"
            : "dark";
    });

    addForm.addEventListener("change", async (event) => {
        if (event.target.tagName !== "SELECT") return;
        await updateDependentSelects(
            event.target,
            addForm,
            "add",
            createModelSelect,
        );
    });

    addForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const entryData = readFormValues(event.currentTarget);
        if (!entryData) return;
        await save(entryData);
    });

    editForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const record = event.submitter?.closest("tr") ?? editingRecord;
        if (!record) return;
        const uuid = record.dataset.uuid;
        const entryData = readFormValues(event.currentTarget);
        if (!entryData) return;
        await save(entryData, uuid, record);
        editingRecord = undefined;
    });

    recordsBody.addEventListener("click", async (event) => {
        const actionButton = event.target.closest(
            ".records-table__action--delete, .records-table__action--edit, .records-table__action--cancel",
        );
        if (!actionButton) return;
        const record = actionButton.closest("tr");
        if (!record) return;
        const uuid = record.dataset.uuid;

        if (actionButton.matches(".records-table__action--delete")) {
            await deleteEntry(uuid, record);
        } else if (actionButton.matches(".records-table__action--edit")) {
            if (editingRecord) {
                await cancel(editingRecord.dataset.uuid, editingRecord);
            }
            editingRecord = await edit(uuid, record);
        } else if (actionButton.matches(".records-table__action--cancel")) {
            await cancel(uuid, record);
            editingRecord = undefined;
        }
    });

    recordsBody.addEventListener("change", async (event) => {
        if (event.target.tagName !== "SELECT") return;
        const record = event.target.closest("tr");
        if (!record) return;

        await updateDependentSelects(
            event.target,
            record,
            "edit",
            createModelSelect,
        );
        updateEditActionLabels(record);
    });
}

async function updateDependentSelects(
    sourceSelect,
    scope,
    context,
    createModelSelect,
) {
    const dependentSelects = [
        ...scope.querySelectorAll("select[data-depends-on]"),
    ].filter((select) => select.dataset.dependsOn === sourceSelect.name);

    for (const dependentSelect of dependentSelects) {
        await createModelSelect(
            sourceSelect.value,
            dependentSelect,
            context,
        );
    }
}

function updateEditActionLabels(record) {
    const brand = record.querySelector("select[name='brand']")?.value;
    const model = record.querySelector("select[name='model']")?.value;
    const deviceName =
        [brand, model].filter(Boolean).join(" ") || "this mobile";
    record
        .querySelector(".records-table__action--done")
        ?.setAttribute("aria-label", `Save changes to ${deviceName}`);
    record
        .querySelector(".records-table__action--cancel")
        ?.setAttribute("aria-label", `Cancel editing ${deviceName}`);
}

function readFormValues(form) {
    const values = Object.fromEntries(new FormData(form));
    let hasInvalidJson = false;

    for (const control of form.elements) {
        if (!control.name) continue;
        control.setCustomValidity("");

        if (control.type === "checkbox") {
            values[control.name] =
                control.dataset.valueType === "string"
                    ? control.checked
                        ? control.value
                        : "false"
                    : control.checked;
            continue;
        }

        if (
            control.dataset.valueType === "number" &&
            values[control.name] !== ""
        ) {
            values[control.name] = Number(values[control.name]);
        } else if (
            control.dataset.valueType === "object" ||
            control.dataset.valueType === "array"
        ) {
            try {
                values[control.name] = JSON.parse(values[control.name]);
            } catch {
                control.setCustomValidity(
                    `Enter valid JSON for ${control.name}.`,
                );
                hasInvalidJson = true;
            }
        }
    }

    if (hasInvalidJson) {
        form.reportValidity();
        return null;
    }
    return values;
}
