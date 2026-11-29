# NF-03R — Semantic dimension and multi-entity data

## Root cause

Product had no entry in `CSV_MAPPING_TARGETS`. `productionSemanticIntegration.test.ts` required its `targetId` to stay null so a text column would not become a production quantity. `productionQuantityAggregate` then refused more than one product, and `createNexoraDataRealityHandoff` treated that message as a dataset failure. The rows never became a committed revision.

The single-product rule protects quantity publication. It does not describe whether the file is a valid dataset.

## Change

`production.product` and `organization.department` are metadata targets with `role: "dimension"`. `csvMappingRole` is the role reader. Exact and alias matches for a dimension stay suggestions. `interpretCsvSemantics` does not confirm them. `updateCsvColumnMapping` remains the manager confirmation. An unconfirmed dimension does not block validation, so existing production files still commit.

A multi-product quantity returns `publication: "withheld"`. The mapper skips the dataset-wide total and does not fail the import. Missing numbers, unreadable dates, and duplicate date-product rows still reject publication. No combined plan attainment is published, because that scope is not authorized. A single-product file still publishes its existing total. Plan attainment for planned 200 and actual 140 remains 70.

The evidence resolver reads `csvMappingRole`. A confirmed Product dimension can make a Pareto request sufficient. Two confirmed dimensions stay ambiguous. Column text is not treated as confirmation. No engine runs. An existing Object source link can limit the records considered to one dimension value, such as Product A. That filter does not publish an entity total or a combined total. Department uses the same dimension role. A confirmed Department does not satisfy a Product contribution request.

Existing stored mappings are not rewritten. A later confirmation uses the existing Change Meaning select, which already lists `CSV_MAPPING_TARGETS`.
