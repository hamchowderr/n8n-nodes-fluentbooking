<div align="center">

# 📅 n8n-nodes-fluentbooking

### Run your WordPress booking calendar from n8n workflows.

**An n8n community node for [FluentBooking](https://fluentbooking.com/), the self-hosted appointment scheduling plugin for WordPress.** Find open times, book and reschedule meetings, cancel or complete bookings, and manage calendars, event types and weekly hours. Start workflows when someone books or cancels. Everything runs against the FluentBooking REST API on your own site, with your own WordPress login.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](#-license)
[![Status: pre-release](https://img.shields.io/badge/status-pre--release-orange)](#-roadmap)
[![n8n community node](https://img.shields.io/badge/n8n-community%20node-EA4B71?logo=n8n&logoColor=white)](https://docs.n8n.io/integrations/community-nodes/)
[![FluentBooking 2.6](https://img.shields.io/badge/FluentBooking-2.6-2653C7)](https://fluentbooking.com/)
[![n8n 2.46.1+](https://img.shields.io/badge/n8n-2.46.1%2B-EA4B71)](#-compatibility)
[![Works as an AI agent tool](https://img.shields.io/badge/AI%20agent-tool%20ready-111)](#-operations)

</div>

---

[Installation](#-installation) ·
[Operations](#-operations) ·
[Credentials](#-credentials) ·
[Compatibility](#-compatibility) ·
[Usage](#-usage) ·
[Resources](#-resources) ·
[Version history](#-version-history)

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

---

## ⚡ What it does

Two nodes and one credential:

- **FluentBooking** works with calendars, event types and their integrations, bookings, availability schedules, hosts, reports and settings: every route of FluentBooking's free REST API. It does what the WordPress user behind the credential can do in FluentBooking.
- **FluentBooking Trigger** watches for new and cancelled bookings, and starts your workflow once for each one.

Typical workflows:

> _"When someone books a call, add them to the CRM and post the meeting in Slack."_ · _"When a booking is cancelled, email the guest a link to pick a new time."_ · _"Mark yesterday's meetings as completed."_ · _"Give an AI agent the tools to find a free slot and book it."_

The FluentBooking node can also be used as a tool by n8n AI agents.

---

## 💬 What a workflow looks like

A visitor books a meeting, and the workflow tells the team.

<details>
<summary><b>"Post every new booking in Slack"</b>, click to expand</summary>

```
┌───────────────────────────┐    ┌───────────────────────────┐
│ FluentBooking Trigger     │    │ Slack                     │
│ Trigger On: New Booking   │───▶│ Send Message              │
│ Poll every 5 minutes      │    │ #sales                    │
└───────────────────────────┘    └───────────────────────────┘
```

**Trigger output** (one item per new booking, trimmed):

```json
{
  "id": 6,
  "first_name": "Ada",
  "last_name": "Lovelace",
  "email": "ada@example.com",
  "status": "scheduled",
  "start_time": "2026-12-07 15:00:00",
  "end_time": "2026-12-07 15:30:00",
  "person_time_zone": "America/New_York",
  "event_id": 1,
  "created_at": "2026-12-05 20:14:09"
}
```

Booking times are stored in UTC, as FluentBooking stores them.

</details>

> Illustrative. The IDs and fields depend on your site. Set **Output** to **Raw** to get the full FluentBooking record.

---

## 🎯 Why this node?

- **🧩 Built for the free plugin.** Every operation works on free FluentBooking. Group and round-robin event types and outgoing webhooks are Pro features.
- **🕒 Time zones handled.** Give a start time with an offset (`2026-12-07T15:00:00Z`) or as wall-clock time plus a time zone, and FluentBooking gets the right moment.
- **🔎 Pick, don't paste IDs.** Calendars, event types, bookings and availability schedules come from searchable lists.
- **📐 Follows the API as documented.** Each operation sends what FluentBooking's REST API takes. There are no hidden extra requests, and nothing is worked around.
- **⏱️ A trigger that doesn't replay history.** The first check after you activate a workflow only records where to start, so existing bookings never fire it.
- **🔐 Your WordPress login, nothing else.** It uses a WordPress application password. No plugin to install and no third-party service in between.
- **🛡️ Works on awkward hosts.** Plain-permalink sites and hosts that block PUT or DELETE are both handled by credential settings.
- **🤖 Agent ready.** The action node can be handed to an n8n AI agent as a tool, with an **Output** option that keeps its context small.

---

## 🧠 How it works

```
          n8n workflow
               │
   ┌───────────┴────────────┐
   ▼                        ▼
┌──────────────────┐   ┌──────────────────────────┐
│ FluentBooking    │   │ FluentBooking Trigger    │  polls on your schedule,
│ (action node)    │   │ (polling)                │  remembers the newest booking
└────────┬─────────┘   └────────────┬─────────────┘
         │  Basic auth: WordPress username + application password
         ▼                          ▼
┌───────────────────────────────────────────────────┐
│ https://your-site/wp-json/fluent-booking/v2/...   │  or /?rest_route=... on
│ FluentBooking REST API on your WordPress site     │  plain-permalink sites
└───────────────────────────────────────────────────┘
```

The action node is declarative: each operation maps to one FluentBooking route, with small hooks where the API needs help. Those hooks build the weekly hours and location objects, turn your start time into the time FluentBooking reads, unwrap list responses and trim the output. The trigger asks for the newest bookings on each poll and keeps a cursor of the last time and IDs it saw, so it emits each booking once.

---

## 📦 Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. The package name is `n8n-nodes-fluentbooking`.

---

## 🧰 Operations

### FluentBooking node

| Resource | Operations |
|---|---|
| Availability Schedule | Clone, Create, Delete, Get, Get Many, Get Usages (event types using it), Rename, Set as Default, Update (time zone and weekly hours) |
| Booking | Change Status (confirm, cancel, complete, no-show, reject), Create, Delete, Export, Get, Get Activities, Get Attendee From CRM Contact, Get CRM Contact, Get CRM Tags or Lists, Get Details, Get Group Attendees, Get Many, Get My Bookings, Get Reschedule Times, Reschedule, Search CRM Contacts, Send Confirmation Email, Update (one field: name, email, phone, note or payment status), Update CRM Lists, Update CRM Tags |
| Calendar | Check Slug, Create (with its first event type), Delete, Get, Get Event Type Template, Get Location Fields, Get Many, Get Sharing Settings, Reorder Event Types, Update (description), Update Sharing Settings (landing page) |
| Event Type | Change Status, Clone, Copy Email Notifications, Create, Delete, Get, Get Availability Options, Get Available Times, Get Booking Fields, Get Booking Page, Get by ID, Get Email Notifications, Get Many, Get Payment Settings, Set Availability, Set Limits (notice, buffers, interval, booking limits, locked time zone), Update, Update Booking Fields, Update Email Notifications |
| Event Type Integration | Change Status, Copy, Create, Create CRM Tag or List, Delete, Get, Get Config Field Options, Get Many, Get Merge Fields, Get Template, Update (feeds into FluentCRM, FluentBoards and others) |
| Host | Get Many, Get Others, Search Users |
| Report | Get Activities, Get Graph (bookings per day), Get Overview (booking totals for a period) |
| Setting | Get General, Get Integration Settings, Get MCP Settings, Get Menu, Get Modules, Get Pages, Install MCP Adapter, Install Plugin, Update Add-on Settings (Pro), Update General, Update Integration Settings, Update MCP Settings, Update Modules, Update Payment Settings, Update Theme, Update Usage Sharing |

The node covers every REST route of the free plugin (87 routes in FluentBooking 2.6.0).

Get, Get Many and Create return a simplified record (10 or fewer fields) by default. Set **Output** to **Raw** for the full record, or to **Selected Fields** to choose exactly which fields come back. The ID is always included.

The node can be used as a tool by n8n AI agents. Every field has a description the agent can read: an agent can list event types, call **Get Available Times** and then **Create** a booking.

### FluentBooking Trigger (polling)

- New Booking
- Booking Cancelled (cancelled or rejected)

Both can watch one calendar or all of them. The trigger checks FluentBooking on the schedule you set and starts the workflow once for each booking.

---

## 🔐 Credentials

You need a WordPress user and an application password for that user. The node can do what that user can do in FluentBooking: use a WordPress administrator, or a FluentBooking team member with access to all calendars, to reach every calendar and booking.

1. In WordPress, go to **Users > Profile > Application Passwords**, enter a name such as `n8n` and click **Add New Application Password**. Copy the password. WordPress offers application passwords only on sites served over HTTPS.
2. In n8n, create a **FluentBooking API** credential:
   - **WordPress URL**: your site address, such as `https://example.com`. A pasted `/wp-json/...` or `/wp-admin/...` address is fine; it's trimmed.
   - **Username**: the WordPress login name (not the email).
   - **Application Password**: the password from step 1.
3. Click **Test**. n8n lists one calendar, so a test that passes means the login reached FluentBooking.

Advanced settings, for sites that need them:

- **URL Style**: choose **Plain Permalinks** if the site uses plain permalinks (`?p=123`). Requests then go to `/?rest_route=/fluent-booking/v2/...`.
- **Send PUT, PATCH and DELETE as POST**: turn on if the host or a firewall blocks those methods. Requests are sent as POST with an `X-HTTP-Method-Override` header.

If the test fails with a 401 on Apache, the server may be dropping the `Authorization` header. Add this to `.htaccess`:

```
SetEnvIf Authorization "(.*)" HTTP_AUTHORIZATION=$1
```

---

## ✅ Compatibility

- n8n 2.46.1 or later.
- Built against the FluentBooking 2.6 REST API (`fluent-booking/v2`), free plugin.
- Tested with n8n-workflow 3.4.1.

---

## 📖 Usage

- **Times.** FluentBooking stores booking times in UTC. **Create** and **Reschedule** take a start time and a time zone: a time with an offset or `Z` is converted into that time zone, and a time without one is read as already in it.
- **Finding a free time.** **Event Type › Get Available Times** returns one item per bookable start time in the time zone you choose. Feed one into **Booking › Create**.
- **Calendars.** Each WordPress user has one calendar, which holds their event types. **Calendar › Create** makes the calendar together with its first event type. **Calendar › Update** changes the description only, because that is all the API changes.
- **Weekly hours.** Pick the days and one start and end time. **Availability Schedule › Update** replaces the schedule's weekly hours and removes its date overrides, as the API does.
- **Booking › Update** changes one field per run, as the API does. Use **Change Status** to cancel, complete or reject a booking; a reason is optional.
- **Free and Pro.** Free FluentBooking books one-to-one event types. Booking a group event type on a free site fails with FluentBooking's message.

---

## ❓ FAQ

- **Do I need FluentBooking Pro?** No. Everything works on the free plugin.
- **Do I need to install anything on WordPress?** No. The node uses the REST API that FluentBooking ships and a standard WordPress application password.
- **Why does the trigger do nothing on its first run?** On purpose. The first poll after activation records where to start, so it doesn't fire for every booking you already have. Use **Fetch Test Event** in the editor to get a sample booking.
- **Can it start a workflow the moment someone books?** Not yet. FluentBooking's outgoing webhooks are a Pro feature, so the trigger polls. Choose the poll interval in the trigger.
- **Why can't I see some bookings?** The node sees what the credential's user sees. Use a WordPress administrator to see every calendar.

---

## 🧭 Roadmap

- A webhook trigger for FluentBooking Pro, once it can be tested against a Pro site.

---

## 🤝 Contributing

Development docs live in [`CLAUDE.md`](CLAUDE.md), [`AGENTS.md`](AGENTS.md) and `.claude/rules/`. The API contract is [`docs/research/fluentbooking-api.md`](docs/research/fluentbooking-api.md), and [`docs/n8n-node-checklist.md`](docs/n8n-node-checklist.md) tracks every n8n requirement.

```bash
npm install
npm run dev     # n8n with this node loaded, at http://localhost:5678
npm run lint
npm run build
npm test
```

Work is tracked with **bd (beads)**: `bd ready` to find work. One branch and one pull request per issue.

This package shares its credential, request layer and trigger poller with [`n8n-nodes-fluentcrm`](https://github.com/hamchowderr/n8n-nodes-fluentcrm). The code is copied rather than imported, because verified community nodes can't have runtime dependencies. A fix in one goes to the other.

---

## 📚 Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [FluentBooking REST API](https://github.com/WPManageNinja/fluent-booking-developer-docs/tree/main/docs/restapi)
- [WordPress application passwords](https://make.wordpress.org/core/2020/11/05/application-passwords-integration-guide/)

---

## 🕓 Version history

See [CHANGELOG.md](CHANGELOG.md).

---

## 🙏 Acknowledgments

- **[FluentBooking](https://fluentbooking.com/)** by [WPManageNinja](https://wpmanageninja.com/), for the plugin and its open REST API docs.
- **[n8n](https://n8n.io/)**, for the workflow platform and the `@n8n/node-cli` toolchain.
- **[WordPress](https://wordpress.org/)**, for application passwords.

---

## 📜 License

**MIT.** Copyright © 2026 Otaku Solutions.
