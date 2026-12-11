# A Novacane Studios music NDA, drawn on the Invoicer's own invoice design (its <head> styles and night-sky band).
import re, sys, html
src = open(sys.argv[1]).read()
head = src[:src.index("</head>")]
head = re.sub(r"<title>.*?</title>", "<title>Mutual Non-Disclosure Agreement · Novacane Studios</title>", head)
band = re.search(r'<header class="band">.*?</header>', src, re.S).group(0)
band = band.replace('<div class="doc">Invoice</div>', '<div class="doc">Agreement</div>')
footer = re.search(r"<footer>.*?</footer>", src, re.S).group(0)
footer = re.sub(r'<span class="thanks">.*?</span>', '<span class="thanks">Unreleased music is the most valuable thing in the room. Thank you for keeping it safe.</span>', footer)
footer = re.sub(r"<span>Deposits are non-refundable[^<]*</span>", "", footer)
E = html.escape
S = "Novacane Studios"
clauses = [
 ("Who this is between", f"This agreement is between <b>{S}</b> of 10 Clyde Terrace, London, England, SE23 3BA (<b>the Studio</b>) and the person or company named under <i>The other party</i> above (<b>the Artist</b>). Each of them is a <b>Party</b>. Both may share private information with the other, so the promises in it work both ways."),
 ("Why it's being shared", "The Parties are working together on music: recording, writing, producing, mixing and mastering at or with the Studio, and planning its release (<b>the Purpose</b>). Private information is shared only for the Purpose."),
 ("What's private", "<b>Private Information</b> is anything either Party shares for the Purpose that isn't public, however it's shared (in the room, by message, by link or on a drive), including:<ul><li>unreleased recordings, demos, stems, session files, multitracks, mixes and masters;</li><li>lyrics, melodies, beats, samples and song ideas, finished or not;</li><li>artwork, videos, photos and anything filmed or recorded in the Studio;</li><li>release dates, track lists, features, collaborators and label, publishing or distribution plans;</li><li>prices, deals, contacts and personal details.</li></ul>"),
 ("Keeping it private", "Each Party will:<ul><li>use the other's Private Information only for the Purpose;</li><li>keep it safe, with at least the care they take with their own private work;</li><li>share it only with people who need it for the Purpose (such as an engineer, producer, manager or lawyer), who are told it's private and are bound to keep it so;</li><li>not post, play, stream, send or leak it to anyone else, in whole or in part, including snippets, previews and social media posts, without the other Party's written permission.</li></ul>"),
 ("In the Studio", "No one may film, photograph, record or livestream another Party's session, music or guests without permission. Copies of session files leave the Studio only as agreed between the Parties."),
 ("What isn't covered", "This agreement doesn't cover information that is or becomes public through no fault of the Party who received it, that they already had before it was shared, that they made themselves without using the other's Private Information, or that the law, a regulator or a court requires them to share. In the last case they give the other Party notice first where the law allows."),
 ("Who owns what", "Sharing Private Information doesn't transfer or license any rights in it. Each Party keeps everything they own, including the copyright in their music, lyrics and recordings. Who owns the music made together is agreed separately, in writing."),
 ("Giving it back", "When the Purpose ends, or when the other Party asks, each Party returns or deletes the other's Private Information and any copies, except one copy the law requires them to keep, which stays private under this agreement."),
 ("If it's broken", "Each Party understands that a leak of unreleased music can cause harm that money can't fully put right. If this agreement is broken, or about to be, the other Party may ask a court to stop it, as well as claiming any other remedy the law allows."),
 ("How long it lasts", "This agreement starts on the date it's signed by both Parties and covers information shared for 2 years from then. The duty to keep information private lasts for 3 years after that, and for unreleased music, until it is officially released by its owner."),
 ("The whole agreement", "This is everything the Parties have agreed about keeping information private. A change only counts if it's written down and signed by both Parties. If a court finds one part can't be enforced, the rest still stands. This agreement is governed by the law of England and Wales, and the courts of England and Wales decide any dispute about it."),
]
cl = "".join(f'<li class="nda-c"><h3>{E(h)}</h3><div>{b}</div></li>' for h, b in clauses)
line = '<span class="ln"></span>'
signer = lambda who, name: f'''<section class="sig"><h2>{who}</h2>
  <div class="f"><span>Name</span>{name if name else line}</div>
  <div class="f"><span>Signature</span>{line}</div>
  <div class="f"><span>Date</span>{line}</div>
  {'' if name else '<div class="f"><span>Email</span>' + line + '</div>'}</section>'''
