# Mobile web pilot

Use the responsive web app on phones; no app store download is required.
The mobile navigation exposes Events, Feed, Clubs and Profile. Notifications
and the rest of the navigation remain in the header/menu. Desktop keeps the
sidebar. Public events can be opened as a guest. The event page puts RSVP
before long descriptions and can use the device share sheet, copy a public
URL, or display the URL for manual copying. Login returns to the original
event/check-in link.

## Staging checks on physical devices

Use an HTTPS staging URL and a current iPhone/Safari and Android/Chrome:

- Open a shared public event as a guest, tap Share, cancel, then sign in and RSVP.
  For a full event, check that the waitlist status is shown.
- Open the campus menu, return from a menu item, and rotate the phone. Check that
  bottom tabs and actions aren't under a system inset or obscured by the keyboard.
- As a club organizer, open the event's attendance, generate a QR and scan it
  with a second phone's camera. Sign in if needed and explicitly confirm.
- Scroll the organizer's attendance list, search and manually mark/undo a test
  attendee. Verify the count refreshes. Repeat with large system text enabled.

Don't send organizer check-in QR links using the public event Share button;
it shares only the public event page. No offline RSVP/check-in is provided.
