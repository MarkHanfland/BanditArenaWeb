# Manual UI test cases

Live Cognito and the Level 5 tenant. Automated Playwright covers the same screens against a mock API (`e2eAuthBypass`) or a demo seed. These cases cover the path a person actually signs in to.

Run the primary set before any edge case. Reset the fixture before the set, not between cases. Each case names the fixture state it needs so a failed case can be repeated after a reset.

Passwords stay in `BANDIT_E2E_PASSWORD` or `BanditArenaWeb/.test-login.local`. They are not written here.

## Staff already on the tenant

`scripts/Start-TestLogin.ps1` is the list. Tenant `operator-test-l5` (Level 5 Test Tenant A), venue `venue-l5-a1` (Venue A1). Tenant B and venue B1 exist so a case can prove a role cannot see them.

| Username | Role | Needed for the primary set |
|---|---|---|
| `test-operator` | `bandit-operator` | Yes. Dashboard and Safety Stop. |
| `test-venue-admin` | `bandit-venue-admin` | Yes. Venue A1 only. |
| `test-technician` | `bandit-technician` | Yes. Lands on Support. |
| `test-front-desk` | `bandit-front-desk` | Yes. Today's reservations and check-in. Not in the three names above, and the check-in case cannot run without it. |
| `test-account-owner` | `bandit-account-owner` | No. Edge: onboarding and invoices. |
| `test-billing-admin` | `bandit-billing-admin` | No. Edge: invoices, no device chrome. |
| `test-cloud-admin` | `bandit-cloud-admin` | No. Edge: catalog writes. |
| `test-fleet-admin` | `bandit-fleet-admin` | No. Edge: fleet, no venue operations. |

The three named users are present and are the right roles. They are not a complete primary cast. Add no new staff users for the primary set. Do not reuse a staff login as a player.

## Players

One inbox. The local part is `markh+test` plus a number.

| Address | Persona after reset | Used by |
|---|---|---|
| `markh+test1@banditdesigngroup.com` | Adult player, enrolled at Venue A1, current waiver, one completed session | Primary booking and history |
| `markh+test2@banditdesigngroup.com` | Adult player, enrolled at Venue A1, current waiver, no sessions and no future booking | Spare seat. Edge cases borrow this player. |
| `markh+test3@banditdesigngroup.com` | Not created | Edge: guardian |
| `markh+test4@banditdesigngroup.com` | Not created | Edge: minor |
| `markh+test5@banditdesigngroup.com` | Not created | Edge: second venue |
| `markh+test6@banditdesigngroup.com` | Not created | Next new persona. Do not skip numbers. |

Create test1 and test2 once. Reset never deletes them.

## Fixture `L5-MANUAL`

One named state. Every primary case starts from it.

- Venue A1 is open today, 09:00–21:00 in its own timezone.
- One treadmill at A1 is free from 15 minutes from now through the end of the day.
- One title is enabled on that treadmill, price posted, age rating allowing an adult.
- `markh+test1` has exactly one completed session: yesterday, 30 minutes, Venue A1, that title.
- `markh+test1` and `markh+test2` have no reservation in the future and no active session.
- No other `markh+test*` mailbox has a reservation or a session.

## Reset

Run this before a primary pass. It does not change staff, passwords, waivers, or enrollments.

1. Cancel every future reservation whose player email is `markh+test1@banditdesigngroup.com` or `markh+test2@banditdesigngroup.com`.
2. Close any active session for those two players.
3. Delete sessions for those two players except the single baseline session for test1. If that baseline session is missing, create it again with yesterday's date, 30 minutes, Venue A1, and the fixture title.
4. Confirm Venue A1 still has the fixture title enabled and the posted price unchanged.
5. Write the reset time and the operator name in the run notes.

A case that books a slot leaves that reservation for the next case. The next case names that residue. A failed case is repeated only after a new reset.

## How this sits next to automation

