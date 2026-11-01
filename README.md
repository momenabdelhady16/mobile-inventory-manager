# Mobile Inventory Manager

A browser-based inventory manager for a mobile phone shop, built with HTML, CSS, and vanilla JavaScript (ES modules). It stores inventory entries (currently brand, model, price, and quantity); it does not handle sales.

> **Status: work in progress.** The core inventory flow works as an early prototype. Persistence is currently a temporary `localStorage` adapter; the real database migration is planned but not implemented. Automated tests, full validation, and search/filtering are also not implemented yet.

## Contents

- [Project Status](#project-status)
- [What's New](#whats-new)
- [Current Features](#current-features)
- [Known Limitations](#known-limitations)
- [Planned Features](#planned-features)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Data Storage and Initialization](#data-storage-and-initialization)
- [Technology Stack](#technology-stack)
- [Getting Started](#getting-started)
- [Development Notes](#development-notes)

## Project Status

| Area | Status | Notes |
| --- | --- | --- |
| Inventory form and table | Implemented | Brand, model, price, quantity, and an action column |
| Save, edit, cancel, delete | Implemented | Edge cases are not covered by automated tests |
| Brand and model selectors | Implemented | Curated seed catalog; model options depend on the selected brand |
| Browser persistence | Implemented (temporary, local only) | `localStorage` through a storage wrapper, plus an in-memory `Map`; a real database is planned |
| Light/dark theme toggle | Implemented | The choice is not saved across reloads |
| Responsive layout | Implemented | Desktop table, tablet horizontal scroll, mobile cards |
| Output summary and empty state | Implemented | Live count of inventory entries and a message when there are no entries |
| Input validation | Partial | Native constraints cover required values, non-negative prices with decimals, and non-negative whole-number quantities; broader inventory rules are not implemented |
| Automated tests | Not implemented | `src/modules/test/test.js` is empty |
| Search and filtering | Not implemented | No search or filter UI or logic |
| Real database | Planned | The app currently uses `localStorage` only |

## What's New

- **Numeric inventory values:** `price` and `quantity` are stored as numbers instead of strings. Legacy non-empty string values are converted in memory at load time; storage is not rewritten until the entry is saved again, and legacy negative or fractional values are not rejected during migration.
- **Native numeric validation:** the add form marks both numeric controls with `data-value-type="number"` and `min="0"`; price uses `step="any"` and quantity uses `step="1"`. Edit inputs copy the matching control's `min`, `max`, and `step` (plus `required` and the value type), so the browser enforces the same rules in both forms.
- **Predictable reset:** the add form clears after a successful save. Clicking Reset, or the reset that follows an add, restores the brand placeholder and rebuilds the model select with the placeholder as its only option.
- **Data-driven inventory columns and order:** at startup, the UI reconciles stored entries with a readable schema descriptor. The descriptor lists fields in order and marks each as rendered or hidden, so a missing value does not move a column and data-only fields can stay out of the table. When no descriptor exists yet, the initial order follows the named controls in the add form, then any other fields found in stored entries; newly discovered fields are appended with `render: true`.
- **Direct field types from the add form:** labels are still generated from field names. `valueType` now comes from the matching add-form control's `data-value-type` (falling back to `string`), and the editor type is `select` for a SELECT or the control's `type` (falling back to `text`). Stored values are no longer inspected to infer types.
- **Clear identity naming:** `uuid`/`UUID` refers only to an inventory entry's identifier; `record` refers to its table row (`<tr>`). Row actions use the UUID carried by the interacted-with record instead of searching the table for a row by UUID.
- **Named row actions:** each action button is selected by its `data-action` role inside its template, and its screen-reader label is associated with that role. Reordering the action definitions does not pair a button with another action's label.
- **Focused row-rendering helpers:** `createRecordRow()` coordinates row creation, data-cell rendering, and action buttons. Separate helpers build display cells, edit cells, and action labels; `createEditor()` remains the general editor factory for selects and other input types.
- **Startup table setup:** the field list and headers are initialized before `renderAll()` displays the initial entries. `renderAll()` remains the operation that renders all entries.

The add form still defines its input controls in `index.html`. A new field stored by another source is discovered for display and editing, but accepting that field when creating a brand-new entry requires an add-form control for it.

## Current Features

### Form and table

- Entry form with brand, model, price, and quantity.
- `price` and `quantity` are stored as numbers. Price accepts zero and decimal values but rejects negatives; quantity accepts zero and whole numbers but rejects negatives and fractions. The constraints are declared on the add-form controls and copied to inline edit controls, so the browser enforces them in both places.
- Inventory table columns are discovered from the stored entry fields at startup. Headers and responsive cell labels are generated from those field names, and the populated `<tr>` is called `record` and carries its UUID in `data-uuid`. Raw values are passed as `entryData`/`entryValues`.
- A summary above the table counts inventory entries, not physical phones: `0 inventory entries.`, `1 inventory entry.`, or `X inventory entries.` Each entry is one table row, and its `quantity` is not included in this count. The summary uses the hint color.
- When there are no entries, the table is hidden and `No mobiles to show!` is shown in the empty color.
- Rows use one field list derived at startup from the stored schema descriptor and the union of fields in stored entries. The descriptor's `fields` array defines the sequence; each item has a `name` and `render` flag. `identity` describes the UUID and marks it as not rendered. When no descriptor exists yet, the initial order is the named controls in `#add-form` in DOM order (brand, model, price, and quantity at startup), followed by any other field names found in stored entries. New fields are appended with `render: true`; missing values stay blank without removing or moving their columns.

### Save, edit, cancel, and delete

- **Save:** the same `save()` operation handles both create and update. The submitting form's values are read from `FormData`; controls with `data-value-type="number"` and a non-empty value are converted to numbers. When no UUID is supplied, `main.js` creates one through `crypto.randomUUID()`. After a successful add, the add form is reset; a failed save leaves it unchanged.
- **Reset:** clicking Reset clears the add form, restores the brand placeholder, and rebuilds the model select with an empty brand so it contains only its placeholder. The reset after a successful add uses this same path.
- **Edit:** the edit button turns the row into inputs. The edit inputs copy `min`, `max`, `step`, `required`, and the value type from the matching add-form control, so the same native constraints apply. **Done** submits the edit form with the row's existing UUID, so updates use the same upsert path as additions.
- **Cancel:** re-renders the stored entry values as text.
- **Delete:** `deleteEntry()` removes the inventory entry from storage and from the in-memory `Map`, then passes the interacted-with `record` (`<tr>`) to `removeRecord()`. Storage deletion and record removal have separate names.
- Only one `record` can be in edit mode at a time (`editingRecord`). Opening a second record first cancels the first.
- Row actions are handled by a single delegated click listener on the table body, using `.records-table__action--edit`, `.records-table__action--done`, `.records-table__action--cancel`, and `.records-table__action--delete`.

### Brand and model selectors

- Seed data in `src/modules/memory/memory.js`: 7 brands (Apple, Samsung, Google, Xiaomi, Huawei, OnePlus, Oppo). This is a curated flagship catalog, not an exhaustive manufacturer lineup.
- Model names follow each manufacturer’s official product naming, without repeating the brand: for example `iPhone 17 Pro`, `Galaxy S26 Ultra`, `Pixel 11 Pro`, `Mate 80 Pro`, and `Find X9 Pro`.
- `getModelsByBrand()` in the Memory layer is the single brand-to-model lookup. It returns an empty list for an unknown brand.
- `createModelSelect()` replaces the model dropdown with the selected brand’s models. It works in the add form and in an edited row, preserves the current model when that value exists in the new list, and leaves a safe empty list when the brand is unknown.
- In edit mode, the entry’s current brand and model are preselected. If an older stored model is no longer in the catalog, it is shown as a temporary legacy option so editing does not silently change it.
- The lists are source-defined; the interface does not let users add or manage brands or models.

#### Catalog scope and sources

The catalog covers recent flagship models from the represented families and intentionally excludes foldables, budget/e-series models, “R” variants, and regional-only editions. It is not claimed to be complete for any manufacturer.

Model names were checked against official manufacturer pages (October 2026):

- Apple: [iPhone](https://www.apple.com/iphone/) and [iPhone 18 Pro](https://www.apple.com/iphone-18-pro/)
- Samsung: [Galaxy S26 Ultra](https://www.samsung.com/us/smartphones/galaxy-s26-ultra/)
- Google: [Pixel phones](https://store.google.com/us/category/phones)
- Xiaomi: [Xiaomi 17](https://www.mi.com/global/product/xiaomi-17/) and [Xiaomi 17 Ultra](https://www.mi.com/global/product/xiaomi-17-ultra/)
- Huawei: [HUAWEI phones](https://consumer.huawei.com/en/phones/), [Pura 80 Pro](https://consumer.huawei.com/en/phones/pura80-pro/), and [Mate 80 Pro](https://consumer.huawei.com/en/phones/mate80-pro/specs/)
- OnePlus: [OnePlus phones](https://www.oneplus.com/us/store/phone)
- Oppo: [OPPO Find X9 Pro](https://www.oppo.com/en/smartphones/series-find-x/find-x9-pro/) and [Find X9 Ultra](https://www.oppo.com/en/smartphones/series-find-x/find-x9-ultra/)

### Light/dark theme

- Light palette: CSS custom properties on `:root` in `styles/base.css`. Dark palette: `[data-theme="dark"]`.
- The `#theme-toggle` button switches `data-theme` on the root element between `dark` and `light`.
- Reloading returns to the light palette.

### Styling and assets

- `styles/main.css` imports the base, layout, button, form, and table stylesheets.
- Class names follow BEM (`block__element--modifier`), for example `.records-table__action--edit` and `.button--primary`.
- The primary button uses `--color-button-primary-outline` for its `outline`, and the summary/empty text use `--color-text-hint` and `--color-text-empty`.
- Responsive breakpoints: the form switches from five to two columns at `1023px` and to one column at `767px`; the table becomes a horizontal scroll area on tablets and card rows on mobile.
- Custom SVG favicon, also used as the header logo. Poppins is loaded from Google Fonts.

## Known Limitations

- **No automated tests.** `test.js` is empty. `main.js` imports it, but the import is unused.
- **Incomplete validation.** Native constraints cover required fields, non-negative prices with decimals, and non-negative whole-number quantities. There are no broader inventory-specific rules yet.
- **The theme preference is not saved.** There is no persistence for it.
- **Persistence is temporary.** `storage.js` wraps `localStorage`. The `storage` object handles inventory entries and the entry schema; `DB` is kept for seed catalogs and the legacy field-order key. This is the current persistence adapter, not the planned database; the migration is a separate future change.
- **Seed lists are reset on every startup.** `initMemory()` removes the stored brand and model lists and writes the source-defined ones again, so they are not editable persistent catalogs.
- **The catalog is not exhaustive.** It is a curated set of recent flagship models from the represented families. Foldables, budget/e-series models, “R” variants, and regional-only editions are excluded.
- **Catalog renames are not migrated.** Existing storage keys are unchanged and stored entries keep their original brand/model strings. Display is unaffected, and edit mode preserves a missing stored model as a legacy option; the catalog itself does not rewrite old saved values.
- **Partial corrupt-entry handling.** `loadData()` skips entries whose JSON cannot be parsed, or whose non-empty `price`/`quantity` string cannot be converted to a finite number, and records their UUIDs in `corruptedUUIDs`. That list is never cleared or shown to the user, and there is no repair flow.
- **Consistency helpers are not used yet.** `memory.js` has helpers that compare keys in the `Map` and in storage (refreshed every 5 seconds), but nothing consumes them.
- **Limited error handling.** The storage wrapper methods are declared `async`, but the underlying `localStorage` calls are synchronous and can still throw (for example when storage is full or blocked). There is no user-facing feedback for storage failures.
- **No search or filtering.**

## Planned Features

- [ ] **Database migration:** replace `localStorage` persistence with a real database and adapt the Memory layer. The in-memory `Map` should be reconsidered as part of that redesign.
- [ ] **Automated tests:** build the Test module and cover the main user flows, validation, persistence, and data consistency.
- [ ] **Broader input validation:** add inventory-specific rules beyond required fields, non-negative numeric ranges, and whole-number quantities.
- [ ] **Search and filtering** of inventory entries.
- [ ] **Persist the theme preference** across reloads.
- [ ] **Error handling** for storage or database failures and malformed entries, with useful feedback.
- [ ] **Accessibility review** of the responsive layouts and interactive states.

## Architecture

`src/main.js` is the entry point and the only file that connects the modules. It groups the operations (save, deleteEntry, edit, cancel, and model-select creation) in `logicFunctions` and passes them to the UI as callbacks. The UI and Memory modules never import each other.

| Component | Path | Responsibility |
| --- | --- | --- |
| Entry point and coordinator | `src/main.js` | Initializes Memory and UI, creates UUIDs, and exposes `logicFunctions` |
| Memory | `src/modules/memory/memory.js` | Seed data, in-memory `Map`, inventory persistence operations, entry schema metadata, and `getModelsByBrand` |
| Storage adapter | `src/modules/memory/storage.js` | Temporary `localStorage` wrapper for inventory entries and entry schema (`storage`), plus seed catalogs and the legacy field-order key (`DB`) |
| UI facade | `src/modules/ui/ui.js` | Public entry points of the UI module |
| DOM events | `src/modules/ui/dom-events.js` | Form submission and reset, table clicks, brand changes, theme toggle |
| DOM rendering | `src/modules/ui/dom-renderer.js` | Initializes selectors; renders, replaces, edits, and removes rows; keeps the inventory summary and empty state in sync |
| Input component | `src/modules/ui/components/input-field.js` | Creates editable inputs from field metadata |
| Select component | `src/modules/ui/components/select.js` | Creates dropdowns and selects an option by value, preserving legacy values |
| Row component | `src/modules/ui/components/record.js` | `createRecordRow()` builds populated `<tr>` rows in text or edit mode, with action buttons from HTML templates |
| Test (placeholder) | `src/modules/test/test.js` | Empty; tests are not implemented |

Core, Logic, and Log modules are not part of the architecture and are not planned.

## Project Structure

```text
.
├── index.html
├── mobile-inventory-favicon.svg
├── src/
│   ├── main.js
│   └── modules/
│       ├── memory/
│       │   ├── memory.js
│       │   └── storage.js
│       ├── test/
│       │   └── test.js
│       └── ui/
│           ├── ui.js
│           ├── dom-events.js
│           ├── dom-renderer.js
│           └── components/
│               ├── input-field.js
│               ├── record.js
│               └── select.js
└── styles/
    ├── main.css
    ├── base.css
    ├── layout.css
    └── components/
        ├── buttons.css
        ├── form.css
        └── table.css
```

## Data Storage and Initialization

### Inventory entries

- Each inventory entry is saved as JSON under `mob-inv:<uuid>`. Current entries contain `brand`, `model`, `price`, and `quantity`; `brand` and `model` are strings, and the current form saves `price` and `quantity` as numbers. The UI discovers any additional stored fields at startup.
- On load, non-empty legacy `price` and `quantity` strings are converted to numbers in memory. Migration does not enforce the add/edit minimum or integer rules, does not rewrite storage, and does not turn empty or whitespace-only strings into `0`; those values stay as they are until the entry is saved again.
- JSON that cannot be parsed, or a non-empty numeric string that does not become a finite number, is treated as corrupted: the entry is skipped and its UUID is added to `corruptedUUIDs`.
- The field descriptor is stored under `DB:mob-inv:entrySchema`; it records the UUID identity and each field's name, display flag, and position in the ordered `fields` array. The key name is unchanged, but the schema is read and written through `storage.get` and `storage.set`. `DB` remains responsible for the catalog keys and the legacy `entryFieldOrder` key. The descriptor is schema metadata, not an inventory entry, and has no UUID of its own.

```json
{
  "identity": { "name": "uuid", "render": false },
  "fields": [
    { "name": "brand", "render": true },
    { "name": "model", "render": true },
    { "name": "price", "render": true },
    { "name": "quantity", "render": true }
  ]
}
```

Reorder items in `fields` to move columns, or set a field's `render` to `false` to keep its data without showing it. Newly discovered fields are appended with `render: true`.
- At startup, `initMemory()` loads every parseable entry into the in-memory `Map` after numeric migration. `main.js` reads the schema, the UI reconciles it with discovered fields, and `main.js` writes the result back through `storage.set`.
- `getEntrySchema()` prefers the stored schema and can fall back to the legacy `entryFieldOrder` key. `setEntrySchema()` writes through `storage.set` and then removes the legacy key through `DB.removeDB`.
- `upsert()` writes to storage first, then updates the `Map`. `removeOne()` removes an entry from storage, then from the `Map`. `clear()` removes every entry.
- `getAll()` returns `[uuid, entryValues]` pairs with shallow copies of the raw values. `getOne()` reads synchronously from the `Map`; this should be revisited in a database migration.
- Persisted keys keep the same `mob-inv:<uuid>` format, so existing browser data continues to load. Stored brand/model values are not migrated when the seed catalog is renamed.

### Brand and model lists

- Declared in `memory.js` and saved under `DB:mob-inv:brandDB` and `DB:mob-inv:modelDB`.
- `getModelsByBrand(brandName)` is the single lookup used by the edit flow and by model-dropdown creation.
- Recreated from the source-defined lists on every startup; see [Catalog scope and sources](#catalog-scope-and-sources).

### Persistence boundaries

Inventory entries persist only in the same browser profile through `localStorage`. This is a temporary implementation that will be replaced by a real database; it is not synchronized to a server or across devices, and clearing the site's data removes the entries.

## Technology Stack

- **HTML5:** page structure, forms, table, and `<template>` elements for row actions
- **CSS3:** custom properties, Flexbox, and nesting
- **Vanilla JavaScript:** ES modules and top-level `await`
- **Browser `localStorage`:** current persistence
- **Google Fonts:** [Poppins](https://fonts.google.com/specimen/Poppins)
- **SVG:** favicon, header logo, and interface icons

## Getting Started

A live demo is available at [mobile-inventory-manager.vercel.app](https://mobile-inventory-manager.vercel.app/).

To run it locally there is no build step:

```bash
git clone https://github.com/momenabdelhady16/mobile-inventory-manager.git
cd mobile-inventory-manager
```

The app uses ES modules, so serve the folder over HTTP instead of opening `index.html` directly. Use a recent browser (CSS nesting and top-level `await` are required). Poppins is loaded from Google Fonts and needs an internet connection; everything else is local.

## Development Notes

- Work happens on the `dev` branch and is merged into `main` through pull requests.
- There is no automated test suite, so a successful page load or a few manual clicks do not prove that all behavior is correct. Until tests exist, check these cases manually:
  - starting with empty storage, and loading previously saved entries
  - adding an entry and confirming it survives a reload
  - editing an entry without creating a second one, and cancelling an edit
  - deleting an entry and confirming its row disappears
  - switching directly from editing one row to another
  - changing the brand in the entry form and in an edited row; using an unknown brand yields an empty model list
  - editing an entry whose stored model is no longer in the catalog (legacy option)
  - malformed JSON in storage
  - toggling the theme in both directions
- Keep this README in sync with the code. When a planned feature is implemented, update its status.
