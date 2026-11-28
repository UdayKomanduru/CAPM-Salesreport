/**
 * Minimal subset of SAP S/4HANA API_SALES_ORDER_SRV (OData V2) used by this app.
 * Hand-authored so the project builds and runs offline. For production, re-import the
 * full EDMX from api.sap.com / the system's /IWFND/MAINT_SERVICE and overwrite this file:
 *   cds import <API_SALES_ORDER_SRV.edmx> --as cds
 */
@cds.external: true
service API_SALES_ORDER_SRV {
  entity A_SalesOrder {
    key SalesOrder             : String(10);
    SalesOrderType             : String(4);
    SalesOrganization          : String(4);
    DistributionChannel        : String(2);
    OrganizationDivision       : String(2);
    SoldToParty                : String(10);
    PurchaseOrderByCustomer    : String(35);
    SalesOrderDate             : Date;
    RequestedDeliveryDate      : Date;
    TotalNetAmount             : Decimal(16, 3);
    TransactionCurrency        : String(5);
    OverallSDProcessStatus     : String(1);
    OverallDeliveryStatus      : String(1);
    TotalCreditCheckStatus     : String(1);
    DeliveryBlockReason        : String(2);
    HeaderBillingBlockReason   : String(2);
    CustomerPaymentTerms       : String(4);
    IncotermsClassification    : String(3);
    IncotermsLocation1         : String(70);
  }

  entity A_SalesOrderItem {
    key SalesOrder             : String(10);
    key SalesOrderItem         : String(6);
    Material                   : String(40);
    SalesOrderItemText         : String(40);
    Plant                      : String(4);
    RequestedQuantity          : Decimal(15, 3);
    RequestedQuantityUnit      : String(3);
    NetAmount                  : Decimal(16, 3);
    TransactionCurrency        : String(5);
    SalesDocumentRjcnReason    : String(2);
    DeliveryBlockReason        : String(2);
    ItemBillingBlockReason     : String(2);
    SDProcessStatus            : String(1);
  }

  entity A_SalesOrderHeaderPartner {
    key SalesOrder             : String(10);
    key PartnerFunction        : String(2);
    Customer                   : String(10);
  }
}
