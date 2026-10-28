// Nova Phone: #backend, the old address of the Backend. Nova's own workings (Index, Manual, Computer, Console,
// Observatory) were behind a hidden press-and-hold on the Agent tile; they are one tap each in More's Backend group
// now (the user, 28 Oct 2026: "get rid of the tunnel paths of buttons … one button and that's it"). So this
// address, and the hold, open More at that group.
(() => {
  "use strict";
  const N = window.NovaPhone;
  N.section({
    id: "backend", name: "More", tile: "console",
    draw(box) { box.innerHTML = N.skeleton(2); queueMicrotask(() => location.replace("#more/backend")); },
  });
})();
