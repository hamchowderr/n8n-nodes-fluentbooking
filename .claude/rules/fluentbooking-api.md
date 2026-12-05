# FluentBooking API facts

Verified on FluentBooking free 2.6.0 (nodes-lab.anypress.site and the plugin source), 2026-12-05. Details and evidence are in `docs/research/fluentbooking-api.md`.

- Base: `{site}/wp-json/fluent-booking/v2` (or `?rest_route=/fluent-booking/v2/...` on plain permalinks). WordPress application password over Basic auth. The credential builds the URL; node code passes relative paths.
- API terms differ from UI terms. Use the UI term in parameter names and copy: "Event Type" (API: event, slot, `calendar_event`), "Booking" (API: schedule, meeting), "Availability Schedule" (API: availability). A "calendar" is a host's booking page; each WordPress user has at most one `simple` calendar.
- Stored times are UTC `Y-m-d H:i:s`. Booking create and reschedule take `event_time` as wall-clock time plus `timezone`; `wallClockTime()` converts.
- Free FluentBooking books only `single` event types. A `group` event type answers HTTP 200 with only a `message`; `checkResponse` turns that into an error.
- `PUT /schedules/{id}` takes `{column, value}` (one column per request: status, email, first_name, last_name, phone, internal_note, payment_status), not the model fields the docs show.
- Response roots: `calendars` (paginator), `calendar`, `slot`, `calendar_event`, `event`, `schedules` (paginator), `schedule`, `booking`, `availabilities` (paginator), `hosts`, `overview`.
- Bookings list: `filters[period]` (upcoming default, latest_bookings sorts by created_at desc, cancelled by updated_at desc and includes rejected), `filters[author]` is a calendar ID, `filters[event]` only applies with `filters[author]`.
- Updating an availability schedule replaces its weekly hours and removes its date overrides.
- Outgoing webhooks are Pro: the polling trigger stands in on free sites.
