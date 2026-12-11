// What the anatomy PDF shows: each screen, how it is opened (read-only), and its numbered parts.
// A part: sel (CSS selector; "a || b" = one box round both; "host >>> inner" = inside host's shadow root),
// text (the smallest match whose words include this), nth (the n-th visible match, 0 = first),
// in: "frame" (inside the open panel, Nova Desk's #viewer-frame), name (the label the app shows, or the user's name
// for the area) and what (one line, 12 words at most). A part not found is left out of the page and reported.
// Edit this file after UI changes, then rebuild: bash scripts/anatomy/make.sh
import type { Page } from "playwright";

export type Part = { sel: string; text?: string; nth?: number; in?: "frame"; name: string; what: string };
export type Screen = {
  id: string;
  app: "desk" | "phone";
  profile: "1440x900" | "1366x400" | "iphone" | "iphone-side";
  url: string;
  path?: string;
  wait?: number;
  setup?: (page: Page) => Promise<void>;
  title: string;
  blurb: string;
  parts: Part[];
};

// ---- Nova Desk ----
const deskTop: Part[] = [
  { sel: "header.nv-topbar", name: "Title panel", what: "The bar at the top. Brand and the main buttons." },
  { sel: "#sfx-btn", name: "Sound effects", what: "Turns the small interface sounds on or off." },
  { sel: "#music-btn", name: "Ambient music", what: "Turns the calm background music on or off." },
];

const deskHome: Part[] = [
  ...deskTop,
  { sel: "a.brand", name: "Nova Agent", what: "The name of what is open. Here: the home." },
  { sel: "button.ni-open", name: "Install", what: "Installs Nova Desk as an app on this computer." },
  { sel: "#viewer-reload", name: "Reload", what: "Loads the open panel again." },
  { sel: "#phone-gear", name: "Look and layout", what: "Opens the Panels window: theme, bars, music, every panel." },
  { sel: "section.chat", name: "Agent", what: "Content panel. Where you talk to Nova Agent." },
  { sel: "#files-btn || #clear", name: "Your files · New conversation", what: "Files Nova Agent wrote for you. Start a fresh chat." },
  { sel: "div.suggest", name: "Suggestions", what: "Things to ask. One tap sends it." },
  { sel: "section.mworld", name: "Today in music", what: "Charts, gear, song of the day and a quote." },
  { sel: "#input || #send", name: "Message box · Send", what: "Type to Nova Agent here, then press Send." },
  { sel: "#quests-panel", name: "Quests", what: "Content panel. Today's quests and how full the day is." },
  { sel: "#btn-quests-open || #btn-who", name: "Quests buttons", what: "Open Quests, Calendar, re-plan, reminders, rhythm, Mine." },
  { sel: "#nav-panel", name: "Navigation panel", what: "Reload, Back, Home, Forward and History." },
  { sel: ".dock-handle", name: "Dock handle", what: "Hides the Nova dock. The same line brings it back." },
  { sel: "#suite-body", name: "Nova dock", what: "Navigation panel. Every panel as a Nova tile." },
  { sel: "#status-line", name: "Status bar", what: "Status panel. What you did, Live, place, date, time." },
  { sel: ".sl-planet || .sl-me-name", name: "Your planet and name", what: "Who is signed in. Tap for your Portal card." },
  { sel: "nova-manual >>> button.open", name: "Manual", what: "Opens the Manual: how every panel works." },
];

