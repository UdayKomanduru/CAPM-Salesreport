/** Minimal subset of API_OUTBOUND_DELIVERY_SRV: delivered quantities per sales-order item (FSD 7.1). */
@cds.external: true
service API_OUTBOUND_DELIVERY_SRV {
  entity A_OutbDeliveryItem {
    key DeliveryDocument       : String(10);
    key DeliveryDocumentItem   : String(6);
    ReferenceSDDocument        : String(10);
    ReferenceSDDocumentItem    : String(6);
    ActualDeliveryQuantity     : Decimal(15, 3);
    DeliveryQuantityUnit       : String(3);
  }
}
