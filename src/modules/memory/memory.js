import { storage } from "./storage.js";
import { DB } from "./storage.js";

const randomMemory = new Map();
const ENTRY_KEY_PREFIX = "mob-inv:";
const CATALOG_KEY_PREFIX = "DB:mob-inv:";
const ENTRY_SCHEMA_KEY = `${CATALOG_KEY_PREFIX}entrySchema`;
const LEGACY_ENTRY_FIELD_ORDER_KEY = `${CATALOG_KEY_PREFIX}entryFieldOrder`;
const ENTRY_KEY_PREFIX_LENGTH = ENTRY_KEY_PREFIX.length;
const corrupted = new Map();

const BRAND_CATALOG_KEY = "brandDB";
const MODEL_CATALOG_KEY = "modelDB";

const BRAND_SEED = [
    "Apple",
    "Samsung",
    "Google",
    "Xiaomi",
    "Huawei",
    "OnePlus",
    "Oppo",
];

const MODEL_SEED = [
    {
        Apple: [
            "iPhone 17",
            "iPhone 17 Pro",
            "iPhone 17 Pro Max",
            "iPhone 18 Pro",
            "iPhone 18 Pro Max",
        ],
    },
    {
        Samsung: [
            "Galaxy S22 Ultra",
            "Galaxy S23 Ultra",
            "Galaxy S24 Ultra",
            "Galaxy S25 Ultra",
            "Galaxy S26 Ultra",
        ],
    },
    {
        Google: [
            "Pixel 8 Pro",
            "Pixel 9 Pro",
            "Pixel 9 Pro XL",
            "Pixel 10 Pro",
            "Pixel 10 Pro XL",
            "Pixel 11 Pro",
            "Pixel 11 Pro XL",
        ],
    },
    {
        Xiaomi: [
            "13",
            "13 Ultra",
            "14",
            "14 Ultra",
            "15",
            "15 Ultra",
            "17",
            "17 Ultra",
        ],
    },
    {
        Huawei: [
            "P60 Pro",
            "Mate 60 Pro",
            "Pura 70 Ultra",
            "Mate 70 Pro",
            "Pura 80 Pro",
            "Pura 80 Ultra",
            "Mate 80 Pro",
        ],
    },
    { OnePlus: ["10 Pro", "11", "12", "13", "15"] },
    {
        Oppo: [
            "Find X6 Pro",
            "Find X7 Ultra",
            "Find X8",
            "Find X8 Pro",
            "Find X8 Ultra",
            "Find X9",
            "Find X9 Pro",
            "Find X9 Ultra",
        ],
    },
];

export async function initMemory() {
    await DB.removeDB(`${CATALOG_KEY_PREFIX}${BRAND_CATALOG_KEY}`);
    await DB.removeDB(`${CATALOG_KEY_PREFIX}${MODEL_CATALOG_KEY}`);
    await setCatalog(BRAND_CATALOG_KEY, BRAND_SEED);
    await setCatalog(MODEL_CATALOG_KEY, MODEL_SEED);
    const [brands, models, entries] = await Promise.all([
        getCatalog(BRAND_CATALOG_KEY),
        getCatalog(MODEL_CATALOG_KEY),
        loadStoredEntries(),
    ]);
    return { brands, models, entries };
}

export async function getCatalog(catalogKey) {
    const catalog = JSON.parse(
        await DB.getDB(`${CATALOG_KEY_PREFIX}${catalogKey}`),
    );
    return catalog;
}

export async function setCatalog(catalogKey, catalogValue) {
    await DB.setDB(
        `${CATALOG_KEY_PREFIX}${catalogKey}`,
        JSON.stringify(catalogValue),
    );
}

export async function loadStoredEntries() {
    const keys = (await storage.keys()).filter((key) =>
        key.startsWith(ENTRY_KEY_PREFIX),
    );
    const storedEntries = [];
    for (const storageKey of keys) {
        const uuid = storageKey.slice(ENTRY_KEY_PREFIX_LENGTH);
        const raw = await storage.get(storageKey);
        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch {
            parsed = null;
        }
        storedEntries.push({ uuid, raw, parsed });
    }
    return storedEntries;
}

// Compatibility name retained for older callers. Startup uses the explicit
// raw-data loader above so validation happens before any entry enters memory.
export async function loadData() {
    return loadStoredEntries();
}

export async function reloadOne(uuid) {
    const raw = await storage.get(`${ENTRY_KEY_PREFIX}${uuid}`);
    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch {
        parsed = null;
    }
    return { uuid, raw, parsed };
}

