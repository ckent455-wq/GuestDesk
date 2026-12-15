# GuestDesk 0.4.0

[![Latest version](https://img.shields.io/github/v/release/ckent455-wq/GuestDesk)](https://github.com/ckent455-wq/GuestDesk/releases/latest) · [Download latest release](https://github.com/ckent455-wq/GuestDesk/releases/latest)

A Windows x64 test build for guest service and housekeeping. This independent pilot uses fictional stays. It is not a production front desk, reservation system or official hotel channel.

## Try a phone and computer

1. Download **GuestDesk-Setup-v0.4.0-Windows-x64.exe** from [Releases](https://github.com/ckent455-wq/GuestDesk/releases/latest). Close any older GuestDesk server window. Run the EXE on Windows 10/11 x64 with .NET Framework 4.8. It installs under your local Windows account and opens the staff dashboard. Keep the console window open. Use the **GuestDesk Pilot** desktop shortcut to reopen it.
2. Use a trusted home Wi-Fi network. Put the phone on the same Wi-Fi as the computer. On the computer choose **Connect phone**, then **Create QR code**. Scan it with the phone camera. The phone needs only a browser.
3. On the phone select **Request service**, **Extra towels**, then **Send to desk**. The connected requests section on the computer refreshes every few seconds. Choose **Reply / update**, enter a reply and change the status. Keep the guest tab open to see the response.
4. Use **Connect phone → End link** after the test. Close the server window to stop. The guest link expires after eight hours or a restart. A new link starts a separate test stay. Anyone with a link can see its requests.

The staff server listens only on loopback. The phone server uses TCP 4318 on a private IPv4 network interface. If pairing fails, check the computer is awake, the phone is on Wi-Fi, the network allows devices to communicate, and local policy permits the app. Avoid public networks, router port forwarding or disabling firewalls. The connection is plain HTTP. Use fake data only.

## Guest calendar

Select Calendar or expand Choose dates in the sidebar. Pick a day or choose Date range and select two dates. Each reservation appears once, even if it spans several categories. Departure day is included for turnover planning. The report covers reservations present in the current data source only.

Use Housekeeping to import a sample WebRezPro spreadsheet. Check column matches for guest names, dates, room type, party size, rates and notes. Choose **Save to calendar** once after previewing the file. Open **Guest calendar** to browse all dates. The Windows app saves mapped stays, notes, packages and per-day prep checks in SQLite across restarts. The browser-only file preview uses a separate IndexedDB database. Rows without a full date pair appear only on the service date. Demo and imported stays are separate.

Re-importing matches reservation ID and room, or guest, room and dates if there is no ID. Unlisted rows remain. Canceled and inactive rows require matching IDs and rooms and a confirmation. Choose Replace for a complete replacement, including moved rooms or missing cancellations. Review mapped fields before saving. Changes to setup details reset prep checks for that reservation.

## Updates

The app checks GitHub Releases at startup. When a newer signed package is available, choose **Update & restart** on the dashboard. Save edits and print any temporary reports first. The app verifies the package signature, backs up SQLite and restarts. Reconnect phones using a new link. The previous version is retained if startup fails. The **Updates** button checks again manually.

Versions 0.1.0 and 0.2.0 require the one-time Setup download. The Windows EXE is not Authenticode signed. Use the official release only. If Windows blocks it, do not disable security controls. If the browser does not open, check http://127.0.0.1:4317/ and %LOCALAPPDATA%/GuestDeskPilot/startup.log. If no log exists, record the Windows error and check the machine is Windows x64.

Development runs started with node directly are check-only. Release builders need the existing private Ed25519 key outside the checkout. Run node sign-release.cjs after building to sign the ZIP. Back up the signing key securely. Do not replace the public key when publishing an update.

## Scope

The saved staff calendar and paired room 104 pilot requests, replies and statuses use the local SQLite backend. The computer shows the most recent 100 items. Closing a link does not delete staff history. Requests older than seven days are removed at startup. Data is stored under %LOCALAPPDATA%/GuestDeskPilot. With the server stopped, deleting that folder permanently clears test history. The guest device has no staff routes. The other dashboard tools and Guest view are simulations using browser storage. The original workbook is not retained. Saved calendar records are local, unencrypted and kept until cleared or replaced. Clearing does not remove pre-update backups. Do not use actual guest records. No live WebRezPro, Expedia, SMS, or email service is connected.

From the source checkout, run `node verify-release.cjs` to compare versions and verify the public release download. The Actions workflow example is inactive.

## Development

Use Node 24.24.0 on Windows. Run node GuestDesk/server.cjs from the repository root. Run build.ps1 with PowerShell to build a ZIP. The build downloads the pinned official Windows Node distribution and verifies its SHA-256. The bundled runtime license is in runtime/LICENSE. The QR generator and SheetJS licenses are included in GuestDesk. UI tests require Playwright and Microsoft Edge.

Hotel imagery belongs to its respective owners. [Logo source](https://westonirish.com/wp-content/uploads/2018/05/stgeorgelogo.png) and [exterior photo source](https://gonorthkc.com/directory/the-saint-george-hotel/). Local guide sources include [Weston Chamber](https://www.westonmo.com/play), [Missouri State Parks](https://mostateparks.com/park/weston-bend-state-park) and [ACHP](https://www.achp.gov/preserve-america/community/weston-missouri).
