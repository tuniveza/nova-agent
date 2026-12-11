# Nova Phone's Nova tile and Fixer tile (taken off 2 Nov 2026)

The user, 2 Nov 2026: "lets get rid of the nova tile and nova fixer tile also everything to do with it put in a
legacy place; maybe to look at later", then "resize all the nova tiles and put the invoicer and contracts in the
same area".

What they were, in `web/phone/phone.js`:

- **Nova** (right side, top half): opened `#visualizer` (Nova, Nova's browser helper). Press and hold it to refresh
  everything (`HOLDS.visualizer`, 500 ms); it glowed (`nt-busy`) while refreshing. Its double-tap menu had
  "Refresh everything".
- **Fixer** (right side, bottom half): a plain link to the Nova Fixer app, `/nova-fixer/`.
- **Invoicer over Contracts** (left side, tall pair): now ordinary tiles in the rows.

```js
const SIDE_L = [["money", "Invoicer", "invoicer"], ["contracts", "Contracts", "contracts"]];
const SIDE_R = [["visualizer", "Nova", "visualizer"], ["nova-fixer", "Fixer", "fixer", "/nova-fixer/"]];
const HOLDS = { visualizer: { ms: 500, say: "press and hold to refresh everything", run: () => reload() } };
// drawTiles(): …<div class="nt-pair">${SIDE_L…}</div><div class="nt-rows">…</div><div class="nt-pair nt-pair-r">${SIDE_R…}</div>
// reload(): tabs.querySelector('.nt[data-to="visualizer"]')?.classList.add("nt-busy") while it ran
```

Their styles, each rule as it was with its `@media`, are in `tiles.css` (from phone.css, cosmo-glass.css and
nova-look.css). Not loaded anywhere.

Still there: Nova (`#visualizer`) in More → Helpers; Nova Fixer in More; "Refresh everything" is now in every tile's
double-tap menu; the hold-to-refresh code (HOLDS) is kept, empty, for a tile that needs one later.
