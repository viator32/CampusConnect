# Event check-in

1. On the club's **Events** tab, open **View attendance** for the session.
2. Select **Generate check-in QR** and display the code. While the event is open,
   an organizer can also find a student by username and mark attendance manually.
3. Students who have a confirmed RSVP scan with their phone camera, sign in if
   needed, and select **Confirm check-in**. Opening the link alone does not count.
4. Select **Refresh attendance** to see phone check-ins. A wrong mark can be
   undone. The QR link must use a host students can reach from their own phones.

Club administrators and moderators can produce a three-minute QR challenge or manually
mark a confirmed attendee. Only the digest of the current code is stored. A new
challenge invalidates the previous one. To self-check in, a signed-in student must
have a confirmed RSVP and provide the event's current code. This is a convenience,
not proof of physical presence; codes can be forwarded. The organizer can monitor
attendance and correct the roster manually.

The organizer roster includes current confirmed RSVPs and historical checked-in
participants. `registered` distinguishes current RSVPs. `confirmedCount` counts
current RSVPs, while `checkedInCount` counts recorded visits, including anyone
who later withdrew. Organizer undo can remove a historical record. Account and
event deletion cascade to their attendance records. The API does not expose
emails or attendance data publicly.
