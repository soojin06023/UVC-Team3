# Supplier requirement coverage

Source: UVC-RequirementsTemplate-2026.xlsx, Novelty Goods Hong Kong tab. IDs are local to the supplier domain.

| Requirements | Implementation | Evidence / remaining work |
| --- | --- | --- |
| FR1–FR9 | Dashboard, status, timestamps, history, exception-first sorting, search and filters | Monitoring API smoke checks; browser acceptance testing still required |
| FR10–FR15 | Order detail, per-SKU quantities, handover status | Order detail page, DTO and quantity unit tests; DHL pickup smoke check |
| FR16–FR17 | Complete preparation and no unresolved exceptions before handover | Lifecycle rules, transactional services and negative-path smoke checks |
| FR18 | Read-only monitoring frontend; separate authenticated mutation routes | Auth smoke checks; final Control Tower access model to agree with team |
| FR19–FR21 | SKU-level shortage, wrong SKU and quality exceptions | Demo scenarios and partner preparation snapshots; not physical stock or quality sensors |
| FR22 | Processing delay from actual processing start, next Hong Kong working day | Date rule tests and delay simulation; weekends handled, holidays not modelled |
| FR23–FR26 | Exception labels, descriptions, impact and status kept separate | Dashboard/detail pages; user testing still required |
| NFR1 | JSON requests and responses through supplier gateway namespace | Docker smoke checks |
| NFR2 | Gateway routes available | Control Tower consumer contract and full integrated workflow pending |
| NFR3 | Supplier order primary key; reserved demo IDs rejected on intake | Database uniqueness locally; shared identifier convention pending |
| NFR4 | Duplicate IDs rejected; snapshot retry does not duplicate records | Repeat-update smoke checks; out-of-order updates require a partner contract |
| NFR5 | ISO 8601 timestamps in API, Hong Kong timezone in UI | Schema and date rule tests |
| NFR6 | Structured API errors, validation and status codes | API error middleware and smoke checks; align shared gateway error format separately |
| NFR7 | Exception text and icons alongside colour | Visual and keyboard/user testing pending |
| NFR8 | Configurable supplier frontend refresh | REFRESH_SECONDS; Control Tower's own refresh configuration is its responsibility |

## Integration boundaries

The regular supplier flow accepts orders, processing start, preparation snapshots and DHL booking requests from an authorized caller. It does not automatically infer warehouse stock shortages, prepare physical goods or create transport addresses and package dimensions. These are upstream/simulation inputs. The tested DHL contract uses real local HTTP calls; Warehouse delivery notices, receipt discrepancies and the final Control Tower event contract have not been integrated. Demo records and smoke-test orders are not operational orders.

The project is a proof of concept. Do not equate passing automated checks with completed UX acceptance or production readiness.