const deskPortal: Part[] = [
  { sel: "#viewer-close", name: "Back", what: "Closes the panel and goes back to the home." },
  { sel: "#viewer-name", name: "Portal", what: "The open panel's name. A tap switches panel." },
  { sel: "nav.pillars", in: "frame", name: "Nova Tabs", what: "Portal's groups. A tap opens that group's dashboard." },
  { sel: "button.mini-pillar", text: "Inbox", in: "frame", name: "Inbox tab", what: "One group. The number is how many things are new." },
  { sel: "button.tabs-planet", in: "frame", name: "Planet tab", what: "Your planet. Opens your Portal card." },
  { sel: "button.hide-tab", in: "frame", name: "Hide all", what: "Hides the top panel, Nova Tabs and Nova tiles." },
  { sel: "section#view-today", in: "frame", name: "Today", what: "Nova pane. A live tile for every section." },
  { sel: "#today-booking-tools || #today-tests", in: "frame", name: "Shortcut chips", what: "Booking tools, and things that look like tests." },
  { sel: "article.dash-tile", in: "frame", name: "Tile", what: "One section in brief. Here: Enquiries." },
  { sel: "button.dash-open", in: "frame", name: "Open ›", what: "Opens the whole section." },
  { sel: ".dash-big", nth: 2, in: "frame", name: "Headline number", what: "The one number that matters most in this section." },
  { sel: ".dash-rows", nth: 1, in: "frame", name: "Lines", what: "One thing each. A tap opens that very thing." },
  { sel: "nav.os-pager", in: "frame", name: "Page bar", what: "More than fits? Turn pages here, never scroll." },
  { sel: "#nav-panel", name: "Navigation panel", what: "Reload, Back, Home, Forward and History." },
  { sel: "a.suite-app", text: "Portal", name: "Portal tile (lit)", what: "The lit tile shows which panel is open." },
  { sel: ".sl-where", name: "Where you are", what: "Status bar. The name of the open panel." },
];

const deskCalendar: Part[] = [
  { sel: "#viewer-name", name: "Calendar", what: "The open panel's name. A tap switches panel." },
  { sel: "#prev || #next", in: "frame", name: "Back · Forward", what: "The month before or after." },
  { sel: "#title", in: "frame", name: "October 2026", what: "Jump to any date." },
  { sel: "#today", in: "frame", name: "Today", what: "Goes back to today." },
  { sel: "div.views", in: "frame", name: "Month · Week · Day · List", what: "How much time you see at once." },
  { sel: "#search-btn", in: "frame", name: "Search", what: "Finds any note card or booking." },
  { sel: "#layers-btn", in: "frame", name: "What to show", what: "Which calendars show, and backups." },
  { sel: "#add", in: "frame", name: "Note card", what: "Adds a new note card." },
  { sel: "main#view", in: "frame", name: "Month grid", what: "Content panel. One box per day." },
  { sel: "button.cell.today", in: "frame", name: "Today's box", what: "Today, lit. A tap opens the day." },
  { sel: ".cell .di", nth: 0, in: "frame", name: "Note card", what: "A booking or plan. Time, then what." },
  { sel: ".cell .di-also", text: "More in Day view", in: "frame", name: "More in Day view", what: "There is more that day. Opens the day." },
  { sel: "a.suite-app", text: "Calendar", name: "Calendar tile (lit)", what: "The lit tile shows which panel is open." },
];

const deskShort: Part[] = [
  { sel: "header.nv-topbar", name: "Title panel (small)", what: "Brand shrinks first: icons only, no name." },
  { sel: "a.brand", name: "Nova Agent mark", what: "The brand, as a small mark." },
  { sel: "section.chat", name: "Agent", what: "Content panel. Keeps its room and readable text." },
  { sel: "nav.os-pager", name: "Page bar", what: "Turns pages when not everything fits. Never a scroll." },
  { sel: "#input || #send", name: "Message box · Send", what: "Type to Nova Agent here, then press Send." },
  { sel: "#nav-panel", name: "Navigation panel", what: "Reload, Back, Home, Forward and History, in one row." },
  { sel: "#tabbar .tgroup", text: "Portal", name: "Nova tiles (small)", what: "Every panel, smaller, beside the navigation panel." },
  { sel: ".dock-handle", name: "Dock handle", what: "Hides the Nova tiles. The same line brings them back." },
];

const deskPanels: Part[] = [
  { sel: "#suite-title", name: "Panels", what: "The Panels window, from Look and layout." },
  { sel: "#suite-close", name: "Close", what: "Closes the window." },
  { sel: '#suite [aria-label="Panels bar"]', name: "Panels bar", what: "When the Nova dock shows: away while you work, always…" },
  { sel: "#suite .music-set", name: "Music volume", what: "How loud the ambient music is." },
  { sel: '#suite [aria-label="Same music for"]', name: "Same music for", what: "Which panels share one piece of music." },
  { sel: '#suite [aria-label="Top bar"]', name: "Top bar", what: "When the title panel shows." },
  { sel: "#suite .bar-mode", text: "Install or remove", name: "Install or remove the apps", what: "Nova Desk and Nova Phone as apps." },
  { sel: "#suite .look-themes", name: "Theme", what: "One theme for all of Nova. Both apps." },
  { sel: "#suite .look-planet", name: "Colour from my planet", what: "Takes the colours from your Portal planet." },
  { sel: '#suite [aria-label="Alignment"]', name: "Alignment", what: "Centred or to the side." },
  { sel: "#suite [aria-label=\"Nova Agent's icon\"]", name: "Nova Agent icon", what: "Which mark Nova Agent wears." },
  { sel: '#suite [aria-label="Status line"]', name: "Status line", what: "When the status bar shows." },
  { sel: "#suite .status-parts", name: "Show", what: "Which items the status bar shows." },
  { sel: "nav.os-pager", name: "Page bar", what: "Page 2: every panel, in its group." },
];

