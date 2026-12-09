# CRM → website quote release

Use the matching CRM change (branch `preview/unified-sales-quotes-dec09`) together with this website change. Both should remain off production until release is authorized. No existing cost or legacy reference is migrated or approved by this change.

## Before release
- Run the two builds, `npm run check:unified-quote-db`, and the website's 10 FCL + 10 LCL match cases in `npm run check:public-quote`. Use test data and no real notification for browser checks. For local/browser verification use a separate database; do not insert pilot quotes into production as test data.
- Review existing external consumers before revoking legacy execution. The new website, assistant and TMS all call the same approved-price RPC; the old deployed bundles do not. CRM no longer offers a legacy publication switch.
- **No published prices are brought forward automatically.** Prepare individually authorized station prices if online pricing must be available at cutover. Confirm the eligible December procurement version for Zhengzhou→Warsaw 40HQ COC and SOC and the included fees. Xi'an→Warsaw LCL needs an approved unit price, minimum freight (before fee), fixed fee per shipment, and effective dates. Do not assume previously observed indicative prices are authorized. Door-to-station has a clean manual inquiry path in this version rather than reusing a rail-only price.

## Order and checks
1. Apply only the additive migration `20261209030521_unified_approved_sales_quotes.sql`. Check RPC return fields and permissions using anon/staff roles. The old website is still served; this first step does not close the legacy interfaces.
2. Deploy the matching website and CRM revisions. Validate actual website route `/quote`, CRM `/sales-prices.html` via workspace, error vs no eligible price, Warsaw equipment, and the customer centre handoff. If production has no approved prices, it must show inquiry rather than an amount. A real customer inquiry should not be submitted just to validate display.
3. Apply `20261209030525_retire_legacy_cost_quote_apis.sql` immediately after the new bundles are live. Confirm anon and ordinary customer calls to legacy cost-backed routes are denied and the new RPC and guest save continue working. Do not run both migrations indiscriminately while the old website is still served.
4. Publish only owner-approved selling prices, separately from procurement. Re-run the two Warsaw pilots and then the requested 10+10 live route checks without creating inquiries or sending emails. Note which routes are deliberately manual. Test a real authenticated portal flow only with an approved staging account and isolated notifications.

## Recovery
If the new UI needs rollback after legacy retirement, retain the safe no-price/inquiry experience. Do not restore anonymous grants to cost-backed endpoints just to recover displayed prices. Deactivate any misconfigured approved sale in CRM; active price terms are immutable by design. Additive SQL can remain in place without exposing records.
