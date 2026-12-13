<div align="center">

<img src="docs/media/banner.svg" alt="Nova Agent: the studio's one app, on Nova Desk and Nova Phone" width="900">

# Nova Agent

**The studio's one app.**<br>
**Talk to Agent, and write contracts and invoices.**<br>
**Run the studio from Portal.**<br>
Nova Desk on a computer, Nova Phone on a phone.<br>
Nova Agent serves both, on the studio's VPS.<br>
It is made for Novacane Studios.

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

- **Nova Desk**, on a computer:\
  <https://nova.novacane.co.uk/agent/>\
  **Agent** is in the middle, with a dock along the bottom.\
  The dock has **Contracts**, **Invoicer** and **Portal**.\
  It also has **Agent** and **Calendar**.\
  Lossless audio and All links sit behind the gear.
- **Nova Phone**, on a phone:\
  <https://nova.novacane.co.uk/phone/>\
  Four tiles sit along the bottom.\
  They are **Invoicer**, **Portal**, **Agent** and **Contract**.\
  **More** holds every other place.

Nova's own workings are a separate app: **Nova Fixer**.\
It lives in `web/nova-fixer/` and is linked from More.\
It holds **Index**, **Manual** and **Computer**.\
It also holds **Console** and **Observatory**.

It runs on the studio's VPS, as `nova-agent.service`.\
That is the same server as Nova Bot.\
It runs day and night, with every laptop off.\
Signed-in staff reach it through Nova Bot.\
They use a link that Nova Agent opens (`src/relay.ts`).\
The link is a WebSocket with `AGENT_NOVA_KEY`.

All the pictures here come from a sample copy.\
Its people and numbers are made up.\
Its addresses are all `example.com`.

## At a glance

- **Agent**: Claude with tools.\
  Enquiries, clients, invoices and contracts.\
  Campaigns, social posts and Calendar.\
  The studio's bookings, and Google (read-only).\
  The web, and files.
- **Contracts**: Agent writes a contract as a draft.\
  You check it in four stages.\
  You can ask Agent to change it.\
  Then you send it for signing.
- **Invoicer**: invoices in stages.\
  The stages are Create, Look, Send and Paid.\
  Payments, expenses and the tax year, with PDFs.
- **Portal**: the staff app.\
  Inbox, alerts, approvals and bookings.\
  Clients, money and outreach.\
  The crew, and Google.
- **Calendar**: note cards and day cards.\
  It shows the studio's bookings, on Nova Desk.
- **Quests**: a planner behind Agent.\
  Goals become quests.\
  They are fitted around your day, with reminders.
- **Index**: what Nova Agent remembers.\
  Agent reads it before each reply.
- **The look**: one theme across Nova Desk and Nova Phone.\
  Cosmo Glass and icon sets on the phone.

## See it work

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/media/phone-contracts.gif" alt="Nova Phone: opening Contracts, picking a draft recording agreement, the Guide, then Words → Ask Agent: 'Change the payment terms to 60 days'; Agent answers and the contract on the page now says 60 days" width="340"></td>
    <td width="50%" align="center"><img src="docs/media/phone-themes.gif" alt="Nova Phone Settings → Look: switching from Novacane to Solar Flare, Pulsar, Aurora and Eclipse, then More and Money in the new theme" width="340"></td>
  </tr>
  <tr>
    <td><sub><b>Contracts</b>: open a draft.<br>Ask Agent for 60-day terms.<br>See the change on the page.</sub></td>
    <td><sub><b>One theme</b> for everything.<br>Novacane, Solar Flare, Pulsar…<br>Aurora, Eclipse…</sub></td>
  </tr>
</table>

## Nova Desk

<p align="center">
  <img src="docs/media/desk-contracts.jpg" alt="Nova Desk Contracts: the list with drafts, signature due, sent and signed; contract NC-0007 at the Send stage with its two signers; the contract itself on the right" width="900"><br>
  <sub><b>Contracts</b>: the list, the stages and the contract.</sub><br>
  <sub>The contract shows as the signer will see it, on one screen.</sub>
</p>

