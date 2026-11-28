'use strict'
/**
 * LOCAL-DEV / TEST ONLY. Registered from /server.js when API_SALES_ORDER_SRV is mocked.
 * Reproduces the S/4HANA behaviour the FSD relies on (TC-07): authorisation object V_VBAK_VKO is enforced
 * per user via principal propagation, so a user only sees orders of the sales organisations assigned to
 * them. Mock users carry the allowed orgs in the `SalesOrg` attribute; users without it are unrestricted.
 */
module.exports = srv => {
  srv.before('READ', 'A_SalesOrder', req => {
    const orgs = req.user?.attr?.SalesOrg
    if (!orgs) return
    const guard = [{ ref: ['SalesOrganization'] }, 'in', { list: [].concat(orgs).map(val => ({ val })) }]
    const S = req.query.SELECT
    S.where = S.where ? [{ xpr: S.where }, 'and', ...guard] : guard
  })
}
