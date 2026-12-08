# Changelog

## 0.3.0 (2026-12-08)

- Every FluentBooking Pro 2.6.0 REST route is now covered (58 Pro routes, 145 in all). Pro operations say "Requires FluentBooking Pro." in their description.
- New FluentBooking Pro Trigger node: starts a workflow when a booking is confirmed, cancelled, rejected, rescheduled or completed. It creates and removes its own FluentBooking webhook feeds and checks a secret header on each delivery.
- New resources: Booking Note, Calendar Connection (CalDAV, Zoom, remote calendars, conflict checks), Coupon, Event Type Webhook, Payment Method.
- Event Type: Create can make group, round robin, collective, one-off and group one-off event types; new Set Hosts, Set Advanced Settings, Set Recurrence, Get and Set One-Off Times, Update Payment Settings, and Get, Update and Copy SMS Notifications.
- Booking: Update Transaction. Host: Zoom and per-host integration operations. Setting: license, spam protection and team member operations.

## 0.2.0 (2026-12-06)

- Every free FluentBooking REST route is now covered (87 of 87).
- Calendar: Check Slug, Get Event Type Template, Get Location Fields, Get and Update Sharing Settings, Reorder Event Types.
- Event Type: Change Status, Get by ID, Get Booking Page, Get Availability Options, Set Limits, Get, Update and Copy Email Notifications, Get and Update Booking Fields, Get Payment Settings.
- New Event Type Integration resource: the per-event feeds into FluentCRM, FluentBoards and other plugins.
- Booking: Export, Get Details, Get My Bookings, Get Reschedule Times, Get Group Attendees, and FluentCRM contact, tag and list operations.
- Host: Get Others, Search Users. Availability Schedule: Get Usages. Report: Get Graph, Get Activities.
- New Setting resource: general, payment, theme, modules, pages, MCP server, integration settings, plugin install and usage sharing.
- A rejected request (HTTP 422) now shows FluentBooking's own message.

## 0.1.1 (2026-12-05)

- Credential and node documentation links now open the README's Credentials section (the anchor is `#-credentials`).

## 0.1.0 (2026-12-05)

- FluentBooking node: Calendar, Event Type, Booking, Availability Schedule, Host and Report resources, AI agent ready with an `Output` option (Simplified, Raw, Selected Fields).
- FluentBooking Trigger: polling for new and cancelled bookings, on every calendar or one.
- FluentBooking API credential: application password, plain-permalink sites, method override.
