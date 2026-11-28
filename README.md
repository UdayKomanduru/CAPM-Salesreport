# CAPM-Salesreport — RPT-OTC-014 Sales Order Analytical & Operational Report

SAP CAP (Node.js, OData V4) + SAP Fiori Elements side-by-side extension for SAP S/4HANA, built from
`Sales_Order_Report_FSD_CAPM.docx`.

| Layer | Where | Notes |
|---|---|---|
| Persistence (HANA Cloud) | `db/schema.cds` | `OrderExtensions` (IsEscalated, TargetDispatchDate, FulfillmentNotes + `managed` audit, `@odata.etag` on `modifiedAt`), value-help code lists |
| S/4HANA APIs | `srv/external/*.cds` | Minimal hand-authored subsets of `API_SALES_ORDER_SRV`, `API_OUTBOUND_DELIVERY_SRV`, `API_BUSINESS_PARTNER` |
| Service | `srv/service.cds`, `srv/service.js` | `SalesOrderReportService` at `/odata/v4/sales-order-report` |
| Business rules | `srv/lib/calc.js` | Open qty, fulfilment %, overdue, criticality (FR-05/07, 8.1) |
| Query layer | `srv/lib/query.js` | Filter pushdown vs in-memory split, 365-day guard (8.1.3, 8.2) |
| Fiori Elements UI | `app/annotations.cds`, `app/salesorders/webapp` | List Report + KPI tags + Object Page, en/de i18n |
| Security | `xs-security.json` | Scopes + role collections `Sales_Report_Viewer`, `Sales_Logistics_Coordinator`, `Sales_Report_Admin` |
| Deployment | `mta.yaml` | srv (2 × 512 MB + autoscaler 70 %), HDI, XSUAA, destination, connectivity, HTML5 repo, approuter |
| Tests | `test/` | 34 Jest tests covering TC-01 … TC-07 against mocked S/4HANA |

## Run locally
```bash
npm install
npm test                      # jest, mocked S/4HANA
npx cds watch                 # http://localhost:4004  (mock users: alice=Admin, bob=Coordinator, carol=Viewer, dave=no role; password = name)
```
Mock S/4HANA data lives in `test/data/*.csv`; `server.js` + `srv/external/mock/` add a mock of S/4 per-user sales-org authorisation (TC-07). Neither is used against a real destination.

## Deploy (BTP Cloud Foundry)
```bash
npm i -g mbt && mbt build && cf deploy mta_archives/capm-salesreport_1.0.0.mtar
```
Then create BTP destinations `S4H_ODATA_PP` (Principal Propagation) and `S4H_ODATA_TECH` (technical user), assign role collections, and add the app to SAP Build Work Zone.

## FSD → implementation map
FR-01 filter bar + value helps · FR-02 `UI.KPI` over `$apply=aggregate` (handler `aggregate()`) · FR-03/04 List/Object Page ·
FR-05 `calcItem` · FR-06 actions `toggleEscalation` / `updateFulfillment` + `OrderExtensions` PATCH · FR-07 criticality fields ·
FR-08 variant management (`variantManagement: Page`), table export, `cds.query.limit.max = 50000`.

## Known gaps / assumptions (please review)
1. **External API definitions are minimal subsets.** Re-import the real EDMX (`cds import`) before go-live; field names such as the delivered-quantity source (`A_OutbDeliveryItem.ActualDeliveryQuantity`, all deliveries summed, no goods-issue-status filter) must be confirmed against the target system.
2. **Currency conversion (FSD 4.1) is not implemented.** KPI sums add raw document-currency amounts; mixed-currency result sets need an exchange-rate source (rate type M).
3. **Default filter "last 30 days" is not preset** in the UI (Fiori Elements has no dynamic date default via annotations); the server still enforces a ≤ 365-day range (8.2).
4. **Fulfilment edit** uses bound actions (dialog) rather than inline edit, because `SalesOrders` is a read-only federated entity (no draft). Optimistic locking: `LastUpdatedAt` token for actions, `@odata.etag` for `OrderExtensions` PATCH.
5. **Filters on derived fields** (PO-number `contains`, texts, overdue…) are evaluated in the CAP node (all S/4 matches within the filter are loaded, max 50 000); everything on native S/4 fields is pushed down. Count in pushdown mode relies on the remote service supporting `count(*)`/inline count — verify against the real system.
6. **UI not run in a browser/with UI5 here:** annotations compile and the OData layer is tested, but KPI tags, action availability and layout still need a visual pass.
7. `cds build` also emits empty HANA tables for the external entities (harmless; not used).
8. `Customers` / master-data value helps use the technical destination; Sales Org / channel / type value helps are local code lists (stand-ins for S/4 value-help services).
