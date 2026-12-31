# GuestDesk hotel review · 0.9.0

## Second review

The [testing guide](README.md) walks through the chart, waitlist, groups, housekeeping, work orders, sales, rates, booking links, reports and setup. Use fictional guests in the Windows build. The public booking website has not been changed.

### Rate creation references

WebRezPro published [screenshots of the standard and package rate form on page 11](https://webrezpro.com/wp-content/uploads/2021/11/Group-Folio-Bulk-Overrides-and-Rate-Edit-Form-Updates.pdf#page=11). The example shows descriptions, availability, discounts and policy overrides. The [rate management overview](https://webrezpro.com/rate-management/) describes packages and pricing models. These are public references, not a capture of the hotel's account.

GuestDesk groups inputs into price, eligibility, distribution, package inclusions and policy. The pilot uses a single package supplement and a promo code per stay. It does not implement derived or negotiated rate engines, channel distribution or automated yield management.

### Second review checks

Run `node GuestDesk/review-test.cjs` from the root with Playwright and Edge. Pass the extracted build directory as an optional argument. The test uses a disposable database. It creates individual and group stays, converts a waitlist request, blocks a room, checks the email draft, issues and spends test gift credit, tests taxes and a promo code in a separate guest session, rejects a changed quote, confirms one reservation, checks the expired link and verifies reports, permissions and a phone-width viewport. The operations suite also checks cross-property editing and role restrictions.

### Access changes

Managers can configure their own hotel's property, taxes and permission templates. The owner can also manage maintenance across properties. Booking access includes waitlist and single-use guest links. Rate access includes promotion codes and online visibility. Finance access includes comparison reports and POS entries. POS access enables sales and gift balances. Newly selected Front desk presets include POS. Previous individual assignments are preserved. Revisit staff permissions before enabling a new workflow.


## Access and security

Each installation assigns property IDs locally. Property 001 keeps the original front desk store, saved report, workspace, mail, directory and phone pilot. Additional hotels have separate front desk records. Only the owner at 001 can use the original report-import, mail, CRM, phone and update tools. There is no central identity registry or remote synchronization.

| Level | Default access | Limits |
|---|---|---|
| Owner · 001 / manager | All operations, configuration, switching properties, creating properties, cross-property housekeeping, original tools | Keep private. The old shared passphrase is retired during upgrade. |
| Manager | Staff, inventory, reservations, groups, readiness, work orders, rates, folios, financials and activity at one hotel | Cannot administer the owner, their own privileges, another hotel or cross-property accounts. |
| Front desk | Reservations, groups, check-in/out, room status, folios, reversals and POS | Can quote published rates. Cannot change rate plans, manage staff or run the financial report. |
| Housekeeping | Room inventory, status, assignments, arrival and departure indicators, bulk updates | No guest list, financial reports or prices. |
| Maintenance | Work orders and blocking dates | No guest names, account changes or finances. |
| Accounting | Read folios, financial activity and CSV export | Cannot post to a folio unless separately granted. |
| Custom | Specific permissions selected by the manager | Staff administration requires Manager. Only the owner can grant cross-property housekeeping. |

Application checks follow [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html). The service derives access from the signed-in session and validates property scope and requested changes. A property number identifies the hotel and is never the password. Employee changes revoke their active sessions. Ledger updates check revisions. Multi-property bulk changes commit together or fail together. Role-limited responses omit protected data. Recent activity records the actor, property and time for operational changes.

**Before using real guest data**, arrange an independent security and privacy review. The same Windows account controls the app files and database key. App permissions cannot protect against someone with unrestricted local Windows access. Limit access to the Windows desktop and backups. The pilot uses temporary HTTP guest pairing on trusted Wi-Fi. Do not expose its local ports to the internet. There is no multi-factor sign-in, remote identity provider, automated owner recovery, tamper-proof audit archive or legal retention policy. Assess those needs before deployment. Review access on role changes and disable former employees promptly.

## Comparison with WebRezPro

| Reference | Implemented here | Candidate for a later pass |
|---|---|---|
| [Room rates](https://webrezpro.com/rate-management/) | Plan rules, weekday and weekend pricing, date overrides, captured quotes and recent change history | Negotiated and derived rates, packages and automatic yield rules |
| [Group bookings](https://webrezpro.com/group-management/) | Multi-room reservations, shared contact, named guests, individual folios and release of remaining reserved rooms | Tentative allotments, cutoff dates, pickup tracking and master billing |
| [Accounting](https://webrezpro.com/accounting-software/) and [feature overview](https://webrezpro.com/features/) | Room and folio activity, adjustments, open balances and date-filtered exports | Night audit, automatic taxes, payment settlement, expenses and general ledger reconciliation |

The financial report is an operational journal. Payments are records entered by authorized staff. GuestDesk does not collect cards or move money.

## Website and integrations

The public [Weston Irish lodging page](https://westonirish.com/lodging/) lists three lodging options. On [The St. George Hotel page](https://westonirish.com/lodging/stgeorge-hotel/), **Book a Room Online** links to [WebRezPro's hosted property page](https://secure.webrez.com/hotel/787). That is the visible handoff. No access to the site's private settings or booking account was used. The hosted checkout and any background channel feeds remain unverified. The external booking ID is separate from the local GuestDesk ID. Other hotels were not provisioned from the website.

1. Keep the current booking link in place. Confirm who owns each property's inventory, the exact room and rate mappings, deposits, taxes, cancellation policy and authorized integration options with the hotel and provider.
2. Pick one authoritative inventory system. A future public booking service needs HTTPS, accurate nightly availability, expiring holds, atomic confirmation, duplicate-submission protection, cancellation handling and a hosted payment provider. A local report import cannot provide live availability.
3. Validate in a staging environment with fictional stays. Test the last available room, simultaneous requests, duplicate notifications, failed deposits, refunds and channel outages. Reconcile results against the authoritative calendar.
4. Only after hotel approval, point the site button to the approved hosted booking page. Keep a rollback link and monitor mismatched bookings. Assess channel manager, payment and accounting connections after the core workflow is accepted.

## Acceptance checks

Use a test installation. Add a second property with a room number shared by both hotels. Test individual employee permissions, rejected cross-property edits and immediate sign-out after disabling a user. Verify group totals against the dated quote, new bookings against a maintenance block, and filtered bulk status updates across hotels. Check checkout-day turnover, reversal totals and transaction export. The automated suites include operations-test.cjs, property-test.cjs, security-test.cjs, setup-test.cjs and staff-migration-test.cjs. The migration test takes paths to an extracted 0.7.2 and a new Windows build and uses an isolated temporary database.
