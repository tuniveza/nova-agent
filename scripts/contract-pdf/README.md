# Contract PDFs in the Novacane style (the Invoicer's invoice design)

The user's chosen look for contracts (2 Nov 2026: "novacane style"): the invoice's night-sky band,
fonts, pink/purple colours and footer, with "Agreement" in place of "Invoice".

- `shell.html`: the invoice design only (styles, band, footer), taken from a live invoice page; no client data.
- `single-song.py <shell.html> <blocks.json> <out.html>`: a single-song production agreement, clauses word
  for word from a source PDF's paragraphs (blocks.json, made with PyMuPDF: text, bold spans, size). Song title
  is the SONG constant at the top.
- `nda.py <shell.html> <out.html>`: the mutual music NDA.
- `node print.mjs <in.html> <out.pdf> <preview.png>`: prints A4 with backgrounds (Playwright Chromium).

Don't compress the PDF with Ghostscript: it breaks the band's colours. Never reuse a signed copy's
signature image or date.
