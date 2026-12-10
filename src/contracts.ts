// Contracts (kept by Nova Bot: the Contract tile in Nova Phone, Contracts in Nova Desk), for Agent.
//
// Staff talk to Agent ("write a recording contract for Sam, £600, 3 sessions from 4 January"), and Agent
// writes the contract straight into Contracts as a DRAFT, where they read it, change anything, download or
// share it as a PDF and send it for signing. Agent writes on Nova Bot with Nova Agent's key, at:
//   POST /nova-agent/contracts            { status? } -> the contracts
//   POST /nova-agent/contracts/templates  {}  -> the templates, their clause headings and the field keys
//   POST /nova-agent/contracts/draft      { staffId, template, … } -> a new draft in Contracts
//   POST /nova-agent/contracts/:id        {}  -> one contract and its words
//   POST /nova-agent/contracts/:id/edit   { staffId, … } -> the draft changed (a new version)
//
// That's all the key can do: there's deliberately no send, sign, cancel or remove. A contract reaches a
// client only when a signed-in admin presses Send in Contracts. The trace gets ids, never names or words.

import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { config } from "./config";
import type { Person } from "./person";
import { trace } from "./trace";

export const CONTRACT_STATUSES = ["draft", "sent", "signature_due", "completed", "cancelled"] as const;
export const TEMPLATE_IDS = ["recording", "mixing", "producer", "session", "nda", "services"] as const;

interface Signer {
  id: number;
  role: string;
  name: string;
  email: string;
  statusName: string;
}
interface Contract {
  id: number;
  number: string;
  title: string;
  templateName: string;
  status: (typeof CONTRACT_STATUSES)[number];
  statusName: string;
  fields: Record<string, string>;
  clauses: { id: string; heading: string; body: string }[];
  pricing: { amountPence: number; currency: string; paymentTerms: string; depositPercent: number };
  dueDate: string | null;
  signatories: Signer[];
  missing: { key: string; name: string }[];
}
interface OneAnswer {
  contract: Contract;
  text: string;
  link: string;
  phoneLink: string;
  pdfUrl: string;
}
interface ListRow {
  id: number;
  number: string;
  title: string;
  statusName: string;
  clientName: string;
  signers: number;
  signed: number;
  dueDate: string | null;
}

async function call<T>(path: string, body: unknown = {}): Promise<T> {
  if (!config.agentNovaKey) throw new Error("Nova Agent isn't connected to Nova Bot (no AGENT_NOVA_KEY), so it can't reach Contracts.");
  let response: Response;
  try {
    response = await fetch(`${config.workerUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.agentNovaKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new Error(`Couldn't reach Nova Bot: ${(error as Error).message}`);
  }
  let data: any = {};
  try {
    data = await response.json();
  } catch {}
  if (!response.ok) throw new Error(data.error || `Nova Bot said no (${response.status}).`);
  return data as T;
}

const money = (pence: number, currency = "GBP") => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format((pence || 0) / 100);
const day = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "no sign-by day");

// The contract in words Agent can read back (and quote from)
function contractSummary(a: OneAnswer): string {
  const c = a.contract;
  const p = c.pricing;
  const fee = p.amountPence > 0 ? `${money(p.amountPence, p.currency)}, ${p.depositPercent}% deposit, the rest due ${p.paymentTerms || "(not said)"}` : "no fee set";
  return [
    `#${c.id} ${c.number} “${c.title}” (${c.templateName}) · ${c.statusName} · ${fee} · sign by ${day(c.dueDate)}`,
    `Signers: ${c.signatories.length ? c.signatories.map((s) => `${s.name} <${s.email}> (${s.role}, ${s.statusName}, signer id ${s.id})`).join("; ") : "none yet"}`,
    c.missing.length ? `Still to fill (shown as yellow blanks): ${c.missing.map((m) => `${m.name} [${m.key}]`).join(", ")}` : "Every blank is filled.",
    `Clauses (id: heading): ${c.clauses.map((k) => `${k.id}: ${k.heading}`).join(" · ")}`,
    `PDF (for signed-in staff): ${a.pdfUrl}`,
  ].join("\n");
}

const notSent =
  "Nothing has gone to anyone: it's a draft in Contracts (the Contract tile on Nova Phone, Contracts on Nova Desk). There they can read it, change any part, copy it, download or share it as a PDF, and send it for signing (an admin presses Send). Tell them that plainly, in a line.";

type Action = { kind: "added" | "changed" | "looked"; text: string; url?: string };