<p align="center">
  <img src="docs/media/desk-invoicer.jpg" alt="Nova Desk Invoicer: the invoice list, invoice NS-0036 with its deposit stage and the real invoice page, and the invoice's look and email on the right" width="900"><br>
  <sub><b>Invoicer</b>: the stages and the real invoice page.</sub><br>
  <sub>Also the email that goes with it.</sub>
</p>

## Nova Phone

<p align="center">
  <img src="docs/media/phone-places.jpg" alt="Four Nova Phone screens: Portal's Today with bookings and the calendar, Money with invoices to approve, Contracts with their stages, and More in the Eclipse theme" width="900"><br>
  <sub>Portal's <b>Today</b>, <b>Money</b> (the Invoicer), <b>Contracts</b> and <b>More</b>.</sub>
</p>

## What it does

### Agent

Agent (`src/chat.ts`) is Claude with tools.\
Ask it what to do next: "What should I do now?"\
Block out an evening: "I'm out tonight from 7 to 11".\
Or plan a big goal into quests.\
It also does this:

- **Enquiries:** reads the studio's enquiries.\
  It drafts replies, and you send them.
- **Clients and money:** finds a client and their history.\
  It finds who owes, and who hasn't booked lately.\
  It lists invoices, and drafts and changes an invoice.\
  It logs an expense.
- **Contracts:** writes a contract from a template.\
  The contract is a draft.\
  Agent can read it and change it.
- **Outreach:** drafts one-to-one emails and campaigns.\
  It drafts Facebook and Instagram posts.\
  It drafts comment replies.\
  It reports how they did.
- **Calendar:** adds and changes note cards and day cards.\
  For example: "make 31 October a Halloween day card".
- **Google, read-only** (`src/google-agent.ts`):\
  When the studio's Google Calendar is busy.\
  Also Gmail search, contacts, Drive, Docs and Tasks.
- **The web** (`src/web.ts`): searches the web.\
  It opens public pages in a browser of its own.\
  That browser is never signed in.
- **Files:** writes documents (Markdown, CSV, HTML…).\
  You can preview, download or open them.

Whatever it does shows as a chip under its reply.\
It never sends, signs or books by itself.\
An admin approves first.

### Contracts

Contracts are kept by Nova Bot.\
On Nova Desk they show in **Contracts**.\
On Nova Phone they show in the **Contract** tile.\
Templates: recording, mixing, producer.\
Also session musician, NDA and services.

1. **Who:** the client and who signs.
2. **Details:** the project, dates and fee.\
   Your own details fill any `{{blank}}`.
3. **Words:** the clauses (move, copy, change).\
   **Ask Agent** to change them.\
   Or tap them **On the page**.
4. **Send:** send it for signing, or sign it yourself.\
   Also PDF, share, a Google Doc and print.\
   Every version is kept.

**Edit** changes any contract.\
A sent one goes back to draft first.\
A signed one is copied.\
A **Guide** explains each stage, with a tip under each one.\
Remove a contract by swiping it left on Nova Phone.\
On Nova Desk, remove it with ✕.\
Agent's key can only write drafts (`src/contracts.ts`).\
A contract reaches a client only one way.\
A signed-in admin has to press Send.

### Invoicer

Money is kept by Nova Bot (Portal → Money).\
The Invoicer has **Invoices**, **Expenses**, **Tax year** and **Settings**.\
An invoice goes through **Create → Look → Send → Paid**.\
It has a deposit and a balance.\
Filters: Deposit, Balance, Overdue, Paid.\
More filters: To approve, Removed.\
It has themes and papers for its look.\
It has the email that goes with it.\
Clients pay by bank transfer, Monzo or card.\
Every invoice can be saved as a PDF (`src/pdf.ts`).\
Receipts for expenses are kept with them.\
That is `src/receipts.ts`.

### Portal

The staff app (`web/portal/`).\
It is on Nova Desk's dock.\
On Nova Phone it is the Portal tile.\
Its tabs: **Today**, **Inbox**, **Website bot** and **Alerts**.\
More tabs: **Bookings**, **Clients** and **Money**.\
**Outreach**: campaigns, one-to-one, social, the funnel.\
Admins also get **the crew** and **Google**.\
They get **referrals** and **links** too.\
**Google** includes a separate Google account for Calendar.

