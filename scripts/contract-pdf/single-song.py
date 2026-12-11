# KyleK's single-song agreement, word for word, on the Nova Invoicer's invoice design; the song "Ignorance isn't bliss".
import re, sys, json, html
src = open(sys.argv[1]).read(); B = json.load(open(sys.argv[2])); out = sys.argv[3]
SONG = "“Ignorance isn’t bliss”"
head = src[:src.index("</head>")]
head = re.sub(r"<title>.*?</title>", "<title>Single-Song Agreement · Ignorance isn’t bliss · Novacane Studios</title>", head)
band = re.search(r'<header class="band">.*?</header>', src, re.S).group(0).replace('<div class="doc">Invoice</div>', '<div class="doc">Agreement</div>')
footer = re.search(r"<footer>.*?</footer>", src, re.S).group(0)
footer = re.sub(r'<span class="thanks">.*?</span>', '<span class="thanks">Thank you for creating with Novacane Studios.</span>', footer)
footer = re.sub(r"<span>Deposits are non-refundable[^<]*</span>", "", footer)
T = [b["t"] for b in B]
start, sig = T.index("1. THE PROJECT"), T.index("SIGNATURES")
summ = T.index("AGREEMENT SUMMARY")
# the clauses: "N. HEADING" starts one; "4.1 …" bold lines are sub-headings; "• …" lines gather into lists
clauses, cur, ul = [], None, []
def flush_ul():
    global ul
    if ul and cur is not None: cur["body"].append("<ul>" + "".join(f"<li>{x}</li>" for x in ul) + "</ul>")
    ul = []
for b in B[start:sig]:
    t, h = b["t"], b["h"]
    m = re.match(r"^(\d+)\.\s+(.*)$", t)
    if b["s"] >= 11 and m:
        flush_ul(); cur = {"n": m.group(1), "h": m.group(2).title().replace("And ", "and ").replace("Of ", "of "), "body": []}; clauses.append(cur); continue
    if t.startswith("•"):
        ul.append(re.sub(r"^(<b>)?•\s*", r"\1", h)); continue
    flush_ul()
    if re.match(r"^\d+\.\d+\s", t) and b["b"]:
        cur["body"].append(f'<h4>{h}</h4>'); continue
    if t.startswith("Song Title:"):
        h = f'<span class="song"><b>Song Title:</b> <span class="songname">{html.escape(SONG)}</span></span>'
    cur["body"].append(f"<p>{h}</p>")