// Read the contracts, write a new one as a draft, change a draft. No sending, signing, cancelling or removing.
export function contractTools(actions: { push(action: Action): number }, person?: Person) {
  const did = (kind: Action["kind"], text: string, url?: string) => {
    actions.push(url ? { kind, text, url } : { kind, text });
    trace("input", "ok", `Chat: ${text}`);
  };
  const staffId = person && person.id !== "owner" ? person.id : "";
  const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const FIELDS = z
    .record(z.string().regex(/^[a-z_]{1,40}$/), z.string().max(2000))
    .describe(
      "The blanks ({{placeholders}}) and their values. Keys: party_b_name (the client), party_b_email, party_b_address, project, start_date, end_date (UK words, e.g. \"4 January 2027\"), location, hours, deliverables, revisions, royalty, credit, instrument, purpose, term_months, governing_law. The studio's own name and email are filled in already. You may add your own keys (lowercase_with_underscores) and use them in a clause as {{key}}."
    );
  const PRICING = z
    .object({
      amount_pounds: z.number().min(0).max(10_000_000).optional().describe("The fee in pounds"),
      currency: z.enum(["GBP", "EUR", "USD"]).optional(),
      deposit_percent: z.number().min(0).max(100).optional().describe("Deposit percent (default 50)"),
      payment_terms: z.string().max(300).optional().describe('When the rest is paid, e.g. "the day the work is delivered" or "30 days after the invoice date"'),
    })
    .describe("The fee, deposit and when the rest is paid");
  const CLAUSES = z
    .array(z.object({ id: z.string().max(40).optional().describe("Keep a clause's id when keeping or rewording it"), heading: z.string().min(1).max(200), body: z.string().min(1).max(8000) }))
    .max(60)
    .describe("Every clause, in order (replaces them all). Use {{key}} for the blanks (who, what, when, {{fee}}, {{deposit}}, {{payment_terms}}) rather than typing values in.");
  const SIGNERS = z.array(z.object({ name: z.string().min(1).max(120), email: z.string().max(254), role: z.enum(["client", "studio", "other"]) })).max(10);
  const pricingOf = (p?: z.infer<typeof PRICING>) => {
    if (!p) return undefined;
    const out: Record<string, unknown> = {};
    if (p.amount_pounds !== undefined) out.amountPence = Math.round(p.amount_pounds * 100);
    if (p.currency) out.currency = p.currency;
    if (p.deposit_percent !== undefined) out.depositPercent = p.deposit_percent;
    if (p.payment_terms !== undefined) out.paymentTerms = p.payment_terms;
    return Object.keys(out).length ? out : undefined;
  };
  const failed = (error: unknown) => `Couldn't reach Contracts just now: ${(error as Error).message}`;

  return [
    betaZodTool({
      name: "contract_templates",
      description: "The studio's contract templates (recording sessions, mixing and mastering, producer, session musician, NDA, general services), each with its clause headings, and the blanks a contract can fill. Read-only. Look before writing one if unsure which fits.",
      inputSchema: z.object({}),
      run: async () => {
        try {
          const t = await call<{ templates: { id: string; name: string; say: string; clauses: { id: string; heading: string }[] }[] }>("/nova-agent/contracts/templates");
          did("looked", "Looked at the contract templates", "/contracts/");
          return t.templates.map((x) => `${x.id}: ${x.name} (${x.say}). Clauses: ${x.clauses.map((c) => c.heading).join(", ")}`).join("\n");
        } catch (error) {
          return failed(error);
        }
      },
    }),
    betaZodTool({
      name: "list_contracts",
      description: "The studio's contracts, newest first (number, title, client, status, how many have signed, sign-by day). Filter by status. Read-only.",
      inputSchema: z.object({ status: z.enum(CONTRACT_STATUSES).optional() }),
      run: async ({ status }) => {
        try {
          const { contracts } = await call<{ contracts: ListRow[] }>("/nova-agent/contracts", status ? { status } : {});
          did("looked", `Looked at ${contracts.length} contract${contracts.length === 1 ? "" : "s"}`, "/contracts/");
          return contracts.length ? contracts.map((c) => `#${c.id} ${c.number} “${c.title}” · ${c.clientName || "no client yet"} · ${c.statusName} · ${c.signed}/${c.signers} signed · sign by ${day(c.dueDate)}`).join("\n") : "No contracts like that.";
        } catch (error) {
          return failed(error);
        }
      },
    }),
    betaZodTool({
      name: "read_contract",
      description: "One contract: its details, signers, fee, what's still blank, every clause's words and its PDF link. Read-only.",
      inputSchema: z.object({ id: z.number().int().positive().describe("The contract's id (#id from list_contracts)") }),
      run: async ({ id }) => {
        try {
          const a = await call<OneAnswer>(`/nova-agent/contracts/${id}`);
          did("looked", `Read contract ${a.contract.number}`, a.link);
          return `${contractSummary(a)}\n\nThe words:\n${a.text}`;
        } catch (error) {
          return failed(error);
        }
      },
    }),
    betaZodTool({
      name: "write_contract",
      description:
        "Write a contract and put it in Contracts as a DRAFT (nothing is sent). Pick the template that fits; give the client, the project, dates, the fee and anything else said. To write custom terms, pass clauses (every clause, in order). The person asking signs for the studio. Use client_find first for a studio client (their id fills in name and email).",
      inputSchema: z.object({
        template: z.enum(TEMPLATE_IDS).describe("recording (studio sessions), mixing (mixing/mastering), producer (production + royalty), session (a session musician), nda (keeping things private), services (anything else)"),
        title: z.string().max(200).optional().describe("Leave out for the template's title"),
        client_id: z.number().int().positive().optional().describe("The client's id from client_find"),
        fields: FIELDS.optional(),
        pricing: PRICING.optional(),
        sign_by: DAY.optional().describe("YYYY-MM-DD the contract should be signed by"),
        clauses: CLAUSES.optional(),
        signers: SIGNERS.optional().describe("More people who sign (the client is added from party_b_name + party_b_email)"),
      }),
      run: async (i) => {
        try {
          const a = await call<OneAnswer>("/nova-agent/contracts/draft", {
            staffId,
            template: i.template,
            title: i.title,
            clientId: i.client_id,
            fields: i.fields,
            pricing: pricingOf(i.pricing),
            dueDate: i.sign_by,
            clauses: i.clauses,
            signers: i.signers,
          });
          did("added", `Wrote contract ${a.contract.number} (a draft in Contracts)`, a.link);
          return `Saved in Contracts as a draft: ${contractSummary(a)}\n${notSent}`;
        } catch (error) {
          return `Couldn't write the contract: ${(error as Error).message} Nothing was saved or sent.`;
        }
      },
    }),
    betaZodTool({
      name: "edit_contract",
      description:
        "Change a DRAFT contract: its title, blanks, fee, sign-by day, clauses (pass all of them, in order, as they should be: read_contract first) or signers. Saved as a new version (earlier ones can come back in Contracts). A sent or signed contract can't change: say to press Edit in Contracts (back to draft, or a copy of a signed one).",
      inputSchema: z.object({
        id: z.number().int().positive(),
        title: z.string().max(200).optional(),
        fields: FIELDS.optional().describe("Only the blanks that change (an empty value clears one)"),
        pricing: PRICING.optional(),
        sign_by: z.union([DAY, z.literal("")]).optional().describe("YYYY-MM-DD, or \"\" to clear it"),
        clauses: CLAUSES.optional(),
        add_signers: SIGNERS.optional(),
        remove_signer_ids: z.array(z.number().int().positive()).max(10).optional().describe("Signer ids from read_contract"),
        note: z.string().max(300).optional().describe("What changed, in a few words (shown in its history)"),
      }),
      run: async ({ id, ...i }) => {
        const body: Record<string, unknown> = { staffId };
        if (i.title !== undefined) body.title = i.title;
        if (i.fields !== undefined) body.fields = i.fields;
        const pricing = pricingOf(i.pricing);
        if (pricing) body.pricing = pricing;
        if (i.sign_by !== undefined) body.dueDate = i.sign_by || null;
        if (i.clauses !== undefined) body.clauses = i.clauses;
        if (i.add_signers?.length) body.addSigners = i.add_signers;
        if (i.remove_signer_ids?.length) body.removeSigners = i.remove_signer_ids;
        if (i.note) body.note = i.note;
        if (Object.keys(body).length <= 1) return "Say what to change.";
        try {
          const a = await call<OneAnswer>(`/nova-agent/contracts/${id}/edit`, body);
          did("changed", `Changed contract ${a.contract.number} (still a draft)`, a.link);
          return `Changed, still a draft: ${contractSummary(a)}\n${notSent}`;
        } catch (error) {
          return `Couldn't change contract #${id}: ${(error as Error).message} Nothing was changed or sent.`;
        }
      },
    }),
  ];
}

export const CONTRACTS_PROMPT = `- Contracts (the Contract tile on Nova Phone, Contracts on Nova Desk: where contracts are read, changed by hand, copied and pasted, downloaded and shared as PDFs, and sent for signing): contract_templates, list_contracts, read_contract, write_contract, edit_contract. When someone asks for a contract or agreement, write it with write_contract straight away: pick the template that fits, fill in everything they said (client, project, dates, fee, deposit, payment terms), and add or reword clauses for anything special they asked for (pass every clause, in order, starting from the template's). Don't invent names, emails, prices or dates: leave a blank for what wasn't said (it shows as a yellow blank they fill in Contracts) and say in one line what's still blank. It lands in Contracts as a draft and the person asking signs for the studio. You can only write and change drafts: you can't send, sign, cancel or remove a contract, and nobody can through you. To remove one, an admin swipes it left in the Contracts list on Nova Phone, or presses ✕ beside it in Contracts on Nova Desk (a signed one is kept as the record). Say plainly every time: "It's in Contracts as a draft: nothing goes to anyone until it's sent from there" (the note under your reply opens it). Plain British English, fair to both sides, the law of England and Wales; you're not a lawyer, so for a risky point suggest checking it with a solicitor in one line. Give its PDF link when asked.`;
