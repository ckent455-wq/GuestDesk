# GuestDesk 0.9.0

Windows x64 pilot for testing hotel operations with fictional data. The [published builds](https://github.com/ckent455-wq/GuestDesk/releases) may differ from this source build.

## Second review · Try these workflows

Use the Windows app for the full staff experience. The browser-only file preview has no staff service. [Review notes and references](HOTEL-REVIEW.md) cover the pilot limits and the vendor's published rate-editor screenshots.

1. **Tape chart** opens at staff sign-in for employees who can book. Click a calendar date or choose **Calendar → Tape chart** to start on that day. The horizontal grid covers 14 nights. The rooms-left line covers the whole hotel. Choose **Sort by room** to switch from room-type groups to inventory order. Click a plus sign to start a booking in that room, extend the departure, check the total and reserve. Open a colored stay to manage it.
2. **+ New group** reserves several rooms in one transaction. Use **Groups** to add rooms, manage individual stays and cancel outstanding reservations. **Add to waitlist** records a request without taking a room off sale. Use **Waitlist → Reserve** to review an available match and confirm the actual booking. There is no automatic booking or notification.
3. **Housekeeping** opens the selected day's room list. Choose one or more rooms and use **Mark clean** or **Mark dirty**. The top checkbox selects all visible rooms. All properties appear for the owner and employees with cross-property housekeeping access.
4. **Maintenance → + Work order** records the issue, assignment and notes. Set **Out of order** to block inventory until the return date. **Complete** opens the resolution for review. The owner can work across hotels. **Email chart** prepares a draft for the visible rows in your mail application. Review its contents and recipient before sending. Copy the chart for longer reports.
5. **Setup** controls location, check-in and checkout times, guest policies, maintenance contact, room types, employee accounts, security profiles and tax rules for the selected property. Profiles are reusable templates. Applying one copies its permissions. Adjust existing employee permissions separately. Active taxes apply to new room quotes or POS merchandise, rounded to cents per tax per night or sale. Existing quotes keep their saved tax.
6. **Rates → + Rate plan** creates a standard rate or a package. Package extras are added once to the first night. Choose stay limits, arrival days, date range, room type, maximum guests and channels. **+ Promo code** supports one percentage or fixed nightly discount, including eligibility by rate, length of stay and dates. Discounts apply before taxes and cannot reduce the price below zero.
7. **Guest booking link** is a pilot for a single reservation. First enable **Staff and online** on an eligible rate. From the tape chart, open a local preview or explicitly create a QR link on a trusted private Wi-Fi network. Links expire after 30 minutes, one confirmation or server restart. A guest selects dates, party size and an optional code. The service rechecks the offer and availability, then assigns a room. Anyone holding the link can book. Use fictional details only. The link uses local HTTP, with no public hosting, payment processing or connection to the hotel's website.
8. **Point of sale** records a sale without a stay. Record cash or an externally completed transaction. Issue a local gift code and apply it to a later purchase with enough credit to cover the total. These codes are for simulated purchases only. RDS is a designated integration area and has no active connection.
9. **Reports** compares the selected property by month or custom range up to 366 days against the previous year. Filter revenue to rooms, POS or folio extras. **View journal** opens all activity for those dates in Financials, including manual payments and gift liability. Use the journal CSV to inspect individual entries. Only locally priced stays contribute room revenue. Occupancy uses current inventory, recorded open blocks and assigned stays. Historical property changes are not reconstructed.

## Sign-in and staff access

Open **GuestDesk Pilot** on the Windows computer. The first hotel is **001 · The Saint George Hotel**. On a fresh install the owner chooses a personal passphrase for the username **manager**. On upgrade from a shared account, the owner must also enter the previous shared passphrase and choose a different personal one. Keep the owner credentials private. If the verification step expires, reopen the desktop shortcut. Assign a separate account to each employee before sharing access.

* **Staff access** lets a manager add, edit, disable or reset an employee account. Saving a change signs that employee out. Select a security level or adjust its individual permissions. Select your own name to change your passphrase. The older **Demo settings** invitation preview only simulates email. Use **Staff access** for actual accounts.
* **Add property** in Staff access assigns a unique ID from 001 through 999 on this installation. Property 001 uses the supplied Saint George layout. Other properties have independent room numbers and types. The owner can switch hotels in the header and provision the first manager at each hotel. Employees use their hotel's three-digit ID, username and personal passphrase.
* **Tape chart** displays availability by room and night. Drag a stay to preview a move. **Groups** reserves selected rooms together with a shared contact, optional separate guest names and individual folios. Add rooms, manage individual stays or cancel the remaining reserved rooms together. Checked-in guests and posted entries stay intact.
* **Maintenance** creates a work order. Choose **Out of order** to prevent new bookings until the return date or resolution. An open ticket alone leaves the room on sale. Move conflicting stays first.
* **Housekeeping** opens the daily report. Select a date, filter by property, floor or status, check rooms and choose **Mark clean** or **Mark dirty**. The top checkbox selects the filtered rooms. Status carries forward until the next dated change. The owner can grant housekeeping across properties. Other staff see their assigned hotel. The owner’s WebRezPro import and prep checklist remain below the daily report.
* **Rates → Override nights** replaces the price on a plan for selected nights, including both endpoints. Enter a reason. Use **Use regular price** to clear the override. Minimum stays, stay windows and sales stops remain in effect. Existing quotes keep their price. To reprice a reservation, edit it and explicitly choose the current plan.
* **Financials** shows room-night charges plus charges less credits, taxes, payments less refunds and the change in balances. Select an inclusive range and choose **Apply** before exporting the displayed journal. Reversals appear on the posting day and offset their original category. Outstanding balances span all dates. Scheduled room nights include future bookings and are not a statement of earned revenue. CSV exports can include guest names. Store them securely.

The [first-pass review](HOTEL-REVIEW.md) includes the permission matrix, research, integration boundaries and test plan.

## Front desk


Use fictional data. Choose **Front desk** in the shortcut bar. The hotel has **26 rooms**. The Saint George layout has 12 rooms on the second floor (201–212) and 14 on the third (301–312, 314–315). **Tape chart → Floor plan** shows the room types and reservation status by date. Filter by floor or room type, then choose a room to reserve. Managers can change room types or restore the supplied layout under **Room setup**. Existing customized inventories and occupied placeholder rooms are preserved for review. Under **Room setup**, paste room numbers or names, one per line or separated by commas. Check the live count before saving. Imported stays with unmatched rooms still count toward capacity. **Rates** starts with a sample USD plan. Set nightly and Friday/Saturday prices, a minimum stay, optional stay window and sales status. Saved quotes are retained. Moving dates requires a new quote.

* **Tape chart** shows 14 nights. Pick a free night or drag a reservation to review a move. Departure day is available for another booking. Overlapping reservations and out-of-order rooms are excluded from room choices.
* **Reservations** includes saved report stays. Check **Review** for incomplete dates, unknown rooms, conflicts and missing source stays. A partial report holds only the reported night. Choose **Set local rate & manage** to confirm dates and create a priced local copy. A changed room or dates on a later import may appear separately. Review the copy and cancel obsolete reservations manually.
* **Housekeeping** records current readiness and assignments. Mark a room clean or inspected before checking in. Checkout marks it dirty. Early checkout releases unused nights with a one-night minimum. **Maintenance** tracks work orders. Out-of-order blocks end on the return date or when resolved.
* **Folios** lists room charges and manual entries. Record taxes, payments, refunds or adjustments, reverse mistakes and print a statement. Additional tax entries can be posted manually. Balances include all quoted nights. Payments are bookkeeping entries only.

Front desk records use a separate encrypted store in the Windows staff database. Resetting demo data or clearing a report leaves these records intact. They do not update the original report, overview, directory, email jobs or external booking channels. The file preview uses unencrypted browser storage for fictional data only.

## Getting started

Choose **Start tour** on your first visit. Follow the highlighted buttons to see arrivals, packages, alerts and housekeeping. The tour lets you practice choosing **Upload report** without opening a file. Choose **Tutorials** in the staff menu to replay the tour or search for a task.

In **Alerts**, choose **Booked packages** or **Short notice** to filter the list. Short notice covers bookings made on arrival day or one or two days earlier. Use **Mark package prepared** and **Mark short notice handled** separately. **Completed actions** lets you reopen an item. Clearing an alert keeps the reservation on the calendar and leaves WebRezPro unchanged.

## Staff access and data protection

Open **GuestDesk Pilot** from the desktop. The Windows launcher verifies the initial setup automatically. Choose a unique staff passphrase of 15 or more characters, save it in a password manager and select **Open front desk**. If you opened a browser bookmark first, reopen the desktop shortcut. For manual setup, choose **Use a setup code instead** and use the one-time code in **%LOCALAPPDATA%/GuestDeskPilot/staff-setup.txt**. The file is removed after setup. Employees use individual logins. There is no online reset. Use **Lock** when leaving the desk. Background mail continues during lock. Staff sessions expire after 15 minutes of inactivity or eight hours.

GuestDesk encrypts calendar and guest directory payloads, staff workspace content, mail settings, parsed Gmail records, shift notes and request text with AES-256-GCM. A Windows current-user DPAPI key protects the data key. The first secure start migrates existing fields. Older builds cannot read these fields. App-generated SQLite backups from then on retain encryption. Recovery needs the original Windows user profile and machine. Timestamps, counts, status fields and other metadata remain visible. Earlier backups, source reports, file previews, printed materials, clipboard, emails and browser history are outside this protection. Do not rely on encryption against malware running under the same Windows account.

Never collect payment credentials, card numbers, verification codes or bank details in this app. Use an approved payment processor. Checks for recognizable payment details are best effort. Email delivery masks common email addresses and US phone numbers, but notes and package text can still contain personal information. Keep them free of sensitive details. Test only with fictional guests. Before real use, plan individual staff accounts, encrypted phone transport, protected backups with tested recovery, retention and independent security review.

## Try a phone and computer

1. Run the Windows x64 installer for your build. Close any older GuestDesk server window. Run the EXE on Windows 10/11 x64 with .NET Framework 4.8. It installs under your local Windows account and opens the staff dashboard. Keep the console window open. Use the **GuestDesk Pilot** desktop shortcut to reopen it.
2. Use a trusted home Wi-Fi network. Put the phone on the same Wi-Fi as the computer. On the computer choose **Connect phone**, then **Create QR code**. Scan it with the phone camera. The phone needs only a browser.
3. On the phone select **Request service**, **Extra towels**, then **Send to desk**. The connected requests section on the computer refreshes every few seconds. Choose **Reply / update**, enter a reply and change the status. Keep the guest tab open to see the response.
4. Use **Connect phone → End link** after the test. Close the server window to stop. The guest link expires after eight hours or a restart. A new link starts a separate test stay. Anyone with a link can see its requests.

The staff server listens only on loopback. The phone listener starts when staff create a QR code and closes shortly after the link ends. It uses TCP 4318 on a private IPv4 network interface. If pairing fails, check the computer is awake, the phone is on Wi-Fi, the network allows devices to communicate, and local policy permits the app. Avoid public networks, router port forwarding or disabling firewalls. The connection is plain HTTP. Use fake data only.

## Guest calendar

The desktop sidebar keeps the month visible above a scrolling menu. Pick a day or choose Date range and select two dates. Overview opens with incoming reservations. Use the totals to see all stays, stayovers, departures or packages and notes. On the full Guest calendar use Overview & arrivals for the same dates. On narrow screens use Dates at the top. Each reservation appears once, even if it spans several categories. Departure day is included for turnover planning. The report covers reservations present in the current data source only.

Use Housekeeping to import a sample WebRezPro spreadsheet. Check column matches for guest names, dates, room type, party size, rates and notes. Choose **Save to calendar** once after previewing the file. Open **Guest calendar** to browse all dates. The Windows app saves mapped stays, notes, packages and per-day prep checks in SQLite across restarts. The browser-only file preview uses a separate IndexedDB database. Rows without a full date pair appear only on the service date. Demo and imported stays are separate.

Re-importing matches reservation ID and room, or guest, room and dates if there is no ID. Unlisted rows remain. Canceled and inactive rows require matching IDs and rooms and a confirmation. Choose Replace for a complete replacement, including moved rooms or missing cancellations. Review mapped fields before saving. Changes to setup details reset prep checks for that reservation.

## Booking alerts

Open **Alerts → Short notice & packages**. Map the original Booking date (Date booked or Created on), Arrival, Departure, Rate type and Package when importing. Same-day, one-day and two-day lead times are flagged through check-in day, based on calendar dates. Missing dates do not default to the upload date. Re-import older reports with booking dates to enable timing checks. A stay with a rate-mapped or explicit package remains visible until checkout, including preparation status. One row can show both labels. Use Open housekeeping to check the setup.

Overview filters the summary by selected dates. Alerts shows all active notices from the saved calendar, or demo stays when no report is saved. These notices use the latest saved data. There is no automatic Expedia feed.

### Gmail booking monitor

1. In **Alerts → Email settings**, use the Gmail address that receives the booking notifications. Set the recipient and enable immediate alerts. This connection requires a Google app password and IMAP access. If your account does not support these, leave monitoring off.
2. Under **Alerts → Set up Gmail**, enter the exact From address from a trusted Pulse or Expedia notification. Optionally narrow by subject. Test a redacted sample in the preview. Check the result before enabling. Save the monitor again after editing rate mappings.
3. Turn on **Watch for booking emails** and look for **Watching Gmail**. Leave the staff server running with internet access. Gmail Inbox events trigger checks and the server checks every 30 seconds as a fallback. Mail that skips the Inbox is missed. Enabling starts with new messages. On reconnect the monitor checks for missed matching mail still in the Inbox.

The connection opens the Inbox read-only. An app password is broader than read-only permission. No full messages or attachments are saved. New matching bookings are added to the local staff calendar, including ordinary stays without alerts. Guest names, room details, dates, packages and notes are saved when available. Named guests also appear in the local directory. The dashboard refreshes automatically, deferring changes while an editor or report preview is open. Matching is based on sender address and optional subject, not independent verification of a booking. Review originals in Gmail. Use fictional test data and a test account until verified with a redacted example. Gmail does not write to WebRezPro. The monitor does not backfill previously processed email. A check-in date and a booking reference or guest name are required. Missing checkout dates appear on check-in day only. Changes and cancellations with matching references update Gmail stays. Conflicts with existing report stays require review. Use a matching reservation ID when importing reports to avoid duplicates.

The parser expects labeled US or ISO dates plus a reservation reference or booking-related subject. A new booking without a booking date uses the Gmail receipt day in Weston as an estimate. Delayed or forwarded messages can therefore misclassify bookings. Unknown formats, messages larger than 2 MB and missing check-in dates may require review. Attachments are not parsed. Cancellations with matching references clear Gmail alerts. Duplicate suppression works best with the same reservation reference, room and package text in both sources.

### Immediate booking emails

Go to **Alerts → Email settings**. Set the Gmail sender, app password and recipient, check **Immediate booking alerts**, then save. Weekly delivery is independent and uses the same addresses. Enable after saving the initial report to avoid emailing all qualifying stays on the first upload.

When a report is saved, the staff server attempts one email covering all newly detected short-notice bookings and packages. The message includes room, reservation reference, dates and package details. It omits separate guest name and notes fields. Existing stays are skipped on activation. Repeated imports and preparation checks do not resend the same alerts. Map stable reservation IDs for reliable matching. Without IDs, matching uses guest name, room and dates. Correcting those fields can create new alerts.

Check **Alerts** for the latest delivery status. If delivery is unconfirmed, check Gmail before retrying to avoid duplicates. Retry includes only still-active alerts. Turning alerts off or changing recipients clears outstanding retries. Acceptance by the mail server does not guarantee inbox delivery.

## Guest history and outreach

The Windows staff dashboard saves a separate hotel directory in local SQLite. Use fictional pilot data only. The directory is encrypted locally and requires staff sign-in. The phone has no directory route. Browser demo contacts and campaigns remain separate.

* In **Guests & stays**, add a guest or import a housekeeping report with Guest Name, Guest ID, Email, City, State, Country, Postal Code, Birthday, Anniversary or Special Occasion and Occasion Date. Annual fields keep month and day. Confirm column matches first. The directory matches guest ID, existing reservation or name plus email. Review and merge duplicates manually. Merging clears marketing consent. Staff edits take priority over later imported contact fields.
* **VIP** starts at four distinct completed departure dates. Past departures count automatically, today's departure counts with a checked-out or completed status. Future and incomplete stays do not count. Use Add past stay to fill gaps. Clear or replace keeps past history. Apply cancellations with matching reservation ID and room. Deleting a profile leaves calendar rows and backups intact. A subsequent import can recreate it.
* **Overview** shows the next 30 days of recurring occasions. February 29 appears on February 28 in non-leap years. **Insights** shows guest origins, repeat visits, occasion months and email permission.
* In a profile, assign comma-separated groups and check marketing permission only with guest consent. In **Campaigns** filter the audience, review and copy BCC addresses. Missing consent and duplicate addresses are excluded. No campaign is sent by GuestDesk.

## Weekly overview email

In the Windows staff app, open **Overview → Preview week**. The Monday–Sunday plan includes daily notes, housekeeping and package checks, reservation notes, guest requests, rate types and special occasions. Use **Daily notes & occasions** to edit a date. The preview reads saved imports and paired phone requests, including older open items. Check suspected occasions marked Verify. Demo stays and browser inbox items are excluded.

Under **Email settings**, enter one recipient. You can save or change it while delivery is off. To send real email, enter the Gmail sender address and a [Google app password](https://support.google.com/accounts/answer/185833), enable delivery and save. Use fictional test data only. The password is encrypted for the current Windows user. Anyone with access to this staff dashboard can change the recipient. Turn off both types of delivery and select Forget saved password to disconnect. Revoke the password in Google to invalidate backup copies too.

Leave the computer awake and GuestDesk running with internet access on Mondays at 7 AM Weston time. If already enabled, the server can catch up later that Monday. A missed Monday is skipped. Check Overview for delivery status after refreshing. Unconfirmed attempts are not retried automatically.

## Updates

The app checks GitHub Releases at startup. When a newer signed package is available, choose **Update & restart** on the dashboard. Save edits and print any temporary reports first. The app verifies the package signature, backs up SQLite and restarts. Reconnect phones using a new link. The previous version is retained if startup fails. The **Updates** button checks again manually.

Versions 0.1.0 and 0.2.0 require the one-time Setup download. The Windows EXE is not Authenticode signed. Use the official release only. If Windows blocks it, do not disable security controls. If the browser does not open, check http://127.0.0.1:4317/ and %LOCALAPPDATA%/GuestDeskPilot/startup.log. If no log exists, record the Windows error and check the machine is Windows x64.

Development runs started with node directly are check-only. Release builders need the existing private Ed25519 key outside the checkout. Run node sign-release.cjs after building to sign the ZIP. Back up the signing key securely. Do not replace the public key when publishing an update.

## Scope

The saved staff calendar and paired room 204 pilot requests, replies and statuses use the local SQLite backend. The computer shows the most recent 100 items plus older open requests. Open **Alerts** to review and reply to messages, service requests, extras and preferences from the paired phone. Completed and declined items leave Alerts. Demo settings controls the pop-up and badge for each category. These are in-app alerts while the dashboard is visible. Closing a link does not delete staff history. Closed requests and feedback older than seven days are removed at startup. Data is stored under %LOCALAPPDATA%/GuestDeskPilot. With the server stopped, deleting that folder permanently clears test history. The guest device has no staff routes. The other dashboard tools and Guest view are simulations. Browser-only file previews use unencrypted browser storage. The original workbook is not retained. Saved calendar records are encrypted locally and kept until cleared or replaced. Clearing does not remove pre-update backups. Do not use actual guest records. No live WebRezPro, Expedia, or SMS service is connected.

From the source checkout, run `node verify-release.cjs` to compare versions and verify the public release download. The Actions workflow example is inactive.

## Development

Use Node 24.24.0 on Windows. Install dependencies with npm ci --prefix GuestDesk --ignore-scripts. Run node GuestDesk/server.cjs from the repository root. Run build.ps1 with PowerShell to build a ZIP. The build downloads the pinned official Windows Node distribution and verifies its SHA-256. The bundled runtime license is in runtime/LICENSE. The QR generator and SheetJS licenses are included in GuestDesk. UI tests require Playwright and Microsoft Edge.

Hotel imagery belongs to its respective owners. [Logo source](https://westonirish.com/wp-content/uploads/2018/05/stgeorgelogo.png) and [exterior photo source](https://gonorthkc.com/directory/the-saint-george-hotel/). Local guide sources include [Weston Chamber](https://www.westonmo.com/play), [Missouri State Parks](https://mostateparks.com/park/weston-bend-state-park) and [ACHP](https://www.achp.gov/preserve-america/community/weston-missouri).