### Calendar

On Nova Desk (`web/calendar/`): note cards and day cards.\
It shows the studio's bookings, booked and held ones.\
Each kind has its own switch.\
It also shows the studio's Google Calendar.\
Agent adds and changes cards.

### Quests, behind Agent

Tell Agent a goal and it plans it into quests (`quest_add`).\
A planner fits them into your day.\
The planner has no AI in it (`src/quests/scheduler.ts`).\
It plans around sleep, the calendar and blocked time.\
It plans around the studio's bookings, too.\
It re-plans on every change.\
Planned quests show in Calendar as note cards.\
That is `src/quests/plan.ts`.\
Reminders and check-ins run on the server.\
So do a morning plan and an evening wrap-up.\
They can go to the staff phones (`src/quests/reminders.ts`).

There is no separate Quests screen any more.\
You work with quests by talking to Agent.

### The studio's bookings

Bookings are Nova Bot's own.\
Customers book on its `/book` page.\
They pay a Stripe deposit.\
Each booking goes on the studio's Google Calendar.\
Nova Agent only reads them.\
Quests see them as busy time (`src/quests/bookings.ts`).\
Agent reads them too (`studio_bookings`, read-only).

### Index: it remembers

Before each reply, Agent asks Index for facts.\
It asks for the few facts that matter (`src/memory.ts`).\
Index is the suite's memory, on Nova Bot's worker.\
Afterwards, Agent hands the conversation back.\
Index learns from it.\
It reads studio and staff memory only, never customers'.\
Index itself is in Nova Fixer.

### The look

- **One theme** for Nova Desk and Nova Phone.\
  The code is `web/shared/look.js` and `themes.css`.\
  Novacane, Solar Flare, Pulsar, Aurora and Eclipse.\
  Quasar, Mono and eleven more.\
  Or your own colour.
- **Cosmo Glass** on Nova Phone.\
  Glass finishes and textures for the tiles.\
  Choose them in Settings → Look.\
  There are four icon sets.\
  They are Original, Medallion, Space age and Glyph.
- **One top bar** on every screen.\
  Bars hide while you work.\
  They come back at the edge.
- **The status line:** the version and what's new.\
  When you came on, and what you did last.\
  The date and time.

### Sound and music

Soft glass tones for every tap.\
They are made live with the Web Audio API.\
The code is `web/shared/sfx.js`.\
Each place has its own sound, all in D lydian.\
**Quiet extras** (scrolling, typing, sliders) have a switch.\
**Ambient music** is made live too (`web/shared/ambient.js`).\
It is off until you switch it on.\
**Today in music** is on Nova Desk's front page.\
It is on Nova Phone too.\
It has the Top 10 worldwide and popular genres.\
It has budget gear and the song of the day.\
It has the music industry and a quote of the day.

### Installing and updates

Both apps install from the browser.\
The **Install** button shows the steps for this device.\
Both update themselves when Nova Bot has a new version.\
That is `web/shared/update.js`.

### Nova Fixer

Nova's own workings, as a separate app (`web/nova-fixer/`):

- **Index**: browse, edit and approve memories.\
  These are what Nova Agent remembers.
- the **Manual**.
- **Computer**: the VPS, live.
- **Console**: commands.
- **Observatory**: every project, measured.

**Nova** (`/agent/nova`) was once called the Visualizer.\
It shows every step Nova Agent takes, live.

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

- **No open ports.**\
  Nova Agent only listens on `127.0.0.1`.\
  It only calls out to the worker.
- **Limits.**\
  Nova Agent sends a limit to the worker.\
  The limit is `BOOKINGS_PER_VISITOR_PER_DAY` (default 2).\
  It is sent each time Nova Agent checks in.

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

Agent needs `ANTHROPIC_API_KEY` in `.env`.\
Some parts need `AGENT_NOVA_KEY`.\
They are the studio's bookings, phone alerts and contracts.\
Money and memory need it too.\
Without it they're simply off.