body = f'''<body><main class="sheet">
{band}
<div class="in">
<p class="stage" role="note">Mutual non-disclosure agreement · music</p>
<section class="top nda-top">
  <div class="to"><h2>The Studio</h2><b>{S}</b><br>10 Clyde Terrace, London, England, SE23 3BA<br>info@novacane.co.uk</div>
  <div class="to"><h2>The other party</h2><div class="f"><span>Name</span>{line}</div><div class="f"><span>Address</span>{line}</div><div class="f"><span>Email</span>{line}</div></div>
  <dl><dt>Reference</dt><dd>NC-NDA-001</dd><dt>Version</dt><dd>1</dd><dt>Law</dt><dd>England &amp; Wales</dd></dl>
</section>
<h1 class="nda-title">Mutual Non-Disclosure Agreement</h1>
<p class="nda-lead">Keeping unreleased music, ideas and plans private while we work together.</p>
<ol class="nda-cl">{cl}</ol>
<section class="nda-sign"><h2 class="nda-h">Signed by both Parties</h2>
<p class="nda-small">By signing, each Party confirms they have read this agreement, understand it and agree to it.</p>
<div class="sigs">{signer("For the Studio", f"<b>{S}</b>")}{signer("The other party", "")}</div></section>
{footer}
</div></main></body></html>'''
css = '''<style>
.nda-top{grid-template-columns:1fr 1.15fr auto}
.nda-title{margin:30px 0 4px;font-size:25px;font-weight:700;letter-spacing:-.01em;color:var(--ink)}
.nda-lead{margin:0 0 22px;color:var(--soft);font-size:14px}
.nda-cl{margin:0;padding:0;list-style:none;counter-reset:c}
.nda-c{counter-increment:c;break-inside:avoid;padding:12px 0 12px 46px;position:relative;border-top:1px solid var(--hair);font-size:13.5px;line-height:1.58;color:var(--ink)}
.nda-c::before{content:counter(c,decimal-leading-zero);position:absolute;left:0;top:12px;font-size:12px;font-weight:600;letter-spacing:.08em;color:#fff;background:var(--blend);border-radius:999px;padding:3px 8px}
.nda-c h3{margin:0 0 3px;font-size:14.5px;font-weight:600;color:var(--accent)}
.nda-c ul{margin:6px 0 0;padding-left:18px}.nda-c li{margin:2px 0}
.nda-sign{margin-top:26px;break-inside:avoid}
.nda-h{font-size:10.5px;font-weight:500;letter-spacing:.24em;text-transform:uppercase;color:var(--accent);margin:0 0 4px}
.nda-small{margin:0 0 14px;font-size:12.5px;color:var(--soft)}
.sigs{display:grid;grid-template-columns:1fr 1fr;gap:22px}
.sig{border:1px solid var(--hair);border-radius:14px;padding:14px 16px;background:var(--tint2)}
.sig h2{margin:0 0 8px}
.f{display:grid;grid-template-columns:72px 1fr;align-items:end;gap:8px;margin:9px 0;font-size:13px}
.f>span:first-child{color:var(--soft);font-size:11.5px;letter-spacing:.06em;text-transform:uppercase}
.ln{display:block;height:22px;border-bottom:1px solid color-mix(in srgb,var(--ink) 35%,transparent)}
.sig .f:nth-child(3) .ln{height:38px}
.to .f{grid-template-columns:62px 1fr}
.pg::after{content:counter(page)}
</style>'''
open(sys.argv[2], "w").write(head + css + "</head>" + body)
print("ok")
