# CampusConnect pilot: what to build and measure

Basic event discovery, registration, calendar sync, notifications and QR
check-in are not unique by themselves. See [CampusGroups event
registration](https://helpcenter.readyeducation.com/exploring-and-attending-events)
and [its QR self check-in](https://helpcenter.readyeducation.com/self-check-in-via-qr-code).
Differentiate through an easier first visit and a better loop for club
organizers. These are hypotheses, not verified market gaps.

| Priority | Proposal | Smallest useful test |
|---|---|---|
| 1 | **First-timer card**: show language, exact entrance/arrival instructions, who greets newcomers, cost and whether beginners can come alone. Keep it on the public link, before signup. | Give a student a share link. Can they decide if they can attend and explain how to find the room without asking the club? |
| 2 | **My Events**: one timeline for public and club-only registrations, waitlists, changes and QR attendance, using the server as the source of truth. Include a calendar link after a confirmed booking. | Student finds their next confirmed booking on their phone without the original message. Switching to waitlisted/cancelled never looks confirmed. |
| 3 | **Repeat what worked**: turn an event into the next edition and suggest which event to repeat using registration, check-in and voluntary feedback together. | Two pilot clubs publish a second event without the platform team doing it for them. Distinguish verified check-ins from true turnout; hide per-person history from cross-club reports and avoid small-group breakdowns. |

## Other findings for later review

- Mobile organizer flow needs a physical-phone check, especially QR camera and
  retargeting deep links after login. A synthetic browser is not a camera test.
- Account removal and last club administrator succession deserve policy tests
  and a clear handover option before a campus pilot. Do not delete user accounts
  to test this in a live installation.
- In-app polling or inbox refresh is not native push, SMS or email. Validate the
  in-app journey before adding a delivery channel that needs notification
  preferences and opt-in.
