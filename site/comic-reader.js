// The comic reader (ADR-0198, update 2026-12-10): a tap or click on a page of the comic opens it full screen; the page number is shown, and a swipe left or
// right (or the arrow keys, or the two buttons) turns the page. Nothing is stored and nothing is sent; the pictures are the files the page already links to.
// Without this script the pages are still plain links to the full pictures. The words come from data-reader on the article (written by the build).
const article = document.querySelector("article[data-reader]");
if (article && typeof HTMLDialogElement === "function") {
  let words = {};
  try { words = JSON.parse(article.dataset.reader); } catch { words = null; }
  const links = [...article.querySelectorAll(".comic-page a")];
  if (words && links.length) start(words, links);
}

function start(words, links) {
  const dlg = document.createElement("dialog");
  dlg.className = "comic-reader";
  dlg.setAttribute("aria-label", words.label);
  dlg.innerHTML = '<img class="comic-reader-img" alt="" draggable="false">'
    + '<div class="comic-reader-bar"><span class="comic-reader-count" role="status" aria-live="polite"></span>'
    + '<button type="button" class="comic-reader-close"></button></div>'
    + '<button type="button" class="comic-reader-nav comic-reader-prev"></button>'
    + '<button type="button" class="comic-reader-nav comic-reader-next"></button>';
  document.body.append(dlg);
  const img = dlg.querySelector(".comic-reader-img"), count = dlg.querySelector(".comic-reader-count");
  const prev = dlg.querySelector(".comic-reader-prev"), next = dlg.querySelector(".comic-reader-next"), close = dlg.querySelector(".comic-reader-close");
  close.textContent = words.close; close.setAttribute("aria-label", words.close);
  prev.textContent = "‹"; prev.setAttribute("aria-label", words.prev);
  next.textContent = "›"; next.setAttribute("aria-label", words.next);

  // the first picture is the cover (shown as "Bìa"); the pages after it are numbered from 1
  const total = links.length - 1;
  let at = 0, opener = null;
  const alts = links.map((a) => (a.querySelector("img") || {}).alt || "");

  function show(i) {
    at = Math.max(0, Math.min(links.length - 1, i));
    img.src = links[at].href;
    img.alt = alts[at];
    count.textContent = at === 0 ? words.cover : words.page.replace("{n}", at).replace("{total}", total);
    prev.disabled = at === 0;
    next.disabled = at === links.length - 1;
    for (const j of [at - 1, at + 1]) if (links[j]) new Image().src = links[j].href; // the neighbours are ready before they are turned to
  }
  const turn = (d) => { if (at + d >= 0 && at + d < links.length) show(at + d); };

  links.forEach((a, i) => a.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab, new window: the plain link
    e.preventDefault();
    opener = a;
    show(i);
    dlg.showModal();
  }));
  close.addEventListener("click", () => dlg.close());
  prev.addEventListener("click", () => turn(-1));
  next.addEventListener("click", () => turn(1));
  dlg.addEventListener("close", () => { if (opener) opener.focus(); opener = null; img.removeAttribute("src"); });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); turn(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); turn(1); }
  });

  // a swipe with one finger turns the page; a pinch (two fingers) or a zoomed picture is left to the browser
  let start = null;
  const zoomed = () => window.visualViewport && window.visualViewport.scale > 1.05;
  dlg.addEventListener("pointerdown", (e) => { start = e.isPrimary && e.pointerType !== "mouse" && !zoomed() ? { x: e.clientX, y: e.clientY } : null; });
  dlg.addEventListener("pointercancel", () => { start = null; });
  dlg.addEventListener("pointerup", (e) => {
    if (!start || zoomed()) { start = null; return; }
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    start = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) turn(dx < 0 ? 1 : -1); // left: forward, right: back
  });
  // a click on the empty area around the picture closes the reader; on the picture it does nothing
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
}