flush_ul()
cl = "".join(f'<li class="nda-c"><span class="no">{c["n"]}</span><h3>{c["h"]}</h3>{"".join(c["body"])}</li>' for c in clauses)
summary = "".join(f'<div class="srow"><span>{html.escape(t.split(":",1)[0])}</span><b>{html.escape(t.split(":",1)[1].strip())}</b></div>' for t in T[summ+1:] if ":" in t)
line = '<span class="ln"></span>'
sigbox = lambda who, rows: f'<section class="sig"><h2>{who}</h2>{"".join(f"<div class=\"f\"><span>{k}</span>{v}</div>" for k, v in rows)}</section>'
body = f'''<body><main class="sheet">
{band}
<div class="in">
<p class="stage" role="note">Single-song music production, recording &amp; rights transfer agreement</p>
<section class="top nda-top">
  <div class="to"><h2>Producer</h2><b>Odysi / Novacane Studios</b><br>(“Producer”)<br>10 Clyde Terrace, London, SE23 3BA</div>
  <div class="to"><h2>Artist</h2><b>Kyle Kephalas</b><br>artist name: KyleK<br>(“Artist”)</div>
  <dl><dt>Song</dt><dd>{html.escape(SONG)}</dd><dt>Fee</dt><dd>£700</dd><dt>Date</dt><dd>{line}</dd></dl>
</section>
<h1 class="nda-title">Single-Song Music Production, Recording &amp; Rights Transfer Agreement</h1>
<p class="nda-lead">Together, the Producer and Artist are referred to as the “Parties.”</p>
<ol class="nda-cl">{cl}</ol>
<section class="nda-sign"><h2 class="nda-h">Signatures</h2>
<p class="nda-small">By signing below, both Parties confirm that they have read, understood and agreed to the terms of this Agreement.</p>
<div class="sigs">{sigbox("Producer", [("Name", "<b>Odysi</b>"), ("Business", "Novacane Studios"), ("Signature", line), ("Date", line)])}{sigbox("Artist", [("Name", "<b>Kyle Kephalas</b>"), ("Artist name", "KyleK"), ("Signature", line), ("Date", line)])}</div></section>
<section class="summary"><h2 class="nda-h">Agreement summary</h2><div class="sgrid">{summary}</div></section>
{footer}
</div></main></body></html>'''
css = '''<style>
.nda-top{grid-template-columns:1fr 1fr auto}
.top dl dd .ln{width:110px}
.nda-title{margin:28px 0 4px;font-size:22px;line-height:1.25;font-weight:700;color:var(--ink)}
.nda-lead{margin:0 0 20px;color:var(--soft);font-size:13.5px}
.nda-cl{margin:0;padding:0;list-style:none}
.nda-c{break-inside:auto;padding:12px 0 10px 46px;position:relative;border-top:1px solid var(--hair);font-size:13px;line-height:1.55;color:var(--ink)}
.nda-c h3{break-after:avoid}
.nda-c>.no{position:absolute;left:0;top:12px;font-size:11.5px;font-weight:600;letter-spacing:.06em;color:#fff;background:var(--blend);border-radius:999px;padding:3px 8px;min-width:12px;text-align:center}
.nda-c h3{margin:0 0 4px;font-size:14.5px;font-weight:600;color:var(--accent)}
.nda-c h4{margin:10px 0 2px;font-size:13px;font-weight:600;color:var(--ink)}
.nda-c p{margin:0 0 6px}
.nda-c ul{margin:2px 0 8px;padding-left:18px}.nda-c li{margin:1px 0}
.song{display:inline-flex;gap:8px;align-items:baseline;padding:6px 12px;border-radius:10px;background:var(--tint);border:1px solid color-mix(in srgb,var(--accent) 25%,transparent)}
.songname{font-weight:700;font-size:14.5px;color:var(--accent)}
.nda-sign{margin-top:24px;break-inside:avoid}
.nda-h{font-size:10.5px;font-weight:500;letter-spacing:.24em;text-transform:uppercase;color:var(--accent);margin:0 0 4px}
.nda-small{margin:0 0 14px;font-size:12.5px;color:var(--soft)}
.sigs{display:grid;grid-template-columns:1fr 1fr;gap:22px}
.sig{border:1px solid var(--hair);border-radius:14px;padding:14px 16px;background:var(--tint2)}
.sig h2{margin:0 0 8px}
.f{display:grid;grid-template-columns:86px 1fr;align-items:end;gap:8px;margin:9px 0;font-size:13px}
.f>span:first-child{color:var(--soft);font-size:11px;letter-spacing:.06em;text-transform:uppercase}
.ln{display:block;height:22px;border-bottom:1px solid color-mix(in srgb,var(--ink) 35%,transparent)}
.sig .f:nth-child(4) .ln{height:38px}
.summary{margin-top:24px;break-inside:avoid;padding:16px 18px;border-radius:14px;background:var(--tint);border:1px solid color-mix(in srgb,var(--accent) 18%,transparent)}
.sgrid{display:grid;grid-template-columns:1fr 1fr;gap:4px 22px;margin-top:8px}
.srow{display:grid;grid-template-columns:120px 1fr;gap:8px;font-size:12px;padding:4px 0;border-bottom:1px solid var(--hair)}
.srow span{color:var(--soft)}.srow b{font-weight:600;color:var(--ink)}
</style>'''
open(out, "w").write(head + css + "</head>" + body)
print("clauses", len(clauses), "summary rows", summary.count('class="srow"'))
