# SolYield Offline Multilingual Translation & Proposal Localization Engine — Hackathon Starter Kit

## Overview
Build an **offline-capable, bidirectional multilingual translation engine** tailored for **SolYield** (solar PV monitoring, battery management, O&M service workflows, and commercial proposals) supporting **English (`en`)** and regional languages (**Malayalam `ml`, Hindi `hi`, Tamil `ta`, Swahili `sw`**) across web and mobile (React Native / Expo) environments.

## Core Functional Requirements
1. **Modular Language Pack Architecture (`catalog.json`)**
   - Support dynamic discovery, installation, verification (SHA-256 checksums, sizes, versions, licenses), and offline execution of regional language packs (`en <-> ml`, `en <-> hi`, `en <-> ta`, `en <-> sw`).
   - Support candidate offline model backbones (e.g., IndicTrans2 for Indic languages, OPUS-MT / Marian for Swahili, or quantized ONNX/GGUF equivalents suitable for local/mobile execution).
2. **Bidirectional Free-Text & Chunk-Stream Translation**
   - Translate operational diagnostics, battery alerts, service billing instructions, and general logistics text bidirectionally (`en -> regional` and `regional -> en`).
   - Support **chunked/streaming input** (`optional_chunks.json`): buffer incomplete tokens/expressions (such as split identifiers `INV-` + `03`, decimals `125.` + `4 kWh`, negative signs `-` + `2.5 kW`) and emit coherent, accurate translated segments without corrupting protected values.
3. **Domain-Aware Disambiguation (`context_examples.json` & `glossary.json`)**
   - Resolve polysemous words using runtime domain context (`solar`, `battery_management`, `service`, `billing`, `general`) rather than blind global string replacement:
     - `string`: PV module circuit (`solar`) vs. thread/cord (`general/sewing`) vs. character sequence (`general/software`).
     - `plant`: power generation installation (`solar`) vs. living organism (`general`).
     - `charge`: electrical state/charging (`battery_management`) vs. fee (`billing`).
     - `export`: electricity fed to grid (`solar`) vs. file/data export (`general`).
     - `trip`: protective electrical interruption (`solar`) vs. journey (`general`).
     - `generation`: electrical energy production (`solar`) vs. age cohort (`general`).
     - `cell`: electrochemical unit (`battery_management`) vs. table cell (`general/spreadsheet`).
4. **Protected Terms, Units, Numbers & Safety Rules**
   - Preserve exact identifiers (`INV-03`, `DEMO-P-001`, `DEMO-PV-1001`, alarm codes `039`), units (`kW`, `kWp`, `kWh`, `SOC`, `MPPT`, `DC`, `AC`), currencies (`INR 12500`, `AUD`), dates (`31 January 2027`), times (`4:30 PM`), percentages (`20%`, `7.5%`), and signs (`-2.5 kW`).
   - Preserve negations, conditional clauses, and safety prohibitions (e.g., *"Do not restart the equipment until the insulation fault is resolved"*).
5. **Structured Proposal Localization (`proposals/` & `categories.json`)**
   - Localize structured JSON proposal templates (`annual_maintenance.json`, `asset_care.json`, `performance_service.json`, `safety_service.json`, `service_renewal.json`) populated with customer payloads (`customer_01.json` – `customer_10.json`).
   - Translate static block copy (`sourceText`) and enum dictionary fields (`plantCategory`, `mountingType`, `serviceFrequency`, `serviceId`) using `categories.json` + local overrides, while evaluating `conditionalText` (`visibleWhen.field == "hasBattery"`), preserving `{{variables}}` integrity, and keeping calculated line totals, discounts, taxes, and currencies exact.
6. **Local Glossary & Category Customization**
   - Allow operators/users to add, edit, review, and persist custom preferred translations in per-locale `glossary.json` and `categories.json` files without breaking `preserveExact` rules.

## Directory Structure
- `README.md` — Problem brief, requirements, and starter kit guide
- `catalog.json` — Logical language pack registry & model asset manifest
- `glossary.json` — Base English technical glossary & context disambiguation examples
- `categories.json` — Enum translation dictionaries (`plantCategory`, `mountingType`, `serviceFrequency`, `serviceId`)
- `context_examples.json` — Domain-sensitive polysemy benchmark cases
- `free_text_samples.json` — Evaluation metadata, protected terms, and expected semantic checks (`T01`–`T05`)
- `optional_chunks.json` — Streaming fragment buffering test case
- `ml/`, `hi/`, `ta/`, `sw/` — Locale-specific `categories.json` and `glossary.json` packs
- `proposals/templates/` — 5 structured proposal JSON schemas
- `proposals/customers/` — 10 sample customer proposal datasets (`customer_01.json` – `customer_10.json`)
- `texts/` — Parallel sample texts (`T01`–`T05`) in `en`, `hi`, and `ml`