### A copy with sample data

`NOVA_DATA_DIR` points Nova Agent at another data folder.\
So a preview never touches the real data:

```sh
NOVA_DATA_DIR=/tmp/nova-sample AGENT_NOVA_KEY= VISUALIZER_PORT=4547 npm run visualizer
```

`phone-preview/build.sh [out]` builds Nova Phone.\
It uses made-up sample data instead of the server.\
The data is in `phone-preview/sample-*.js`.\
It is the real app's code, with nothing real behind it.

### Commands

- `npm run visualizer`: Nova Agent itself at <http://localhost:4545>.\
  `npm start` and `npm run service` are the same.
- `npm test`: the tests (Vitest).
- `npm run typecheck`: checks the code for type errors.
- `npm run manual`: rebuilds the Manual.\
  It builds it from the READMEs and the history.

### Running it all the time

`deploy/agent-nova.service` is a systemd **user** service.\
Edit its `WorkingDirectory`, then:

```sh
cp deploy/agent-nova.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now agent-nova
journalctl --user -u agent-nova -f      # its log
loginctl enable-linger $USER            # keep it running when logged out
```

## Configuration

All settings come from `.env` (copy `.env.example`).\
Only the names are here.\
Never commit `.env`.

- `ANTHROPIC_API_KEY`: for Agent.
- `NOVA_MODEL`: the Claude model name.\
  Default: `claude-opus-5-5`.
- `NOVA_WORKER_URL`: Nova Bot's worker.\
  Default: Novacane's worker.
- `AGENT_NOVA_KEY`: must match the worker's secret.\
  That secret is also called `AGENT_NOVA_KEY`.\
  Blank: everything that needs Nova Bot is off.
- `NOVA_STAFF_ID`: only to force who Nova Agent works for.\
  Default: found by itself.
- `NOVA_DATA_DIR`: where everything is kept.\
  Default: `data/`.
- `NOVA_LOCAL_UI`: `1` keeps using this computer's own pages.\
  That is for when the internet is down.
- `STUDIO_TIMEZONE`: "Today" and timed jobs use it.\
  Default: `Europe/London`.
- `JOBS_EVERY_SECONDS`: the wait before asking the worker again.\
  Default: `10`.
- `BOOKINGS_PER_VISITOR_PER_DAY`: sessions per visitor a day.\
  That is how many Nova Bot may book for one visitor.\
  A number, or `unlimited`.\
  Default: `2`.
- `VISUALIZER_PORT`: Nova Agent's page.\
  Default: `4545`.

Nova Agent writes its run-time files in `data/`.\
With `NOVA_DATA_DIR` set, it writes them there.\
Git ignores them.

## Safety

- **Agent drafts, people send.**\
  Replies, invoices and contracts are drafts.\
  So are campaigns and posts.\
  They stay drafts until a signed-in person approves them.\
  Agent's Google tools are read-only.
- **Bookings are read-only** for Agent.\
  It can look, but never book, move or cancel.
- **The page's buttons** only work from the page itself.\
  Nova Agent only listens on this computer.

## Tests

`npm test` runs the specs in `test/` with Vitest.\
They cover:

- quest reminders on a simulated clock (`test/harness.ts`);
- deliveries and taps from the phones, and clock changes;
- money, invoice PDFs and clients;
- campaigns, social and enquiries;
- Calendar edits and sign-in;
- the one-screen and fit checks, and more.

Two more files check the quest planner:\
`npx tsx test/scheduler.test.ts`\
`npx tsx test/planner.test.ts`\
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

- **[nova-agent](https://github.com/tuniveza/nova-agent)**: this repo.\
  Nova Desk, Nova Phone and Nova Fixer.
- [nova-bot](https://github.com/tuniveza/nova-bot): NovaBot on the website.\
  It is also the back end online.\
  That covers sign-in, contracts, money and bookings.\
  It covers memory and jobs too.
- [nova-club](https://github.com/tuniveza/nova-club): the members' Android app.\
  It shows the studio's busy times.

## Licence

All rights reserved — Novacane Studios.