// ---- Nova Phone ----
const tile = (t: string, what: string, name = `${t} tile (lit)`): Part => ({ sel: "a.nt", text: t, name, what });
const phoneToday: Part[] = [
  { sel: "header.top", name: "Top bar", what: "Title panel. Back or More, the name, one action." },
  { sel: "a.more-btn", name: "More", what: "You, every place, settings and the look." },
  { sel: "h1#title", name: "Today", what: "The name of the screen, with its tile." },
  { sel: "#top-right .icon-btn", name: "Refresh everything", what: "The screen's one action. Here: fetch it all again." },
  { sel: "h2.lead", name: "Greeting", what: "Good evening, and your name. The date below." },
  { sel: "a.sum", nth: 0, name: "New enquiries", what: "Summary box. A tap opens them." },
  { sel: "a.sum.bad", name: "Overdue", what: "Money owed past its date. Shown in red." },
  { sel: "#page a.chip ALL", name: "Shortcuts", what: "One tap to each part of Portal." },
  { sel: "section.today-cal", name: "Today's calendar", what: "Content panel. What is on today, in order." },
  { sel: "nav#tabs", name: "Nova tiles", what: "Navigation panel. Every main place, one tap each." },
  { sel: "a.nt.tall", text: "Invoicer", name: "Invoicer", what: "Every invoice. The number: invoices that need you." },
  { sel: "a.nt", text: "Portal", name: "Portal (lit)", what: "Today, Inbox, Clients and the rest of Portal." },
  { sel: "a.nt", text: "Agent", name: "Agent", what: "Talk to Nova Agent. Press and hold: the Backend." },
  { sel: "a.nt.tall", text: "Nova", name: "Nova", what: "Nova, the browser helper, live." },
];
const phoneInbox: Part[] = [
  { sel: "h1#title", name: "Inbox", what: "The name of the screen, with its tile." },
  { sel: "#top-right .icon-btn", name: "Saved replies", what: "Ready-made answers to send." },
  { sel: "nav.inbox-parts", name: "Inbox parts", what: "Enquiries, Chats, Alerts and Approvals." },
  { sel: "a.seg-a", text: "Alerts", name: "Alerts", what: "What reached the phones. The number is unseen ones." },
  { sel: "#page a.chip ALL", name: "Filters", what: "Show all, new, open, waiting, done or spam." },
  { sel: "#page input", name: "Search", what: "Search by name, email, message or label." },
  { sel: "a.row-go", nth: 0, name: "An enquiry", what: "Who wrote and what. A tap opens it." },
  { sel: "button.inbox-more", nth: 0, name: "More for…", what: "Everything else you can do with this enquiry." },
  tile("Portal", "Inbox is part of Portal, so Portal is lit.", "Portal tile (lit)"),
];
const phoneAgent: Part[] = [
  { sel: "h1#title", name: "Agent", what: "The name of the screen, with its tile." },
  { sel: "div.agent-tabs", name: "Chat · Plan · Files", what: "Talk, your day planned, files Nova Agent wrote." },
  { sel: "#page *", text: "Live ·", name: "Live", what: "Nova Agent is connected, and which model answers." },
  { sel: "li.agent-welcome", name: "Nova Agent", what: "Content panel. The conversation, newest at the bottom." },
  { sel: "button.row-go", nth: 0, name: "Suggestions", what: "Things to ask. One tap sends it." },
  { sel: "#ask-box", name: "Message box", what: "Type to Nova Agent here." },
  { sel: "button.agent-send", name: "Send", what: "Sends your message." },
  tile("Agent", "Press and hold it to open the Backend.", "Agent tile (lit)"),
];
const phoneCalendar: Part[] = [
  { sel: "h1#title", name: "Calendar", what: "The name of the screen, with its tile." },
  { sel: "#top-right .icon-btn", name: "New note card", what: "Adds a booking or plan." },
  { sel: "div.cal-bar div.seg", name: "Day · Week · Month · List", what: "How much time you see at once." },
  { sel: 'a.icon-btn[aria-label="Before"] || a.icon-btn[aria-label="After"]', name: "Before · After", what: "The week before or after." },
  { sel: "div.cal-bar *", text: "This week", name: "This week ▾", what: "Jump to another week." },
  { sel: "a.cal-whead", nth: 0, name: "Day heading", what: "The day. A tap opens it." },
  { sel: "section.cal-wday .row-go", nth: 0, name: "A note card", what: "Time, what, where and who. A tap opens it." },
  tile("Calendar", "Shows you are in Calendar."),
];
const phoneQuests: Part[] = [
  { sel: "h1#title", name: "Quests", what: "The name of the screen, with its tile." },
  { sel: "#top-right .icon-btn", name: "New quest", what: "Adds a quest with all its details." },
  { sel: "nav.quests-views", name: "Today · Focus · List · Board", what: "Four ways to see your quests." },
  { sel: "form#quests-quick", name: "Add a quest", what: "Type it in your own words. Nova plans it." },
  { sel: "div.quests-bar", name: "Search · Options · Mine · Everyone's", what: "Find, set up, and whose quests show." },
  { sel: "h3.quests-h", name: "Today's heading", what: "Today first. The day's quests come under it." },
  tile("Quests", "Shows you are in Quests."),
];
const phoneMoney: Part[] = [
  { sel: "h1#title", name: "Money", what: "The Invoicer on the phone." },
  { sel: "#top-right .icon-btn", name: "New invoice", what: "Opens a new invoice to write." },
  { sel: "#page .seg", nth: 0, name: "Invoices · Expenses · Tax year", what: "The three parts of Money." },
  { sel: "button.sum", nth: 0, name: "Owed", what: "Summary box. Money still to come in." },
  { sel: "button.sum.bad", name: "Overdue", what: "Past its date. A tap shows those invoices." },
  { sel: "#page button.chip ALL", name: "Filters", what: "Deposit, balance, overdue, paid, to approve, removed." },
  { sel: "#page input", name: "Search", what: "Find an invoice by artist or number." },
  { sel: "a.row-go", nth: 0, name: "An invoice", what: "Who, number, date and amount. A tap opens it." },
  tile("Invoicer", "Money is the Invoicer, so the Invoicer is lit.", "Invoicer tile (lit)"),
];
const phoneNotes: Part[] = [
  { sel: "h1#title", name: "Notes", what: "The name of the screen, with its tile." },
  { sel: "#top-right .icon-btn", name: "New note", what: "Starts a new note." },
  { sel: "#page input", name: "Search notes", what: "Finds any note by its words." },
  { sel: "a.row-go", nth: 0, name: "A note", what: "Its title. A tap opens it." },
  { sel: "#rw-2", name: "Note preview", what: "The first lines, and who it is shared with." },
  tile("Notes", "Shows you are in Notes."),
];
const phoneMore: Part[] = [
  { sel: "a.more-btn", name: "More (lit)", what: "This screen. Tap again to go back." },
  { sel: "h1#title", name: "More", what: "The name of the screen." },
  { sel: "div.more-me", name: "Your card", what: "Signed in with Portal: your planet, name and role." },
  { sel: "img.more-planet", name: "Your planet", what: "Your planet from Portal." },
  { sel: "a.more-act", text: "Your profile", name: "Your profile", what: "Your planet, name, email and password." },
  { sel: "a.more-act", text: "Settings", name: "Settings", what: "Nova Phone's own settings." },
  { sel: "button.more-act", text: "Voice", name: "Voice", what: "Talk to Nova Agent out loud." },
  { sel: "#page .seg", nth: 0, name: "Tiles · What each is for", what: "Every place as tiles, or as a list with words." },
];
const sideToday: Part[] = [
  { sel: "header.top", name: "Top bar (slim)", what: "Title panel, slimmer when the phone is on its side." },
  { sel: "a.more-btn", name: "More", what: "You, every place, settings and the look." },
  { sel: "a.sum ALL", name: "Summary boxes", what: "New enquiries, on today, overdue. Side by side." },
  { sel: "#page a.chip ALL", name: "Shortcuts", what: "One tap to each part of Portal." },
  { sel: "nav#tabs", name: "Nova tablets", what: "The Nova tiles in one slim row." },
  { sel: "a.nt", text: "Portal", name: "Portal (lit)", what: "Which place you are in." },
];
const sideCalendar: Part[] = [
  { sel: "h1#title", name: "Calendar", what: "The name of the screen, with its tile." },
  { sel: "#top-right .icon-btn", name: "New note card", what: "Adds a booking or plan." },
  { sel: "div.cal-bar div.seg", name: "Day · Week · Month · List", what: "How much time you see at once." },
  { sel: 'a.icon-btn[aria-label="Before"] || a.icon-btn[aria-label="After"]', name: "Before · After", what: "The week before or after." },
  { sel: "section.cal-wday", nth: 0, name: "Monday", what: "Content panel. One day's note cards." },
  { sel: "section.cal-wday", nth: 1, name: "Tuesday", what: "The next day, side by side." },
  { sel: "nav#tabs", name: "Nova tablets", what: "The Nova tiles in one slim row." },
];

