# Runtime Validation and Integrity Rules

`src/modules/test/test.js` is a pure runtime rules module. It does not import the DOM, Memory, or Storage, and it does not mutate application state. `src/main.js` passes snapshots to it and applies the returned decisions.

## Responsibilities

- Validate user submissions before a storage write.
- Validate parsed entries before they enter Memory on startup or during a reload.
- Identify duplicate models.
- Compare the storage, Memory, corrupted-entry, and rendered-row UUID sets and return reconciliation actions.

This module is not an automated test suite. Automated tests remain planned work.

## Data validation

### Entry rules

- `brand` and `model` must be non-empty text after trimming.
- The brand must exist in the supplied validation catalog. The selected model must belong to that brand.
- `price` and `quantity` must convert to finite numbers and be non-negative; a missing value is invalid.
- `quantity` must be an integer.
- Empty numeric text converts to `0`.
- Other fields are preserved and trimmed when they are text; field-specific rules for arbitrary future fields are not inferred.
- A model is duplicate when its trimmed, case-folded value matches another entry's model. Brand is not part of the duplicate key. The entry being edited is excluded by UUID.

### Issue codes

| Code | Meaning |
| --- | --- |
| `REQUIRED` | Brand or model is empty |
| `UNKNOWN_BRAND` | Brand is absent from the validation catalog |
| `UNKNOWN_MODEL` | Model does not belong to the selected brand |
| `NOT_A_NUMBER` | A numeric value is not finite or cannot be converted |
| `NEGATIVE` | A numeric value is less than zero |
| `NOT_INTEGER` | Quantity has a fractional part |
| `DUPLICATE_MODEL` | Another entry has the same normalized model |
| `UNREADABLE` | Stored JSON is not a plain object |
| `STORAGE_FAILURE` | The save operation did not complete |

## Public functions

### `checkSubmission(entryValues, allEntries, uuid, catalog)`

Returns `{ data, issues, next }`, where `next` is `SAVE` or `SHOW_ERRORS`. `data` contains trimmed text fields and normalized numeric fields. Duplicate issues include `existingUUID` so the UI can offer to open the existing entry for editing.

### `checkLoaded(entryRecord, catalog)`

Accepts `{ uuid, raw, parsed }` and returns `{ uuid, raw, data, issues, next }`. `next` is `RENDER` for valid data and `MARK_CORRUPTED` for invalid or unreadable data.

### `checkLoadedAll(entryRecords, catalog)`

Validates a startup batch and detects duplicate models across it. Every entry in a duplicate-model group is classified as corrupted so there is no implicit winner based on storage enumeration order.

### `checkSync(snapshot)`

Accepts storage UUIDs, Memory UUIDs and values, corrupted UUIDs, and rendered rows. It returns `{ inSync, actions }`. Current action types are:

- `REMOVE_DUPLICATE_ROW`: keep one rendered row for a repeated UUID.
- `RELOAD`: read a key present only in storage, then validate it before placing it in Memory.
- `RESTORE`: write a valid Memory entry whose storage key is missing back to storage.
- `REMOVE_CORRUPTED`: remove a corrupted entry whose storage key disappeared.
- `RENDER`: render a valid or corrupted item missing from the table, or restore the rendered values from Memory.
- `REMOVE_ROW`: remove an orphan row with no data payload.
- `ADD_AS_NEW`: validate an orphan row that still has a data payload, then preserve it under a new UUID as a valid or corrupted item.

The checker only plans actions. `main.js` performs storage and UI work. The five-second reconciliation timer is owned by `main.js`; it skips overlapping cycles and cycles during saves or row editing.

## Startup, corruption, and repair

1. `memory.initMemory()` reads storage into raw snapshots and does not place unchecked values in the Map.
2. `main.js` calls `checkLoadedAll()`. Only `RENDER` entries enter the Map. Other entries are retained in the corrupted collection with raw text, parsed data when available, and issues.
3. The UI renders valid entries normally and corrupted entries with a red row outline, a red outline and tooltip on the affected field/cell, and a corrupted-entry counter.
4. The add form is disabled while the corrupted collection is non-empty. The user chooses which corrupted row to edit or delete; only one row can be in edit mode at a time.
5. A successful repair is validated, persisted, moved from corrupted storage to the valid Map, and rendered. The add form is enabled when no corrupted entries remain.
6. Unreadable JSON cannot be recovered from its raw text. Its UUID remains visible and the user can enter the required values again or delete it.

## UI and accessibility

- Both forms use `novalidate`; the runtime rules are authoritative.
- Error outlines use the existing `--color-button-danger` token.
- Invalid fields receive `aria-invalid` and `aria-describedby`; error tooltips use `role="tooltip"` and appear on focus/hover.
- Duplicate submission feedback includes an action to edit the existing entry without resetting the add form.
- The corrupted count is hidden when zero and displayed in the existing danger color when nonzero.

## Boundaries

- `memory.js` owns persistence, the valid Map, the corrupted collection, and snapshots of stored values.
- `test.js` owns pure checks and action planning only.
- `ui.js` and its DOM modules own row rendering, validation presentation, counter state, and form disabled state.
- `main.js` coordinates results, persistence, and the single periodic reconciliation cycle.