| Automated | What it already proves | What remains manual |
|---|---|---|
| `tests/e2e/role-journeys.spec.ts` | Landing page and Safety Stop visibility, mock API | Real Cognito and the Level 5 tenant |
| `tests/e2e/cloud-happy-path.spec.ts` | Enrollment, book, content, fleet, mock API | The same journey as a signed-in person |
| Portal `tests/book.spec.js`, `activity.spec.js`, `pass.spec.js` | Wizard, history, pass, mocked or seeded | Live plus-address mail and a real venue calendar |
| `tests/e2e-live/venue-admin.spec.ts` | One live venue-admin path | Operator, technician, front desk, and the player |

Do not re-test contrast, axe, or tablet layout here. Those fail in Playwright.

## Primary cases

### MT-P01 Player sign-in

- **Player:** `markh+test1@banditdesigngroup.com`
- **Automated neighbor:** `portal.spec.js`
- **Steps:** Open the player portal. Sign in as test1.
- **Expected:** Home opens. The player name is test1. No staff console and no Safety Stop are shown.

### MT-P02 Session history baseline

- **Player:** test1
- **Needs:** Fixture baseline session.
- **Automated neighbor:** `activity.spec.js`
- **Steps:** From Home, open All sessions. Open the one row.
- **Expected:** One session. Venue is Venue A1. Duration is 30 minutes. The date is yesterday in the venue timezone. Share and download offer that summary and no telemetry chart.

### MT-P03 Book a solo session

- **Player:** test1
- **Needs:** A free treadmill at A1 at least 15 minutes from now.
- **Automated neighbor:** `book.spec.js`, `cloud-happy-path.spec.ts`
- **Steps:** Book an Experience. Who is playing: Me. Venue: Venue A1. Title: the fixture title. Time: the next free slot today. Read Review Booking. Confirm.
- **Expected:** Review shows the treadmill-time total, the amount due now, the amount due later, and the late-cancellation window in hours. The window is the venue's value, not a number typed into the page. Confirmation names A1, the title, and the slot. A second booking on top of that same slot is refused.

### MT-P04 Front desk sees the booking

- **Staff:** `test-front-desk`
- **Needs:** The reservation from MT-P03.
- **Automated neighbor:** `role-journeys.spec.ts`, `frontdesk.stub.spec.ts`
- **Steps:** Sign in. Land on Reservations. Find test1.
- **Expected:** The reservation is on the grid in venue time, status booked. Safety Stop is absent. The device status band is absent.

### MT-P05 Operator dashboard

- **Staff:** `test-operator`
- **Automated neighbor:** `role-journeys.spec.ts`
- **Steps:** Sign in.
- **Expected:** Dashboard opens. Safety Stop is visible. The signed-in venue is A1. Tenant B is not listed.

### MT-P06 Technician landing

- **Staff:** `test-technician`
- **Automated neighbor:** `role-journeys.spec.ts`
- **Steps:** Sign in.
- **Expected:** Support opens. Fleet and venue configuration are not offered.

### MT-P07 Venue administrator scope

- **Staff:** `test-venue-admin`
- **Automated neighbor:** `venue-admin.spec.ts`
- **Steps:** Sign in. Open the venue record and the media library.
- **Expected:** Venue A1 opens. The fixture title is listed with its posted price. Venue B1 does not open.

## Edge cases (not in the first pass)

Reset back to `L5-MANUAL` before this set. Create the extra mailbox only when the case says so.

| Id | Case | Player or staff |
|---|---|---|
| MT-E01 | test2 books the same slot test1 already holds | test2 |
| MT-E02 | test1 books a second overlapping time | test1 |
| MT-E03 | Cancel inside the late window and read the kept deposit | test1 |
| MT-E04 | No-show after the grace period releases the machine | front desk |
| MT-E05 | Front desk check-in by code, then operator start | front desk, operator |
| MT-E06 | Account owner sees invoices and no Safety Stop | `test-account-owner` |
| MT-E07 | Billing admin sees invoices and no device band | `test-billing-admin` |
| MT-E08 | Venue admin cannot edit the offering catalog | `test-venue-admin` |
| MT-E09 | Guardian books for a minor | test3, test4 |
| MT-E10 | Group booking, leader pays, one machine short | test1, test2 |
