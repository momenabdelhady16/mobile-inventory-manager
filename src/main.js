import * as memory from "./modules/memory/memory.js";
import * as test from "./modules/test/test.js";
import * as ui from "./modules/ui/ui.js";

const logicFunctions = {
    save,
    deleteEntry,
    edit,
    cancel: cancelEdit,
    createModelSelect,
};

function createUUID() {
    return crypto.randomUUID();
}

async function init() {
    const [brands] = await memory.initMemory();
    const allEntries = await memory.getAll();
    const storedEntrySchema = await memory.getEntrySchema();
    const entrySchema = ui.initUI(
        logicFunctions,
        allEntries,
        brands,
        storedEntrySchema,
    );
    await memory.setEntrySchema(entrySchema);
}

async function save(entryData, uuid, record) {
    const existingEntryValues = uuid ? memory.getOne(uuid)[1] : {};
    if (!uuid) {
        uuid = createUUID();
    }
    await memory.upsert(uuid, { ...existingEntryValues, ...entryData });
    ui.renderRecord(memory.getOne(uuid), record);
}

async function deleteEntry(uuid, record) {
    await memory.removeOne(uuid);
    ui.removeRecord(record);
}

async function edit(uuid, record) {
    const entryData = memory.getOne(uuid);
    const [, entryValues] = entryData;
    const brands = await memory.getCatalog("brandDB");
    const models = await memory.getModelsByBrand(entryValues.brand);
    return ui.convertToEditMode(entryData, { brands, models }, record);
}

async function createModelSelect(brandName, currentSelect, context) {
    const models = await memory.getModelsByBrand(brandName);
    return ui.createModelSelect(models, currentSelect, context);
}

async function cancelEdit(uuid, record) {
    const entryData = memory.getOne(uuid);
    ui.renderRecord(entryData, record);
}

await init();
