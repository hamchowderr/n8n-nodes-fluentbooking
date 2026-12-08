# FluentBooking REST API: build contract

Sources, in order of trust: the plugin source (free 2.6.0, `app/Http/Routes/api.php` and the controllers), live calls against the test site nodes-lab.anypress.site, then the vendor docs (https://github.com/WPManageNinja/fluent-booking-developer-docs, `docs/restapi/`). Where they disagree, the source and the live site win and the difference is listed in §5. Checked 2026-12-05.

## 1. Connection

- Base URL `{site}/wp-json/fluent-booking/v2`; on plain permalinks `{site}/?rest_route=/fluent-booking/v2/...`. The credential handles both.
- Auth: WordPress application password, HTTP Basic. Unauthenticated calls get 401.
- Permissions come from policies per route group (CalendarPolicy, CalendarEventPolicy, MeetingPolicy, AvailabilityPolicy, UserPolicy). An administrator sees everything; a team member sees their own calendar and bookings. A route for an event type that isn't on the given calendar answers 403; an unknown booking answers 404.
- Credential test: `GET /calendars?per_page=1`.

## 2. Response shapes

| Route | Root | Notes |
|---|---|---|
| `GET /calendars` | `calendars` | Laravel paginator (`data`, `total`, `per_page`, `last_page`); each calendar carries its event types in `slots`. Search is `query[search]` |
| `GET /calendars/{id}` | `calendar` | with `slots` |
| `POST /calendars/check-slug` | `status`, `message` | `slug`; a taken slug answers 422 with a message |
| `GET /calendars/location-fields` | `location_fields` | group → `{label, options: {type: {title, disabled, location_type}}}`; query `event_type`, `user_id`, `team_members[]` |
| `GET /calendars/{id}/event-schema` | `slot` | the defaults a new event type starts with |
| `GET /calendars/{id}/sharing-settings` | `settings`, `share_url`, `public_url` | `settings` = `{enabled: yes/no, show_type: all/selected_only, enabled_slots: [id]}`; query `event_id` |
| `POST /calendars/{id}/sharing-settings` | `message`, `public_url` | body `landing_page_settings` (as above), optional `calendar_data` |
| `POST /calendars/{id}/event-order` | `calendar` | body `event_order: [id]`, stored in `calendar.event_order` |
| `POST /calendars` | `calendar`, `slot`, `redirect_url` | creates the calendar and its first event type |
| `GET /calendars/{id}/events/{event_id}` | `calendar_event` | |
| `POST /calendars/{id}/events` | `slot` | |
| `POST /calendars/{id}/events/{event_id}/details` | `event` | |
| `PUT /calendars/{id}/events/{event_id}` | `message` | only `status` (active, draft) |
| `GET /events/{event_id}` | `calendar_event` | no calendar ID needed; adds `author_profile` and `calendar` |
| `GET /calendars/{id}/events/{event_id}/availability` | `schedule_options`, `available_schedules` | |
| `POST /calendars/{id}/events/{event_id}/limits` | `event` | `settings.{schedule_conditions {value, unit: minutes/hours/days}, buffer_time_before, buffer_time_after, slot_interval, booking_frequency {enabled, limits [{unit: per_day/per_week/per_month, value}]}, booking_duration (same), lock_timezone {enabled, timezone}}`; all seven are replaced on every call |
| `GET/POST /calendars/{id}/events/{event_id}/email-notifications` | `notifications` / `message` | map key → `{enabled, title, email: {subject, body, …}, is_host}`; a key left out of a save goes back to the default. `with[]=smart_codes` adds `smart_codes` |
| `POST …/email-notifications/clone` | `notifications` | `from_event_id` |
| `GET/POST /calendars/{id}/events/{event_id}/booking-fields` | `fields` / `message` | save body `booking_fields` (the whole list); `with[]=smart_codes` |
| `GET …/events/{event_id}/integrations` | `feeds`, `available_integrations`, `smart_codes` | feed = `{id, name, enabled, provider: '<name>_feeds', feed}` |
| `GET …/integrations/{integration_id}` | `settings`, `settings_fields`, `merge_fields` | query `integration_name`; ID 0 returns a new feed's defaults |
| `POST …/integrations/{integration_id}` | `message`, `integration_id`, `integration_name`, `created` | ID 0 creates. Body `integration_name`, `integration` (settings). An enabled feed needs `name`, `email` and `event_trigger` (after_booking_scheduled, booking_schedule_completed, booking_schedule_cancelled, after_booking_rescheduled, booking_schedule_rejected, booking_schedule_no_show), which the defaults leave out. Without `integration`, `status` turns the feed on or off |
| `DELETE …/integrations/{integration_id}` | `message` | |
| `POST …/integrations/clone` | `message` | `from_event_id`; adds copies, 422 when the source has none |
| `GET …/{integration_id}/merge-fields`, `…/config-field-options` | `merge_fields`, `field_options` | filters for Pro integrations; FluentCRM and FluentBoards answer empty |
| `POST …/{integration_id}/crm-taxonomy` | `item`, `message` | `type` tags/lists, `title`; needs FluentCRM |
| `GET /calendars/{id}/events/{event_id}/payment-settings` | `settings`, `config` | free route only when Pro is absent |
| `POST /calendars/{id}/clone-event/{event_id}` | `slot` | `new_calendar_id` copies to another calendar |
| `GET /bookings/slots/{event_id}` | `available_slots`, `timezone` | `available_slots` is date → list of `{start, end, remaining}` |
| `POST /bookings/create/{event_id}` | `booking` | `event_time` (`Y-m-d H:i:s` in `timezone`), `timezone`, `name`, `email`, optional `guests[]`, `message`, `phone_number`, `location_type`, `location_description`, `ignore_availability`, `source_url` |
| `POST /bookings/reschedule/{event_id}/{id}` | `booking` | same time pair, plus `reason`, `ignore_availability` |
| `GET /schedules` | `schedules` | paginator plus `pending_count`, `no_show_count`, `cancelled_count` on page 1 |
| `GET /schedules/{id}` | `schedule` | |
| `PUT /schedules/{id}` | message | `{column, value}`; for status also `cancel_reason` / `reject_reason` |
| `GET /schedules/{id}/activities` | `activities` | |
| `GET /schedules/export` | `bookings`, `limited`, `total` | export rows, at most 2,000; same filters as `GET /schedules` |
| `GET /schedules/{id}/meta-info` | `activities`, `sidebar_contents`, `payment_order`, `main_body_contents` | |
| `GET /bookings` | `bookings`, `total` | the credential user's own bookings as an attendee: `person_user_id` AND `email` must both match. `per_page`, `period`, `calendar_ids[]` (send `all`: an empty list matches nothing) |
| `GET /bookings/reschedule/{event_id}/{id}/slots` | `calendar_event`, `available_slots` | like `/bookings/slots`, but no `timezone` key |
| `GET /bookings/event/{event_id}` | `calendar_event`, `available_slots` | the public booking page data; 422 for an inactive event type |
| `GET /schedules/group-bookings/{group_id}/attendees` | `attendees` (paginator) | only for group event types (Pro to book); otherwise HTTP 200 with only a message |
| `GET /schedules/{id}/crm-contact` | `exists`, `tag_ids`, `list_ids`, `selected_tags`, `selected_lists` | needs FluentCRM |
| `GET /schedules/{id}/crm-options` | `options` | `type` tags/lists, `search` |
| `POST /schedules/{id}/crm-contact/tags`, `…/lists` | `message`, `tag_ids`, `list_ids` | `tag_ids` / `list_ids` is the full set: IDs left out are removed |
| `GET /schedules/crm-contact-search` | `contacts` | `search` |
| `GET /schedules/crm-contact-prefill` | `prefill` | `contact_id` → `{name, email, phone, timezone, address}` |
| `GET /availability` | `availabilities` | paginator; `filters[author]` = host user ID |
| `GET/POST /availability/{id}` | `schedule` | POST body `{schedule: {settings: {timezone, weekly_schedules, date_overrides}}}` |
| `POST /availability/{id}/update-title` | `title`, message | |
| `POST /availability/{id}/update-status` | message | makes it the host's default |
| `GET /admin/all-hosts` | `hosts` | `{id, name, label, avatar, calendar_id, deleted_user}` |
| `GET /admin/other-hosts` | `hosts` | `{id, label}`: calendar owners other than the caller |
| `GET /admin/remaining-hosts` | `hosts` | `{id, label, avatar, disabled}`: WordPress users other than subscribers, at most 50; `search` |
| `GET /availability/{id}/usages` | `usages` (paginator) | event types using the schedule |
| `GET /reports/graph-reports` | `booked_stats`, `completed_stats`, `cancelled_stats` | date → count of bookings created then; `date_range[]` = [from, to] (default last 6 days to tomorrow); weekly over 62 days, monthly over 92 |
| `GET /reports/activities` | `activities` | latest 100, notes excluded |
| `GET /settings/general` | `payments`, `emailing`, `administration`, `time_format`, `theme`, `share_stats` + form lists (`emailingFields`, `all_countries`, `all_currencies`, dropped by the node) | |
| `POST /settings/general` | `settings` | `emailing` and `administration` are replaced whole (a missing `email_footer` is a PHP error), plus `timeFormat` |
| `POST /settings/payment` | `message` | `payments.{currency, is_active yes/no, number_format comma_separated/dot_separated, currency_position left/left_space/right/right_space}`, all replaced |
| `POST /settings/theme` | `message` | `theme` system-default/light/dark |
| `GET /settings/menu` | `menu_items` | |
| `GET/POST /settings/global-modules` | `settings`, `modules`, `featureModules` / `message` | POST `settings: {module: yes/no}` replaces the stored map (fluent-cart, fluentcrm, fluentform, fluentsmtp, fluentboards, woo) |
| `GET /settings/pages` | `pages` | published pages |
| `POST /settings/addons-settings` | | Pro only: free answers 200 with only a message |
| `POST /settings/install-plugin` | `message` | `plugin_id`: fluent-smtp, fluent-booking, fluentform, fluent-crm, fluent-boards, fluent-cart |
| `POST /settings/optin` | `message`, `share_stats`, `optin_status` | `share_stats` yes/no, `optin_email` (sent on to WPManageNinja's newsletter), `optin_name`, `dismiss` |
| `GET/POST /settings/mcp` | `settings {enabled, toolsets}` + status | toolsets core (locked), scheduling, payments |
| `POST /settings/mcp/install-adapter` | `message` | 422 with `toolkit_download_url` when the site can't auto-install FluentHub |
| `GET/POST /integrations` | `status`, `settings`, `field_settings` / `message` | `settings_key`; only Pro calendar/video integrations register keys, so free answers `status: false` |
| `GET /reports` | `overview` | one widget per figure; each has an inline SVG `icon` the node drops. `startTime`/`endTime` in site time, both or neither |

Times: `start_time` and `end_time` are UTC `Y-m-d H:i:s`; `created_at` and `updated_at` come back as ISO 8601 with `+00:00` (seen live 2026-12-05). The trigger compares the latter as strings.

Weekly hours everywhere: `{sun..sat: {enabled, slots: [{start: 'HH:MM', end: 'HH:MM'}]}}` in the schedule's or calendar's time zone; the plugin stores them in UTC.

## 3. Resource → operation map (0.2.0: every free route)

| Resource | Operations |
|---|---|
| Calendar | Check Slug, Create (with first event type), Delete, Get, Get Event Type Template, Get Location Fields, Get Many, Get Sharing Settings, Reorder Event Types, Update (description only: the route changes nothing else), Update Sharing Settings |
| Event Type | Change Status, Clone, Copy Email Notifications, Create, Delete, Get, Get Availability Options, Get Available Times, Get Booking Fields, Get Booking Page, Get Email Notifications, Get Many, Get Payment Settings, Get by ID, Set Availability, Set Limits, Update, Update Booking Fields, Update Email Notifications |
| Event Type Integration | Change Status, Copy, Create, Create CRM Tag or List, Delete, Get, Get Config Field Options, Get Many, Get Merge Fields, Get Template, Update |
| Booking | Change Status, Create, Delete, Export, Get, Get Activities, Get Attendee From CRM Contact, Get CRM Contact, Get CRM Tags or Lists, Get Details, Get Group Attendees, Get Many, Get My Bookings, Get Reschedule Times, Reschedule, Search CRM Contacts, Send Confirmation Email, Update, Update CRM Lists, Update CRM Tags |
| Availability Schedule | Clone, Create, Delete, Get, Get Many, Get Usages, Rename, Set as Default, Update |
| Host | Get Many, Get Others, Search Users |
| Report | Get Activities, Get Graph, Get Overview |
| Setting | Get General, Get Integration Settings, Get MCP Settings, Get Menu, Get Modules, Get Pages, Install MCP Adapter, Install Plugin, Update Add-on Settings, Update General, Update Integration Settings, Update MCP Settings, Update Modules, Update Payment Settings, Update Theme, Update Usage Sharing |
| Trigger (polling) | New Booking (`latest_bookings`, `created_at`), Booking Cancelled (`cancelled`, `updated_at`); optional calendar |

0.2.0 covers every free route in `fluentbooking-routes.json` (Chowderr, 2026-12-06: a node covers essentially all free endpoints).

## 4. Pro

Outgoing webhooks, group and round-robin event types, payments and paid integrations need Pro. No Pro licence exists yet: a webhook trigger (beads `fluentbooking-9cy`) waits.

## 5. Verified quirks (docs vs. reality)

1. `PUT /schedules/{id}` body is `{column, value}` (plus `cancel_reason`, `reject_reason`), one column per call. The docs show the booking's model fields.
2. `GET /schedules` returns `schedules` (paginator) plus counts, not `bookings`.
3. `GET /availability` returns `availabilities: {data, total, per_page, ...}`; `GET /availability/{id}` returns `schedule`.
4. Calendar and event type response keys differ from the docs (`calendar.slots`, `calendar_event`, `slot`, `event`).
5. Free sites book only `single` event types. Booking a `group` event type answers HTTP 200 with only a `message` (no `booking`).
6. `filters[event]` on the bookings list is ignored unless `filters[author]` (a calendar ID) is also set.
7. `POST /availability/{id}` rewrites `date_overrides` from the body: leaving them out removes them.
8. The `cancelled` period lists rejected bookings too.

Items 1–4 are documentation mismatches to report on the wordpress.org FluentBooking forum in one batch, once the node ships.

## 6. Open items

- Pro webhook trigger, after a Pro site exists.
- Recheck §5 on the next FluentBooking release.

## 10. Pro routes (FluentBooking Pro 2.6.0)

Source: `fluent-booking-pro` 2.6.0 (Chowderr's licence, 2026-12-08): `app/Http/Routes/api.php` (51 routes), `app/Modules/Coupon/Http/coupon_api.php` (6, registered only while the coupon module is on) and `app/Modules/SingleEvent/Http/single_event_api.php` (2). 59 routes; `GET .../payment-settings` is also in the free list, so 58 are added to `fluentbooking-routes.json` with `"pro": true`. The vendor docs list 51 and miss the coupon and single-event routes. Pro operations start their description with "Requires FluentBooking Pro.".

### Booking notes and transactions

| Operation | Route | Notes |
|---|---|---|
| Booking Note: Get Many | `GET /schedules/{id}/notes` | Root `notes`; also returns `crm` (the FluentCRM contact a note can be copied to, or null for group bookings). |
| Booking Note: Create | `POST /schedules/{id}/notes` | `note` (required, plain text, ≤ 20,000 chars), `title` (≤ 192; empty becomes "Note added by {author}"), `add_to_crm` `yes`/`no`. A failed CRM copy is reported in `crm_warning`; the note is still saved. |
| Booking Note: Update | `PUT /schedules/{id}/notes/{note_id}` | `note` (required), `title`. A copy on a FluentCRM profile doesn't change. |
| Booking Note: Delete | `DELETE /schedules/{id}/notes/{note_id}` | |
| Booking: Update Transaction | `PUT /schedules/{id}/transactions/{transaction_id}` | Writes `status`, `vendor_charge_id` and `meta` every time (missing values are stored empty). Admin UI statuses: paid, pending, failed, refunded; meta keys `billing_address`, `shipping_address`, `payment_note`. Root `transaction`. |

### Event type settings, one-off times, payment and SMS

| Operation | Route | Notes |
|---|---|---|
| Set Hosts | `POST /calendars/{id}/events/{event_id}/assignments` | `team_members` (user IDs; each must own a non-team calendar or have `_access_permissions`), optional `organizer_id` (one of them). Replaces `settings.team_members`. Root `event`. |
| Set Advanced Settings | `POST .../advanced-settings` | Top-level `slug` (required, must be free) plus `booking_title`, `submit_button_text`, `custom_redirect`, `requires_confirmation`, `multiple_booking`, `can_not_cancel`, `can_not_reschedule`. Every group is rebuilt from the request, so missing ones reset. Node sends the JSON as the body root. |
| Set Recurrence | `POST .../recurring-settings` | `recurring_config.{enabled, is_count_fixed, max_count (0–24), interval (1–12), frequency (daily/weekly/monthly/yearly)}`. Turning it on turns off `multiple_booking`. `enabled` and `is_count_fixed` are validated `in:true,false`: JSON booleans fail ("The selected recurring_config.enabled is invalid"), the strings `"true"`/`"false"` pass (live, 2026-12-08). |
| Get One-Off Times | `GET .../event-available-slots` | `start_date`; every time the host is free that day onward (the picker's choices), not the saved `available_times`. Slots are in the host's time zone (`author_timezone`), not echoed. |
| Set One-Off Times | `POST .../event-availability` | `available_times` {date: [HH:MM]}, `reserve_time`. 422 once the event has pending/scheduled/completed bookings; group events take one time. `reserve_time` creates `reserved` bookings. |
| Update Payment Settings | `POST .../payment-settings` | `settings` object as Get returns it; `enabled` yes/no, `driver` native/woo; native needs an enabled method and valid amounts. Gateways not configured are switched off. |
| Get / Update / Copy SMS Notifications | `GET/POST .../sms-notifications`, `POST .../sms-notifications/clone` | Twilio texts keyed by name: `title`, `enabled`, `is_host`, `sms` {value, unit, body, number, reciever, send_to}. `with[]=smart_codes` on Get. Copy takes `from_event_id`. With none saved, Get and Copy answer `notifications: ""` (empty string); the node outputs `{}`. |

### Pro event type kinds (verified live on the Pro lab, 2026-12-08)

Create Event Type takes `event_type` from `CalendarSlot::getEventTypes()`: `single` (free), `group`, `round_robin`, `collective`, `single_event` (one-off), `group_event` (group one-off). Round robin and collective take `settings.team_members`; group kinds take `max_book_per_slot` and `is_display_spots`. Pro's `create_calendar_event_data` filter turns one-off kinds into `schedule_type: available_times` with no availability schedule. Lab fixtures: event types 3 "Pro Lab One-Off" (times 2026-12-21 10:00/14:00, 2026-12-22 09:30), 4 "Pro Lab Workshop" (group, 6 seats), 5 "Pro Lab Team Call" (round robin, host 1).

### Event type webhooks (verified live on dev.otakusolutions.io, Pro 2.6.0, 2026-12-08)

| Operation | Route | Notes |
|---|---|---|
| Get Many | `GET /calendars/{id}/events/{event_id}/webhooks` | Root `feeds`: `[{id, settings}]`. Also returns `event_triggers` and `smart_codes`. |
| Create / Update | `POST .../webhooks` | Body `{webhook: {id, settings}}`; `id` 0 creates. Answers `{message, id}`. `settings`: `name`, `request_url`, `event_triggers[]`, `enabled`, `request_method` (GET/POST/PUT/PATCH/DELETE), `request_format` (JSON/FORM), `request_body` (all_data/selected_fields), `fields[{key,value}]`, `with_header` (yup/nop), `request_headers[{key,value}]`. Stored as sent, so every key is sent. |
| Copy | `POST .../webhooks/clone` | `from_event_id`. Answers only `message`. |
| Delete | `DELETE .../webhooks/{webhook_id}` | |

Triggers: `after_booking_scheduled` (Booking Confirmed), `booking_schedule_cancelled`, `booking_schedule_completed`, `after_booking_rescheduled`, `booking_schedule_rejected`. Delivery runs through Action Scheduler, so it arrives after the queue runs. Internal URLs are refused.

Pro lab fixtures (permanent): calendar 1 (prolab-admin) with event types 1 "Pro Lab Consult" (30 min) and 2 "Pro Lab Strategy Call" (60 min); webhook feed 2 on event 1 (disabled). Python's default user agent is blocked by Cloudflare on the lab: send a User-Agent.

### FluentBooking Trigger, webhook mode (verified 2026-12-08)

Until 0.3.0 this was a separate FluentBooking Pro Trigger node. n8n's Creator Portal review (2026-12-08) allows one trigger node per package, so from 0.4.0 it is the `webhook` mode of `fluentbookingTrigger` (`nodes/FluentbookingTrigger/webhook.ts`). The node keeps `polling: true` (n8n's activation reads `pollTimes` whenever a node has `poll()`, so 'Poll Times' shows in both modes) and declares one webhook whose `httpMethod` is `={{$parameter["mode"] === "webhook" ? "POST" : ""}}`: n8n skips a webhook with an empty method, so polling mode registers none, and `poll()` returns null in webhook mode. Checked on local n8n 2.50.6: polling mode activates without touching the feeds route and its Fetch Test Event returns a booking; webhook mode shows the Webhook URLs panel, and activation and Fetch Test Event call the feeds route (404 on a free site).


- One feed per chosen trigger on the chosen event type, `request_url` = n8n webhook URL + `?event=<trigger>` (the body doesn't name the trigger; for reschedules the stored booking status is still `scheduled`). Feeds send `X-N8n-Webhook-Secret`, checked with `timingSafeEqual`. Output `{event, booking, calendar_event}`; `booking` carries `custom_fields` and, when set, `reschedule_reason` / `cancellation_reason`.
- Save refuses URLs `wp_http_validate_url` rejects (unresolvable or private hosts): "Please provide a valid public http/https webhook URL." (422), shown as the activation error.
- Live check on the Pro lab with a local n8n (WEBHOOK_URL set to a public host): activation created feeds 6 and 7, a restart kept them (checkExists), a booking made FluentBooking call the Booking Confirmed feed's URL (booking activity "Failed to send webhook ... Not Found", since that host was not this n8n), a POST with the secret produced `{event, booking, calendar_event}` and a wrong secret got 401, deactivation removed both feeds. Delivery through a public n8n is still to be seen.

### Calendar connections (verified live on the Pro lab, 2026-12-08)

All under `/calendars/{id}/integrations/`. Connections belong to the calendar's host (`user_id`), not the calendar.

| Operation | Route | Notes |
|---|---|---|
| Get Remote Calendars | `GET remote-calendars` | `providers` (keyed by google, outlook, apple_calendar, next_cloud_calendar), `feeds` (connected accounts: `db_id`, `driver`, `identifier`, `remote_calendars[{id, title, can_write}]`, `conflict_check_ids`, `additional_settings`), `settings` (the booking calendar `{id, driver}` or `[]`). 403 for users who can't write the calendar. |
| Set Conflict Calendars | `POST remote-calendars/patch-conflicts` | `meta_id`, `conflict_check_ids` (remote calendar IDs). 404 "Integration not found for this calendar" for an unknown `meta_id`. |
| Update Connection Settings | `POST remote-calendars/patch-settings` | `meta_id`, `additional_settings` (replaced). |
| Set Booking Calendar | `POST remote-calendars/sync-settings` | `remote_calendar_config` `{id: "{db_id}__\|\|__{remote calendar id}", driver}`; stored as sent, no check. `''` clears it. |
| Disconnect Remote Calendar | `POST remote-calendars/disconnect-calendar` | `meta_id`. |
| Connect CalDAV Calendar | `POST remote-calendars/cal-dav-auth` | `driver_key` apple_calendar / next_cloud_calendar, `settings{username, password}`. Nextcloud needs the global base URL first. |
| Get Zoom Connection | `GET zoom-connection` | `connection` (null when none) and, when null, `form_fields`. |
| Connect Zoom | `POST zoom-connection/add` | `zoom_credentials{account_id, client_id, client_secret}`; validated against Zoom; one per user. |
| Disconnect Zoom | `POST zoom-connection/disconnect` | 422 "Zoom credentials not found" when none. |
| Get / Disconnect Integration Feed | `GET general_integration_feed?settings_key=`, `POST general_integration_feed/disconnect` | Filters per `settings_key`; Pro 2.6.0 registers none, so Get answers 422 "Driver missing!" and Disconnect always says it disconnected. |

### Payment methods, host integrations, Zoom users (verified live on the Pro lab, 2026-12-08)

| Operation | Route | Notes |
|---|---|---|
| Payment Method: Get Many | `GET /integrations/settings/payment-methods/all` | `gateways`; null while the Payments module is off. |
| Payment Method: Get | `GET /integrations/settings/payment-methods?method=` | stripe, paypal, offline. `fields` (screen definition) and `settings` (secrets redacted for non-admins). |
| Payment Method: Get Connect Info | `GET .../connect/info?method=` | Stripe: `{success, data.connect_config}` with test/live Connect links. |
| Payment Method: Get Currencies | `GET .../currencies` | `data[{label, value}]`. |
| Payment Method: Update | `POST /integrations/settings/payment-methods` | `method`, `settings` (merged into stored, unknown keys dropped). Answers `{success, data}` where **data is the settings before the change** (stale `getSettings()` after `update_option`): seen with offline, 2026-12-08. Vendor report candidate. Admin only. |
| Payment Method: Disconnect Account | `POST .../disconnect` | `method`, `mode` test/live; only Stripe acts ("Stripe mode is not active" 422 when not connected); PayPal echoes `{mode}`. Admin only. |
| Payment Method: Get WooCommerce Products | `GET /integrations/options/woo-products` | `search`, `include_id`; 422 "WooCommerce is not installed". |
| Host: Get / Update / Disconnect Integration | `GET/POST /integrations/{host_id}/settings`, `POST .../disconnect` | `settings_key` (menu key, google_calendar). No handler is registered in Pro 2.6.0 and the filters pass the host ID as the value, so Get answers `settings: "1"`, `field_settings: "1"` (the host ID). Vendor report candidate. |
| Host: Get Integrations Menu | `GET /integrations/menu` | `menu_items` keyed by integration. |
| Host: Get Zoom Users | `GET /integrations/zoom/connected-users` | `zoom_users[{id, owner, zoom_email, zoom_account_id}]`, `is_current_user_configured`, `form_fields`. |
| Host: Connect Zoom | `POST /integrations/zoom/save-user-account` | `user_id`, `zoom_credentials{account_id, client_id, client_secret}`; checked against Zoom. |
| Host: Disconnect Zoom | `POST /integrations/zoom/disconnect` | `connected_id`; 422 "Zoom credentials not found". |

### Team, spam protection, license (verified live on the Pro lab, 2026-12-08)

| Operation | Route | Notes |
|---|---|---|
| Get Team Members | `GET /settings/team` | `members[{id, name, email, avatar, is_admin, is_calendar_user, permissions}]` (no `permissions` for admins), `permission_sets` {key: label}. |
| Update Team Member | `POST /settings/team` | `user_id`, `permissions[]` (unknown keys dropped, `manage_own_calendar` always added). Admins: "This is an admin user. You can not change permissions". Not yet seen on a non-admin: the Pro lab has only its admin user. |
| Remove Team Member | `DELETE /settings/team/{id}` | Removes `_access_permissions`; 404 "Member not found"; admins refused. |
| Get / Update Spam Protection | `GET/POST /settings/spam-protection` | `settings{enabled, provider recaptcha/turnstile, skip_logged_in, providers{recaptcha{version, v3_site_key, v3_secret_key, v3_score_threshold, v2_site_key, v2_secret_key}, turnstile{site_key, secret_key}}}`; keys left out keep stored values; enabling needs the provider's keys (422). Update answers `{message, settings}`. |
| Verify Spam Protection Keys | `POST /settings/spam-protection/verify-keys` | `provider`, `settings` (keys), `token` (a widget response token). 422 with the provider's message. |
| Get / Activate / Deactivate License | `GET/POST/DELETE /settings/license` | `license_key` on POST. Status `unregistered` on the lab; a fake key answers "License not found"; Deactivate without a key answers "license_key, site_url and item_id is required". Activation uses a seat unless the host is a test domain. |

### Coupons (verified live on the Pro lab, 2026-12-08)

The routes exist only while the Coupon add-on is on: `POST /settings/addons-settings` with `settings.coupon.enabled = yes` (Setting: Update Add-on Settings); otherwise 404 `rest_no_route`. Turned on on the Pro lab 2026-12-08.

| Operation | Route | Notes |
|---|---|---|
| Get Many | `GET /coupons` | Paginated (`page`, `per_page`), newest first; root `coupons` (formatted: `id`, `coupon_code`, …), `total_coupons`. `with[]=event_lists` adds event options. |
| Get | `GET /coupons/{id}` | Root `coupon` (formatted). Unknown ID: "No query results for model". |
| Create | `POST /coupons` | Body `coupon{coupon_code (unique), title, discount ≥ 1, discount_type percentage/fixed, min_purchase_amount, max_discount_amount, total_limit, per_user_limit (ints), start_date, end_date ("YYYY-MM-DD HH:mm"), stackable yes/no, status active/inactive/scheduled/expired, internal_note, allowed_event_ids[], usage_count, failed_message{invalid, expired, stackable, min_purchase, limit_reached}}`. Answers the raw model (`key`, `value{…}`), not the formatted coupon. |
| Update | `PUT /coupons/{id}` | Same body; the whole `value` is rebuilt, so fields left out reset (usage_count to 0, failed_message to empty). Raw model. |
| Delete | `DELETE /coupons/{id}` | |
| Get Codes for Event Type | `GET /coupons/event/{event_id}` | `coupon_codes[]` that the event accepts (no `allowed_event_ids` or including it); `search` limits to 50. |

Fixture: coupon 9 `LAB10` (10%, event 1, ends 2027-12-31) is permanent.
