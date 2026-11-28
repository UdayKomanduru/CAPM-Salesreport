namespace vaibe.salesreport;

using { managed } from '@sap/cds/common';

/**
 * BTP-side extension attributes for an S/4HANA sales order (FSD 7.2).
 * Keyed by the S/4HANA SalesDocument number; never written back to S/4HANA.
 * `managed` gives createdAt/createdBy/modifiedAt/modifiedBy; modifiedAt carries
 * @odata.etag, which is the optimistic-locking token (FSD 8.2).
 */
entity OrderExtensions : managed {
  key SalesOrder     : String(10);
  IsEscalated        : Boolean default false;
  TargetDispatchDate : Date;
  FulfillmentNotes   : String(1000);
}

/** Value-help code lists (stand-ins for the S/4HANA organisational value-help CDS services). */
entity SalesOrganizations {
  key SalesOrganization : String(4);
  Name                  : String(40);
}

entity DistributionChannels {
  key DistributionChannel : String(2);
  Name                    : String(40);
}

entity SalesOrderTypes {
  key SalesOrderType : String(4);
  Name               : String(40);
}

entity OverallStatusCodes {
  key code : String(1);
  name     : String(20);
}

entity CreditStatusCodes {
  key code : String(1);
  name     : String(20);
}

// optimistic locking token for concurrent edits (FSD 8.2)
annotate OrderExtensions with { modifiedAt @odata.etag };
