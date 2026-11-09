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
        clearControlIssue(event.target);
        await updateDependentSelects(
            event.target,
            addForm,
            "add",
            createModelSelect,
        );
    });

    addForm.addEventListener("reset", async () => {
        addForm.querySelectorAll(".field-error-tooltip").forEach((tooltip) => tooltip.remove());
        for (const control of addForm.elements) {
            control.classList.remove("input-field--error");
            control.removeAttribute("aria-invalid");
            control.removeAttribute("aria-describedby");
        }
        const modelSelect = addForm.querySelector("#add-model");
        await createModelSelect("", modelSelect, "add");
    });

    addForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const entryData = readFormValues(event.currentTarget);
        if (await save(entryData)) addForm.reset();
    });

    addForm.addEventListener("click", async (event) => {
        const openButton = event.target.closest("[data-open-existing]");
        if (!openButton) return;
        const uuid = openButton.dataset.openExisting;
        const record = [...recordsBody.querySelectorAll(".records-table__row")].find(
            (candidate) => candidate.dataset.uuid === uuid,
        );
        if (!record) return;
        if (editingRecord) {
            await cancel(editingRecord.dataset.uuid, editingRecord);
        }
        editingRecord = await edit(uuid, record);
    });

    editForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const record = event.submitter?.closest("tr") ?? editingRecord;
        if (!record) return;
        const uuid = record.dataset.uuid;
        const entryData = readFormValues(event.currentTarget);
        if (await save(entryData, uuid, record)) editingRecord = undefined;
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
            if (editingRecord && editingRecord !== record) {
                await cancel(editingRecord.dataset.uuid, editingRecord);
                editingRecord = undefined;
            }
            await deleteEntry(uuid, record);
            if (editingRecord === record) editingRecord = undefined;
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
        clearControlIssue(event.target);

        await updateDependentSelects(
            event.target,
            record,
            "edit",
            createModelSelect,
        );
        updateEditActionLabels(record);
    });
}

function clearControlIssue(control) {
    control.classList.remove("input-field--error");
    control.removeAttribute("aria-invalid");
    control.removeAttribute("aria-describedby");
    const container = control.parentElement;
    container?.classList.remove("records-table__cell--error");
    container?.removeAttribute("aria-describedby");
    container?.removeAttribute("tabindex");
    container?.querySelectorAll(".field-error-tooltip").forEach((tooltip) => tooltip.remove());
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
    for (const control of form.elements) {
        if (
            control.name &&
            control.dataset.valueType === "number" &&
            values[control.name] !== ""
        ) {
            values[control.name] = Number(values[control.name]);
        }
    }
    return values;
}
