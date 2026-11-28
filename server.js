'use strict'
const cds = require('@sap/cds')

// In local development / tests the S/4HANA APIs are mocked from srv/external/data/*.csv.
// Add the mock-only org-authorisation behaviour on top; never active against a real destination.
cds.on('served', () => {
  const s4 = cds.services.API_SALES_ORDER_SRV
  if (s4 && !(s4 instanceof require('@sap/cds/libx/_runtime/remote/Service.js'))) require('./srv/external/mock/API_SALES_ORDER_SRV.js')(s4)
})

module.exports = cds.server
