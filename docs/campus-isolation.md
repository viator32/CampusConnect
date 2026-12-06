# Incremental rollout to multiple campuses

Keep one deployment and one codebase. Do not fork the app for each university.
The catalog query is now database-paginated, but the application is still
single-campus. No second-campus data should be admitted before scoping is enforced.

1. Add a campus record (stable ID and slug, supported email domains, branding,
   timezone, enabled languages) and explicit campus memberships. Backfill
   existing clubs and memberships to the first campus before making their scope
   required. A campus slug in a URL selects a context; it is not proof of access.
2. Enforce campus scope server-side before reading or writing clubs, events, or
   associated records. Include campus in repository predicates, uniqueness rules,
   cache keys, jobs and upload authorization. Test cross-campus denial for lists,
   counts, direct IDs, and organizer permissions with two campuses.
3. Publish deliberately public event cards with a separate response without the
   attendee roster or contact details. Keep campus membership and role decisions
   separate from whether someone can see or RSVP for a public event.
4. Measure catalog query plans with realistic data. Use scoped indexes that
   match selected sort orders only after measuring. Move from offset pagination
   to a cursor over the sort key and club ID if deep pages become costly.

API: `GET /api/clubs` accepts optional `sort` (`members_desc` by default,
`members_asc`, `name_asc`, `name_desc`); page is zero-based, size defaults to
20 and is capped at 100. Club ID breaks sort ties.
