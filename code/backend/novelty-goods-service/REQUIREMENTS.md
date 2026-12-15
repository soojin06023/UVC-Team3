# Supplier requirement coverage

Source: UVC-RequirementsTemplate-2026.xlsx, Novelty Goods Hong Kong tab. IDs are local to the supplier domain. The supplied sheet contains two NFR8 entries; both are listed below. Confirm the latest requirements with the team before final acceptance.

| Requirements | Implementation | Evidence / remaining work |
| --- | --- | --- |
| FR1–FR9 | Dashboard, status, timestamps, history, exception-first sorting, search and filters | Monitoring API smoke checks and local visual review; formal user acceptance testing remains open |
| FR10–FR15 | Order detail, per-SKU quantities, handover status | Order detail page, DTO, quantity tests and integrated DHL pickup check |
| FR16–FR17 | Complete preparation and no unresolved issues before handover | Lifecycle rules, transactional services and negative-path integration checks |
| FR18 | Read-only supplier frontend; no simulation page or frontend partner credentials | Monitoring access checks; Control Tower demo actions must be separated from SCM permissions |
| FR19–FR21 | SKU-level shortage, wrong SKU and quality exceptions | Scenario rules, partner snapshots, per-exception recovery and affected quantities; no physical stock or quality sensors |
| FR22 | Processing delay from actual processing start, next Hong Kong working day | Date rule tests and delay simulation; weekends handled, holidays not modelled; confirm threshold with stakeholders |
| FR23–FR26 | Exception labels, descriptions, impact and status kept separate | Dashboard/detail pages, visible exception history; formal user testing remains open |
| NFR1 | JSON requests and responses through supplier gateway namespace | Gateway smoke checks |
| NFR2 | Supplier gateway routes available and tested | Shared Control Tower currently uses the direct supplier service URL; route its supplier calls through the gateway or agree an updated requirement with the team |
| NFR3 | Supplier order primary key; reserved demo IDs rejected on intake | Local database uniqueness, Warehouse-generated linked references; retired static sample IDs remain reserved and are removed by a tested data migration; cross-service identifier convention remains shared |
| NFR4 | Duplicate IDs rejected; identical snapshot retries do not duplicate records | Repeat-update smoke checks; scenario retries reject invalid transitions; out-of-order snapshots still require a partner contract |
| NFR5 | ISO 8601 timestamps in API, Hong Kong timezone in UI | Schema and date rule tests |
| NFR6 | Structured API errors, validation and status codes | Error middleware and smoke checks; align shared gateway error format separately |
| NFR7 | Exception text and icons alongside colour | Visual review; keyboard and user acceptance testing remain open |
| NFR8 (Control Tower) | Supplier retrieval interval must be configurable | Control Tower refresh configuration is a shared integration concern; not verified here |
| NFR8 (supplier monitoring) | Configurable frontend refresh | REFRESH_SECONDS |

## Integration boundaries

The regular supplier flow accepts orders, processing start, preparation snapshots and DHL booking requests from an authorized caller. In the shared development stack, Warehouse creates linked supplier orders, Novelty Goods prepares them, DHL registers booking and pickup/delivery, and Warehouse records goods receipt. The integrated scenario API provides deterministic supplier exceptions and individual simulated recovery without exposing mutation controls in the SCM frontend. The integrated test verifies the linked order, Control Tower alerts, delivery and inventory change. See [INTEGRATED-SIMULATION.md](INTEGRATED-SIMULATION.md) for reproduction instructions and safety limits.

This is a proof of concept: no physical procurement or transport occurs. The supplier does not infer actual stock or quality conditions, and test data is not operational data. Passing automated checks does not establish full requirements acceptance, formal usability testing or production readiness. Shared access control, gateway routing, reseeding behaviour and cross-service failure recovery require team coordination.