export const SCREENS: Screen[] = [
  { id: "desk-home", app: "desk", profile: "1440x900", url: "/agent/", title: "Home", blurb: "What Nova Desk shows when it opens. Agent and Quests side by side.", parts: deskHome },
  { id: "desk-portal", app: "desk", profile: "1440x900", url: "/agent/?open=/portal/", path: "/portal/", title: "Portal open", blurb: "A panel open inside Nova Desk. Here: Portal, on Today.", parts: deskPortal },
  { id: "desk-calendar", app: "desk", profile: "1440x900", url: "/agent/?open=/calendar/", path: "/calendar/", title: "Calendar open", blurb: "Calendar inside Nova Desk, on the month.", parts: deskCalendar },
  { id: "desk-panels", app: "desk", profile: "1440x900", url: "/agent/", title: "The Panels window", blurb: "Opened with Look and layout, top right. Settings and every panel.", parts: deskPanels,
    setup: async (p) => { await p.click("#phone-gear"); } },
  { id: "desk-short", app: "desk", profile: "1366x400", url: "/agent/", title: "Home in a short window", blurb: "The same home in a short computer window (1366 × 400). Still the computer layout.", parts: deskShort },
  { id: "phone-today", app: "phone", profile: "iphone", url: "/phone/#today", title: "Today", blurb: "The first screen. Portal's day at a glance.", parts: phoneToday },
  { id: "phone-inbox", app: "phone", profile: "iphone", url: "/phone/#inbox", title: "Inbox", blurb: "Enquiries, chats, alerts and approvals.", parts: phoneInbox },
  { id: "phone-agent", app: "phone", profile: "iphone", url: "/phone/#agent", title: "Agent", blurb: "Talk to Nova Agent.", parts: phoneAgent },
  { id: "phone-calendar", app: "phone", profile: "iphone", url: "/phone/#calendar", title: "Calendar", blurb: "The week, one day under another.", parts: phoneCalendar },
  { id: "phone-quests", app: "phone", profile: "iphone", url: "/phone/#quests", title: "Quests", blurb: "Every quest. Today first.", parts: phoneQuests },
  { id: "phone-money", app: "phone", profile: "iphone", url: "/phone/#money", title: "Money", blurb: "Invoices, expenses and the tax year.", parts: phoneMoney },
  { id: "phone-notes", app: "phone", profile: "iphone", url: "/phone/#notes", title: "Notes", blurb: "Notes and documents.", parts: phoneNotes },
  { id: "phone-more", app: "phone", profile: "iphone", url: "/phone/#more", title: "More", blurb: "You, every place, settings and the look.", parts: phoneMore },
  { id: "side-today", app: "phone", profile: "iphone-side", url: "/phone/#today", title: "Today, sideways", blurb: "The phone on its side. Short and wide: things side by side.", parts: sideToday },
  { id: "side-calendar", app: "phone", profile: "iphone-side", url: "/phone/#calendar", title: "Calendar, sideways", blurb: "Days side by side when the phone is on its side.", parts: sideCalendar },
];
