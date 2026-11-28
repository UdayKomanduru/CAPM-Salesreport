/** Minimal subset of API_BUSINESS_PARTNER: customer names and sold-to value help. */
@cds.external: true
service API_BUSINESS_PARTNER {
  entity A_BusinessPartner {
    key BusinessPartner         : String(10);
    BusinessPartnerFullName     : String(81);
  }
}
