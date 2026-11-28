using vaibe.salesreport as db from '../db/schema';
using { API_BUSINESS_PARTNER as bp } from './external/API_BUSINESS_PARTNER';
using from './external/API_SALES_ORDER_SRV';
using from './external/API_OUTBOUND_DELIVERY_SRV';

/**
 * RPT-OTC-014 – Sales Order Analytical & Operational Report.
 * SalesOrders / SalesOrderItems are read-only federations over S/4HANA (custom READ handlers,
 * not persisted). Only OrderExtensions lives in SAP HANA Cloud.
 */
@path: '/odata/v4/sales-order-report'
service SalesOrderReportService {

  @readonly
  @cds.persistence.skip
  @restrict: [
    { grant: 'READ', to: ['SalesOrderReport.Read', 'SalesOrderReport.Admin'] },
    { grant: ['toggleEscalation', 'updateFulfillment'], to: ['SalesOrderExtension.Write', 'SalesOrderReport.Admin'] }
  ]
  entity SalesOrders {
    key SalesOrder                       : String(10);
        SalesOrderType                   : String(4);
        OrderTypeText                    : String(40);
        SalesOrganization                : String(4);
        DistributionChannel              : String(2);
        OrganizationDivision             : String(2);
        SoldToParty                      : String(10);
        SoldToPartyName                  : String(81);
        ShipToParty                      : String(10);
        ShipToPartyName                  : String(81);
        BillToParty                      : String(10);
        BillToPartyName                  : String(81);
        PurchaseOrderByCustomer          : String(35);
        SalesOrderDate                   : Date;
        RequestedDeliveryDate            : Date;
        TotalNetAmount                   : Decimal(15, 2);
        TransactionCurrency              : String(5);
        OverallSDProcessStatus           : String(1);
        OverallSDProcessStatusText       : String(20);
        OverallDeliveryStatus            : String(1);
        OverallDeliveryStatusText        : String(20);
        TotalCreditCheckStatus           : String(1);
        TotalCreditCheckStatusText       : String(20);
        DeliveryBlockReason              : String(2);
        HeaderBillingBlockReason         : String(2);
        HeaderBlockSummary               : String(40);
        CustomerPaymentTerms             : String(4);
        IncotermsClassification          : String(3);
        IncotermsLocation1               : String(70);
        // derived (FR-05, FR-07, 8.1.2)
        IsOverdue                        : Boolean;
        OverallCriticality               : Integer;
        CreditCriticality                : Integer;
        DeliveryCriticality              : Integer;
        RequestedDeliveryDateCriticality : Integer;
        // numeric measures for KPI cards (FR-02)
        OpenNetAmount                    : Decimal(15, 2);
        CreditBlockedCount               : Integer;
        OverdueCount                     : Integer;
        // BTP extension (FR-06)
        IsEscalated                      : Boolean;
        TargetDispatchDate               : Date;
        FulfillmentNotes                 : String(1000);
        LastUpdatedBy                    : String(255);
        LastUpdatedAt                    : Timestamp;
        CanEdit                          : Boolean;
        Items                            : Composition of many SalesOrderItems on Items.SalesOrder = $self.SalesOrder;
  } actions {
    @Common.IsActionCritical: false
    action toggleEscalation(notes : String(1000)) returns SalesOrders;
    action updateFulfillment(IsEscalated : Boolean,
                             TargetDispatchDate : Date,
                             FulfillmentNotes : String(1000),
                             LastUpdatedAt : Timestamp) returns SalesOrders;
  };

  @readonly
  @cds.persistence.skip
  @restrict: [{ grant: 'READ', to: ['SalesOrderReport.Read', 'SalesOrderReport.Admin'] }]
  entity SalesOrderItems {
    key SalesOrder              : String(10);
    key SalesOrderItem          : String(6);
        Material                : String(40);
        SalesOrderItemText      : String(40);
        Plant                   : String(4);
        RequestedQuantity       : Decimal(15, 3);
        RequestedQuantityUnit   : String(3);
        DeliveredQuantity       : Decimal(15, 3);
        OpenQuantity            : Decimal(15, 3);
        FulfillmentPct          : Decimal(5, 1);
        NetAmount               : Decimal(15, 2);
        TransactionCurrency     : String(5);
        DeliveryBlockReason     : String(2);
        ItemBillingBlockReason  : String(2);
        ItemBlockSummary        : String(40);
        SDProcessStatus         : String(1);
        SDProcessStatusText     : String(20);
        IsRejected              : Boolean;
        Criticality             : Integer;
  }

  /** Audit-tracked extension rows; optimistic locking via @odata.etag on modifiedAt (FSD 8.2). */
  @restrict: [
    { grant: 'READ',            to: ['SalesOrderReport.Read', 'SalesOrderReport.Admin'] },
    { grant: ['CREATE','UPDATE'], to: ['SalesOrderExtension.Write', 'SalesOrderReport.Admin'] },
    { grant: 'DELETE',          to: ['SalesOrderReport.Admin'] }
  ]
  entity OrderExtensions as projection on db.OrderExtensions;

  // ---- value helps ----
  @readonly entity SalesOrganizations   as projection on db.SalesOrganizations;
  @readonly entity DistributionChannels as projection on db.DistributionChannels;
  @readonly entity SalesOrderTypes      as projection on db.SalesOrderTypes;
  @readonly entity OverallStatusCodes   as projection on db.OverallStatusCodes;
  @readonly entity CreditStatusCodes    as projection on db.CreditStatusCodes;
  @readonly @cds.persistence.skip entity Customers            as projection on bp.A_BusinessPartner { key BusinessPartner as Customer, BusinessPartnerFullName as Name };
}

annotate SalesOrderReportService with @(requires: 'authenticated-user');
