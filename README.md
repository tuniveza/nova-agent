<div align="center">

<img src="docs/media/banner.svg" alt="Nova Agent: the studio's one app, on Nova Desk and Nova Phone" width="900">

# Nova Agent

**The studio's one app: talk to Agent, write contracts and invoices, run the studio from Portal.**<br>
Nova Desk on a computer, Nova Phone on a phone, both served by Nova Agent on the studio's VPS for Novacane Studios.

[![Node 22](https://img.shields.io/badge/Node-22-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Playwright](https://img.shields.io/badge/Playwright-Chromium-2EAD33?logo=playwright&logoColor=white)](https://playwright.dev)
[![Claude](https://img.shields.io/badge/AI-Claude-D97757?logo=anthropic&logoColor=white)](https://www.anthropic.com/claude)
[![systemd](https://img.shields.io/badge/runs%20as-systemd%20user%20service-555)](deploy/agent-nova.service)
[![Nova Bot](https://img.shields.io/badge/back%20end-Nova%20Bot-B026FF)](https://github.com/tuniveza/nova-bot)

<br>

<img src="docs/media/desk-home.jpg" alt="Nova Desk: the NOVA AGENT top bar, Agent's suggestions, Today in music, the message box, and the dock with Contracts, Invoicer, Portal, Agent and Calendar" width="900">

</div>

---

Nova Agent is the studio's one app, in two forms:

- **Nova Desk** (<https://nova.novacane.co.uk/agent/>), on a computer: **Agent** in the middle and a
  dock along the bottom with **Contracts**, **Invoicer**, **Portal**, **Agent** and **Calendar**.
  Lossless audio and All links sit behind the gear.
- **Nova Phone** (<https://nova.novacane.co.uk/phone/>), on a phone: four tiles along the bottom
  (**Invoicer**, **Portal**, **Agent**, **Contract**), and **More** for every other place.

Nova's own workings (**Index**, **Manual**, **Computer**, **Console** and **Observatory**) are a
separate app, **Nova Fixer** (`web/nova-fixer/`), linked from More.

It runs on the studio's VPS (`nova-agent.service`, the same server as Nova Bot), day and night, with
every laptop off. Signed-in staff reach it through Nova Bot over a link Nova Agent opens
(`src/relay.ts`, a WebSocket with `AGENT_NOVA_KEY`).

All the pictures here come from a sample copy with made-up people, numbers and `example.com` addresses.

## At a glance

| | |
|---|---|
| **Agent** | Claude with tools: enquiries, clients, invoices, contracts, campaigns, social posts, Calendar, the studio's bookings, Google (read-only), the web and files |
| **Contracts** | Agent writes a contract as a draft; you check it in four stages, ask Agent to change it, then send it for signing |
| **Invoicer** | Invoices in stages (Create, Look, Send, Paid), payments, expenses and the tax year, with PDFs |
| **Portal** | The staff app: inbox, alerts, approvals, bookings, clients, money, outreach, the crew and Google |
| **Calendar** | Note cards and day cards with the studio's bookings, on Nova Desk |
| **Quests** | A planner behind Agent: goals become quests, fitted around your day, with reminders |
| **Index** | What Nova Agent remembers, read before each reply |
| **The look** | One theme across Nova Desk and Nova Phone; Cosmo Glass and icon sets on the phone |

## See it work

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/media/phone-contracts.gif" alt="Nova Phone: opening Contracts, picking a draft recording agreement, the Guide, then Words → Ask Agent: 'Change the payment terms to 60 days'; Agent answers and the contract on the page now says 60 days" width="340"></td>
    <td width="50%" align="center"><img src="docs/media/phone-themes.gif" alt="Nova Phone Settings → Look: switching from Novacane to Solar Flare, Pulsar, Aurora and Eclipse, then More and Money in the new theme" width="340"></td>
  </tr>
  <tr>
    <td><sub><b>Contracts</b>: open a draft, ask Agent for 60-day terms, see the change on the page.</sub></td>
    <td><sub><b>One theme</b> for everything: Novacane, Solar Flare, Pulsar, Aurora, Eclipse…</sub></td>
  </tr>
</table>

## Nova Desk

<p align="center">
  <img src="docs/media/desk-contracts.jpg" alt="Nova Desk Contracts: the list with drafts, signature due, sent and signed; contract NC-0007 at the Send stage with its two signers; the contract itself on the right" width="900"><br>
  <sub><b>Contracts</b>: the list, the stages and the contract as the signer will see it, on one screen.</sub>
</p>

<p align="center">
  <img src="docs/media/desk-invoicer.jpg" alt="Nova Desk Invoicer: the invoice list, invoice NS-0036 with its deposit stage and the real invoice page, and the invoice's look and email on the right" width="900"><br>
  <sub><b>Invoicer</b>: the stages, the real invoice page and the email that goes with it.</sub>
</p>

## Nova Phone

<p align="center">
  <img src="docs/media/phone-places.jpg" alt="Four Nova Phone screens: Portal's Today with bookings and the calendar, Money with invoices to approve, Contracts with their stages, and More in the Eclipse theme" width="900"><br>
  <sub>Portal's <b>Today</b>, <b>Money</b> (the Invoicer), <b>Contracts</b> and <b>More</b>.</sub>
</p>

## What it does

### Agent

Agent (`src/chat.ts`) is Claude with tools. Ask it what to do next ("What should I do now?"),
block out an evening ("I'm out tonight from 7 to 11"), or plan a big goal into quests. It also:

- **Enquiries:** reads the studio's enquiries and drafts replies (you send them).
- **Clients and money:** finds a client and their history, who owes and who hasn't booked
  lately; lists invoices, drafts and changes an invoice, logs an expense.
- **Contracts:** writes a contract from a template as a draft, reads it and changes it.
- **Outreach:** drafts one-to-one emails, email campaigns and Facebook and Instagram posts and
  comment replies, and reports how they did.
- **Calendar:** adds and changes note cards and day cards ("make 31 October a Halloween day card").
- **Google, read-only:** when the studio's Google Calendar is busy, Gmail search, contacts, Drive,
  Docs and Tasks (`src/google-agent.ts`).
- **The web:** searches and opens public pages in a browser of its own, never signed in (`src/web.ts`).
- **Files:** writes documents (Markdown, CSV, HTML…) to preview, download or open.

Whatever it does shows as a chip under its reply. It never sends, signs or books by itself:
an admin approves first.

### Contracts

Contracts are kept by Nova Bot and shown in **Contracts** on Nova Desk and the **Contract** tile on
Nova Phone. Templates: recording, mixing, producer, session musician, NDA and services.

1. **Who:** the client and who signs.
2. **Details:** the project, dates and fee; your own details fill any `{{blank}}`.
3. **Words:** the clauses (move, copy, change), **Ask Agent** to change them, or tap them **On the page**.
4. **Send:** send it for signing, sign it yourself, PDF, share, a Google Doc, print, and every version.

**Edit** changes any contract (a sent one goes back to draft first; a signed one is copied). A
**Guide** explains each stage, with a tip under each one. Remove a contract by swiping it left on
Nova Phone, or with ✕ on Nova Desk. Agent's key can only write drafts (`src/contracts.ts`):
a contract reaches a client only when a signed-in admin presses Send.

### Invoicer

Money is kept by Nova Bot (Portal → Money). The Invoicer has **Invoices**, **Expenses**, **Tax
year** and **Settings**. An invoice goes through **Create → Look → Send → Paid**, with a deposit
and a balance, filters (Deposit, Balance, Overdue, Paid, To approve, Removed), themes and papers
for its look, and the email that goes with it. Clients pay by bank transfer, Monzo or card. Every
invoice can be saved as a PDF (`src/pdf.ts`); receipts for expenses are kept with them
(`src/receipts.ts`).

### Portal

The staff app (`web/portal/`), on Nova Desk's dock and as Nova Phone's Portal tile with its tabs:
**Today**, **Inbox**, **Website bot**, **Alerts**, **Bookings**, **Clients**, **Money** and
**Outreach** (campaigns, one-to-one, social and the funnel). Admins also get **the crew**,
**Google** (including a separate Google account for Calendar), **referrals** and **links**.

### Calendar

On Nova Desk (`web/calendar/`): note cards and day cards, the studio's bookings (booked and held
ones, each with its own switch) and the studio's Google Calendar. Agent adds and changes cards.

### Quests, behind Agent

Tell Agent a goal and it plans it into quests (`quest_add`). A planner with no AI in it
(`src/quests/scheduler.ts`) fits them into your day around sleep, the calendar, blocked time and
the studio's bookings, and re-plans on every change. Planned quests show in Calendar as note cards
(`src/quests/plan.ts`). Reminders, check-ins, a morning plan and an evening wrap-up run on the server
(`src/quests/reminders.ts`) and can go to the staff phones.

There is no separate Quests screen any more: you work with quests by talking to Agent.

### The studio's bookings

Bookings are Nova Bot's own: customers book on its `/book` page and pay a Stripe deposit, and each
booking goes on the studio's Google Calendar. Nova Agent only reads them: as busy time for quests
(`src/quests/bookings.ts`) and for Agent (`studio_bookings`, read-only).

### Index: it remembers

Before each reply, Agent asks Index (the suite's memory, on Nova Bot's worker) for the few facts
that matter, and hands the conversation back to be learned from afterwards (`src/memory.ts`). It
reads studio and staff memory only, never customers'. Index itself is in Nova Fixer.

### The look

- **One theme** for Nova Desk and Nova Phone: Novacane, Solar Flare, Pulsar, Aurora, Eclipse,
  Quasar, Mono and eleven more, or your own colour (`web/shared/look.js`, `themes.css`).
- **Cosmo Glass** on Nova Phone: glass finishes and textures for the tiles, chosen in Settings →
  Look, and four icon sets (Original, Medallion, Space age, Glyph).
- **One top bar** on every screen, and bars that hide while you work and come back at the edge.
- **The status line:** the version, what's new, when you came on, what you did last, the date and time.

### Sound and music

Soft glass tones for every tap, made live with the Web Audio API (`web/shared/sfx.js`), each place
with its own sound, all in D lydian. **Quiet extras** (scrolling, typing, sliders) have their own
switch. **Ambient music** is made live too (`web/shared/ambient.js`), off until you switch it on.
**Today in music** on Nova Desk's front page and Nova Phone: the Top 10 worldwide, popular genres,
budget gear, the song of the day, the music industry and a quote of the day.

### Installing and updates

Both apps install from the browser (the **Install** button shows the steps for this device), and
both update themselves when Nova Bot has a new version (`web/shared/update.js`).

### Nova Fixer

Nova's own workings, as a separate app (`web/nova-fixer/`): **Index** (browse, edit and approve what
Nova Agent remembers), the **Manual**, **Computer** (the VPS live), **Console** (commands) and
**Observatory** (every project, measured). **Nova** (`/agent/nova`, once called the Visualizer)
shows every step Nova Agent takes, live.

## How it works

```mermaid
flowchart LR
    Desk[Nova Desk] --> NB
    Phone[Nova Phone] --> NB
    NB[Nova Bot worker<br/>sign-in · contracts · money · bookings · memory] <-->|relay, AGENT_NOVA_KEY| NA[Nova Agent on the VPS<br/>src/visualizer/server.ts]
    NA --> Chat[Agent<br/>src/chat.ts] --> Claude[Claude]
    NA --> Q[(Quests and calendar<br/>data/)]
    NB --- G[Google Calendar]
```

- **No open ports.** Nova Agent only listens on `127.0.0.1` and only calls out to the worker.
- **Limits.** `BOOKINGS_PER_VISITOR_PER_DAY` (default 2) is sent to the worker each time Nova
  Agent checks in.

## Run it locally

You need Node 22 or newer.

```sh
git clone https://github.com/tuniveza/nova-agent.git
cd nova-agent
npm install
npx playwright install chromium
cp .env.example .env      # then fill it in
npm run visualizer        # http://localhost:4545/agent/
```

Agent needs `ANTHROPIC_API_KEY` in `.env`. The studio's bookings, phone alerts, contracts, money
and memory need `AGENT_NOVA_KEY`; without it they're simply off.

### A copy with sample data

`NOVA_DATA_DIR` points Nova Agent at another data folder, so a preview never touches the real data:

```sh
NOVA_DATA_DIR=/tmp/nova-sample AGENT_NOVA_KEY= VISUALIZER_PORT=4547 npm run visualizer
```

`phone-preview/build.sh [out]` builds Nova Phone with made-up sample data instead of the server
(`phone-preview/sample-*.js`): the real app's code, nothing real behind it.

### Commands

| Command | What it does |
|---|---|
| `npm run visualizer` | Nova Agent itself at http://localhost:4545 (`npm start` and `npm run service` are the same) |
| `npm test` | The tests (Vitest) |
| `npm run typecheck` | Checks the code for type errors |
| `npm run manual` | Rebuilds the Manual from the READMEs and the history |

### Running it all the time

`deploy/agent-nova.service` is a systemd **user** service. Edit its `WorkingDirectory`, then:

```sh
cp deploy/agent-nova.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now agent-nova
journalctl --user -u agent-nova -f      # its log
loginctl enable-linger $USER            # keep it running when logged out
```

## Configuration

All settings come from `.env` (copy `.env.example`). Names only here; never commit `.env`.

| Name | Default | What it's for |
|---|---|---|
| `ANTHROPIC_API_KEY` | – | Agent |
| `NOVA_MODEL` | `claude-opus-5-5` | The Claude model name |
| `NOVA_WORKER_URL` | Novacane's worker | Nova Bot's worker |
| `AGENT_NOVA_KEY` | – | Must match the worker's `AGENT_NOVA_KEY` secret; blank = everything that needs Nova Bot is off |
| `NOVA_STAFF_ID` | *(found by itself)* | Only to force who Nova Agent works for |
| `NOVA_DATA_DIR` | `data/` | Where everything is kept |
| `NOVA_LOCAL_UI` | – | `1` keeps using this computer's own pages (for when the internet is down) |
| `STUDIO_TIMEZONE` | `Europe/London` | "Today" and timed jobs are worked out in it |
| `JOBS_EVERY_SECONDS` | `10` | How long to wait before asking the worker again |
| `BOOKINGS_PER_VISITOR_PER_DAY` | `2` | Sessions Nova Bot may book for one visitor a day: a number, or `unlimited` |
| `VISUALIZER_PORT` | `4545` | Nova Agent's page |

Everything Nova Agent writes at run time goes in `data/` (or `NOVA_DATA_DIR`), which git ignores.

## Safety

- **Agent drafts, people send.** Replies, invoices, contracts, campaigns and posts are drafts until
  a signed-in person approves them. Agent's Google tools are read-only.
- **Bookings are read-only** for Agent: it can look, never book, move or cancel.
- **The page's buttons** only work from the page itself, and Nova Agent only listens on this computer.

## Tests

`npm test` runs the specs in `test/` with Vitest: quest reminders on a simulated clock
(`test/harness.ts`), deliveries and taps from the phones, clock changes, money, invoice PDFs,
clients, campaigns, social, enquiries, Calendar edits, sign-in, the one-screen and fit checks, and
more. `npx tsx test/scheduler.test.ts` and `npx tsx test/planner.test.ts` check the quest planner.
`npm run typecheck` checks the types.

## Project layout

```
src/visualizer/server.ts  Nova Agent's server: the pages, the APIs, reminders
src/chat.ts               Agent: Claude with its tools
src/contracts.ts          contracts, for Agent (drafts only)
src/money.ts src/pdf.ts src/receipts.ts   invoices, PDFs, expenses and receipts
src/enquiries.ts src/clients.ts           enquiries (draft replies) and the client list
src/outreach.ts src/campaigns.ts src/social.ts   one-to-one emails, campaigns, social posts
src/google.ts src/google-agent.ts         Google through Nova Bot (Agent's side read-only)
src/web.ts                web search and public pages
src/memory.ts             Index: read before replies, learned after
src/quests/               the planner, reminders, pulses, deliveries, sync to the phones
src/calendar/             Calendar's data and saves
src/relay.ts src/jobs.ts  the link to Nova Bot and checking in with it
src/fixer/ src/computer.ts src/console.ts  Nova Fixer's Fixer, Computer and Console
web/agent/                Nova Desk's own page (chat.html), Nova (page.html) and assets/
web/phone/                Nova Phone
web/contracts/ web/invoicer/ web/portal/ web/calendar/   the places on the dock
web/nova-fixer/           Nova Fixer, with web/index/, web/observatory/, web/console/, web/computer/
web/lossless/             Lossless audio
web/shared/               themes, sounds, music, the top bar, install and update
phone-preview/            Nova Phone with sample data
scripts/                  the Manual builder, checks, Observatory and contract PDFs
deploy/agent-nova.service systemd user service
docs/apps/<panel>/        each place's guide
docs/media/               README images
legacy/                   older apps, kept and left alone
```

## Works with

| Project | What it is |
|---|---|
| **[nova-agent](https://github.com/tuniveza/nova-agent)** | This repo: Nova Desk, Nova Phone and Nova Fixer |
| [nova-bot](https://github.com/tuniveza/nova-bot) | NovaBot on the website, and the back end online (sign-in, contracts, money, bookings, memory, jobs) |
| [nova-club](https://github.com/tuniveza/nova-club) | Members' Android app that shows the studio's busy times |

## Licence

All rights reserved — Novacane Studios.