export async function getValidationCatalog() {
    const [brands, modelGroups] = await Promise.all([
        getCatalog(BRAND_CATALOG_KEY),
        getCatalog(MODEL_CATALOG_KEY),
    ]);
    const catalog = {};
    for (const brand of brands ?? []) {
        catalog[brand] =
            modelGroups?.find((group) => Object.hasOwn(group, brand))?.[brand] ?? [];
    }
    return catalog;
}

export function putInMap(uuid, entryData) {
    randomMemory.set(uuid, { ...entryData });
}

export function addCorrupted(uuid, raw, issues, data = null) {
    randomMemory.delete(uuid);
    corrupted.set(uuid, { raw, issues, data });
}

export function removeFromCorrupted(uuid) {
    corrupted.delete(uuid);
}

export function getCorruptedEntries() {
    return Array.from(corrupted, ([uuid, entry]) => ({
        uuid,
        raw: entry.raw,
        issues: entry.issues,
        data: entry.data,
    }));
}

export async function getSnapshot() {
    const storageEntries = await loadStoredEntries();
    return {
        storage: new Map(storageEntries.map((entry) => [entry.uuid, entry])),
        map: new Map(randomMemory),
        corrupted: new Map(corrupted),
    };
}

export async function getModelsByBrand(brandName) {
    const modelsByBrand = await getCatalog(MODEL_CATALOG_KEY);
    return (
        modelsByBrand.find((catalogEntry) =>
            Object.hasOwn(catalogEntry, brandName),
        )?.[brandName] ?? []
    );
}

async function updateStorage(uuid, entryData) {
    await storage.set(
        `${ENTRY_KEY_PREFIX}${uuid}`,
        JSON.stringify(entryData),
    );
}

export async function upsert(uuid, entryData) {
    const storedEntry = { ...entryData };
    await updateStorage(uuid, storedEntry);
    randomMemory.set(uuid, storedEntry);
}

export async function getAll() {
    return [...randomMemory.entries()].map(([uuid, entryValues]) => [
        uuid,
        { ...entryValues },
    ]);
}

export function getEntry(uuid) {
    return getOne(uuid);
}

export async function getAllEntries() {
    return getAll();
}

export async function commitEntry(uuid, entryData) {
    try {
        await upsert(uuid, entryData);
        return true;
    } catch {
        return false;
    }
}

export async function getEntrySchema() {
    const storedSchema = await storage.get(ENTRY_SCHEMA_KEY);
    if (storedSchema) return parseEntrySchema(storedSchema);

    const legacyFieldOrder = await DB.getDB(LEGACY_ENTRY_FIELD_ORDER_KEY);
    if (!legacyFieldOrder) return createEmptyEntrySchema();

    try {
        const fieldOrder = JSON.parse(legacyFieldOrder);
        if (!Array.isArray(fieldOrder)) return createEmptyEntrySchema();
        return {
            identity: { name: "uuid", render: false },
            fields: fieldOrder
                .filter((fieldName) => typeof fieldName === "string")
                .map((name) => ({ name, render: true })),
        };
    } catch {
        return createEmptyEntrySchema();
    }
}

export async function setEntrySchema(entrySchema) {
    await storage.set(ENTRY_SCHEMA_KEY, JSON.stringify(entrySchema));
    await DB.removeDB(LEGACY_ENTRY_FIELD_ORDER_KEY);
}

function parseEntrySchema(serializedSchema) {
    try {
        const entrySchema = JSON.parse(serializedSchema);
        if (!Array.isArray(entrySchema?.fields)) {
            return createEmptyEntrySchema();
        }

        return {
            identity: { name: "uuid", render: false },
            fields: entrySchema.fields
                .filter(
                    (field) =>
                        typeof field?.name === "string" &&
                        field.name.length > 0,
                )
                .map((field) => ({
                    name: field.name,
                    render: field.render !== false,
                })),
        };
    } catch {
        return createEmptyEntrySchema();
    }
}

function createEmptyEntrySchema() {
    return {
        identity: { name: "uuid", render: false },
        fields: [],
    };
}

export function getOne(uuid) {
    const entryValues = randomMemory.get(uuid);
    return [uuid, { ...entryValues }];
}

export async function clear() {
    const keys = (await storage.keys()).filter((key) =>
        key.startsWith(ENTRY_KEY_PREFIX),
    );
    for (const key of keys) {
        await storage.remove(key);
    }
    randomMemory.clear();
    corrupted.clear();
}

export async function removeOne(uuid) {
    await storage.remove(`${ENTRY_KEY_PREFIX}${uuid}`);
    randomMemory.delete(uuid);
    corrupted.delete(uuid);
}

export function getCorruptedUUIDs() {
    return [...corrupted.keys()];
}

export async function uuidsFromMemoryAndStorage() {
    const storedEntries = await loadStoredEntries();
    return [[...randomMemory.keys()], storedEntries.map(({ uuid }) => uuid)];
}
