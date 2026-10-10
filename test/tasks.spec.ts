// The Agent panel's Tasks list (web/agent/assets/tasks.js): which headings in a note are tasks,
// their status, what's written under them, the words handed to the chat, the grouping, and how
// the team's shared notes are put together. Runs in a real browser page (Playwright's Chromium),
// since the notes are read as HTML.

import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type Page } from "playwright";

const script = readFileSync(new URL("../web/agent/assets/tasks.js", import.meta.url), "utf8");
let browser: Browser;
let page: Page;

beforeAll(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
  await page.setContent("<!doctype html><title>Tasks</title>");
  await page.addScriptTag({ content: script });
}, 30000);
afterAll(async () => {
  await browser?.close();
});

const NOTE = {
  id: "n1",
  title: "Release plan",
  updated: "2026-10-10T10:00:00.000Z",
  html: [
    '<p class="title">Release plan</p>',
    "<h3>TASK: master the EP</h3>",
    "<p>Send stems to Sam</p><ul><li>Kick</li><li>Vocals</li></ul>",
    '<h3 data-task="working">Artwork task</h3>',
    "<p>Draft cover</p>",
    "<h2>Notes</h2>",
    "<h3>Not a job</h3>",
    '<h3 data-task="done">Book the TASKmaster</h3>',
    '<h3 data-task="done">task: Book the venue</h3>',
    '<blockquote><h3>TASK hidden inside a quote</h3></blockquote>',
    '<h3 data-task="nonsense" data-task-at="2026-10-09T08:00:00.000Z">TASK with an odd status</h3>',
  ].join(""),
};

describe("Tasks from Notes", () => {
  it("finds every heading 3 with the word TASK, with its status", async () => {
    const tasks = await page.evaluate((n) => (window as any).NovaTasks.tasksIn(n), NOTE);
    expect(tasks.map((t: any) => [t.index, t.title, t.status])).toEqual([
      [0, "TASK: master the EP", "waiting"],
      [1, "Artwork task", "working"],
      [2, "task: Book the venue", "done"],
      [3, "TASK with an odd status", "waiting"],
    ]);
    expect(tasks[0]).toMatchObject({ noteId: "n1", noteTitle: "Release plan", shared: false, at: "" });
    expect(tasks[3].at).toBe("2026-10-09T08:00:00.000Z");
  });

  it("keeps what's written under a task, up to the next heading, one line each", async () => {
    const tasks = await page.evaluate((n) => (window as any).NovaTasks.tasksIn(n), NOTE);
    expect(tasks[0].body).toBe("Send stems to Sam\nKick\nVocals");
    expect(tasks[1].body).toBe("Draft cover");
    // (A quote under a task is part of what it says, as in Notes)
    expect(tasks[2].body).toBe("TASK hidden inside a quote");
  });

  it("hands Agent the same words as Notes' Chat button", async () => {
    const text = await page.evaluate((n) => {
      const T = (window as any).NovaTasks;
      return T.chatText(T.tasksIn(n)[0]);
    }, NOTE);
    expect(text).toBe('Let\'s talk about this task from my note "Release plan": TASK: master the EP\nStatus: Waiting\n\nWhat the note says about it:\nSend stems to Sam\nKick\nVocals');
  });

  it("groups on-the-go tasks first and Done last, newest notes first", async () => {
    const older = { ...NOTE, id: "n0", title: "Old", updated: "2026-01-01T00:00:00.000Z", html: '<h3 data-task="working">Old TASK</h3>' };
    const groups = await page.evaluate(([a, b]) => {
      const T = (window as any).NovaTasks;
      return T.group([...T.tasksIn(a), ...T.tasksIn(b)]).map((g: any) => [g.id, g.tasks.map((t: any) => t.title)]);
    }, [older, NOTE]);
    expect(groups).toEqual([
      ["working", ["Artwork task", "Old TASK"]],
      ["longer", []],
      ["soon", []],
      ["waiting", ["TASK: master the EP", "TASK with an odd status"]],
      ["done", ["task: Book the venue"]],
    ]);
  });

  it("puts the team's notes together as Notes would", async () => {
    const out = await page.evaluate(() => {
      const T = (window as any).NovaTasks;
      const cache = [
        { id: "a", rev: 1, html: "old a" },
        { id: "b", rev: 2, html: "b typed here, not sent yet" },
        { id: "c", rev: 3, html: "c" },
      ];
      const bot = [
        { id: "a", rev: 4, html: "new a" },
        { id: "b", rev: 5, html: "b from someone else" },
        { id: "c", rev: 6, deleted: true },
        { id: "d", rev: 7, html: "d is new" },
      ];
      const merged = T.mergeShared(cache, bot, new Set(["b"]), true).map((n: any) => [n.id, n.html, n.shared]);
      const signedOut = T.mergeShared(cache, bot, new Set(), false);
      return { merged, signedOut };
    });
    expect(out.merged).toEqual([
      ["a", "new a", true],
      ["b", "b typed here, not sent yet", true],
      ["d", "d is new", true],
    ]);
    expect(out.signedOut).toEqual([]);
  });

  it("knows when each task last changed: Notes' own time, a change seen here, or its note's time", async () => {
    const out = await page.evaluate((n) => {
      const T = (window as any).NovaTasks;
      const first = T.tasksIn(n);
      const mem = T.stamp(first, {}, "2026-10-10T12:00:00.000Z");
      const firstTimes = first.map((t: any) => t.changed);
      // Later: one task's status changes, the rest stay the same
      const second = T.tasksIn({ ...n, html: n.html.replace('<h3 data-task="working">Artwork task</h3>', '<h3 data-task="done">Artwork task</h3>') });
      T.stamp(second, mem, "2026-10-10T13:00:00.000Z");
      return { firstTimes, secondTimes: second.map((t: any) => t.changed) };
    }, NOTE);
    expect(out.firstTimes).toEqual([NOTE.updated, NOTE.updated, NOTE.updated, NOTE.updated]);
    expect(out.secondTimes).toEqual([NOTE.updated, "2026-10-10T13:00:00.000Z", NOTE.updated, NOTE.updated]);
  });

  it("shows only as many as fit, the latest changes first, on the go first and Done last", async () => {
    const out = await page.evaluate(() => {
      const T = (window as any).NovaTasks;
      const t = (title: string, status: string, changed: string) => ({ title, status, changed });
      const all = [t("old working", "working", "2026-01-01"), t("new done", "done", "2026-10-09"), t("newest waiting", "waiting", "2026-10-10"), t("mid soon", "soon", "2026-05-01")];
      const three = T.choose(all, 3);
      const none = T.choose(all, 0);
      const plenty = T.choose(all, 10);
      return { three: three.shown.map((x: any) => x.title), more: three.more, none: none.more, plenty: plenty.shown.map((x: any) => x.title) };
    });
    expect(out.three).toEqual(["mid soon", "newest waiting", "new done"]);
    expect(out.more).toBe(1);
    expect(out.none).toBe(4);
    expect(out.plenty).toEqual(["old working", "mid soon", "newest waiting", "new done"]);
  });
});
