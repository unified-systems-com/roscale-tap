/* ROSCALE workbench behaviour: the type-to-filter box and the deep-link scroll.
 *
 * The panel templates hold no inline script: TAP 0.10 serves pages with a content security
 * policy that runs only scripts from /static/ or carrying the page's nonce, and a panel that
 * arrives by htmx cannot carry that nonce. So this file starts from the markup, once, on page
 * load and when htmx adds a panel:
 *
 *   - every [data-roscale-controls] (SSP workbench) and [data-roscale-poam] (POA&M workbench)
 *     section gets its filter wired;
 *   - the URL fragment (#control-<id> / #poam-<id>) is revealed: every ancestor <details> and
 *     the item's own card are opened, the item is scrolled into view and flashed.
 *
 * The filter needs no server round trip. search_text is computed server-side (lowercase) on
 * every <li data-roscale-req>; a substring match toggles display. While a query is present,
 * groups and cards with a match open and the matched text is highlighted in the preview line;
 * clearing the box restores the closed state.
 */
(function () {
  "use strict";

  var WORKBENCHES = "[data-roscale-controls], [data-roscale-poam]";

  // Rebuild the preview line with each match of `q` wrapped in <mark>. The text is placed with
  // text nodes and created elements only, so nothing from the document is ever parsed as HTML,
  // and the match is found by plain substring search, so no pattern is built from what was typed.
  function highlightPreview(prev, q) {
    var orig = prev.getAttribute("data-roscale-preview-orig") || "";
    prev.textContent = "";
    if (q === "") {
      prev.textContent = orig;
      return;
    }
    var lower = orig.toLowerCase();
    // A few characters change length when lowercased; offsets would then point at the wrong
    // place, so such a line is shown plain. The row still filters: that uses search_text.
    if (lower.length !== orig.length) {
      prev.textContent = orig;
      return;
    }
    var at = 0;
    while (at < orig.length) {
      var hit = lower.indexOf(q, at);
      if (hit === -1) break;
      if (hit > at) prev.appendChild(document.createTextNode(orig.slice(at, hit)));
      var mark = document.createElement("mark");
      mark.textContent = orig.slice(hit, hit + q.length);
      prev.appendChild(mark);
      at = hit + q.length;
    }
    if (at < orig.length) prev.appendChild(document.createTextNode(orig.slice(at)));
  }

  function wire(root) {
    if (root.getAttribute("data-roscale-filter-ready") === "1") return;
    var input = root.querySelector("[data-roscale-search]");
    var matchCount = root.querySelector("[data-roscale-match-count]");
    if (!input || !matchCount) return;
    root.setAttribute("data-roscale-filter-ready", "1");
    var families = root.querySelectorAll("[data-roscale-family]");
    var reqs = root.querySelectorAll("[data-roscale-req]");
    var totalReqs = reqs.length;

    // Keep the plain preview text so a cleared or changed query can restore it.
    reqs.forEach(function (li) {
      var prev = li.querySelector(".roscale-req-preview");
      if (prev && !prev.hasAttribute("data-roscale-preview-orig")) {
        prev.setAttribute("data-roscale-preview-orig", prev.textContent || "");
      }
    });

    function applyFilter() {
      var q = (input.value || "").trim().toLowerCase();
      var visibleCount = 0;
      var familyMatch = new Map();
      reqs.forEach(function (li) {
        var hay = li.getAttribute("data-roscale-search-text") || "";
        var matches = q === "" || hay.indexOf(q) !== -1;
        li.style.display = matches ? "" : "none";
        if (matches) {
          visibleCount += 1;
          var fam = li.closest("[data-roscale-family]");
          if (fam) familyMatch.set(fam, (familyMatch.get(fam) || 0) + 1);
        }
        var card = li.querySelector(".roscale-req-card");
        if (card) card.open = q !== "" && matches;
        var prev = li.querySelector(".roscale-req-preview");
        if (prev) highlightPreview(prev, matches ? q : "");
      });
      families.forEach(function (fam) {
        var hits = familyMatch.get(fam) || 0;
        fam.style.display = q === "" || hits > 0 ? "" : "none";
        fam.open = q !== "" && hits > 0;
      });
      matchCount.textContent = q === "" ? "" : visibleCount + " of " + totalReqs;
    }

    input.addEventListener("input", applyFilter);
  }

  function reveal() {
    var hash = window.location.hash;
    if (!hash || hash.length < 2) return;
    var target;
    try { target = document.getElementById(decodeURIComponent(hash.slice(1))); }
    catch (e) { return; }
    // Only items inside a ROSCALE workbench: this file must not move another page's fragment.
    if (!target || !target.closest || !target.closest(".roscale-workbench, " + WORKBENCHES)) return;
    var el = target;
    while (el) {
      if (el.tagName === "DETAILS") el.open = true;
      el = el.parentElement;
    }
    var inner = target.querySelector ? target.querySelector("details") : null;
    if (inner) inner.open = true;
    target.scrollIntoView({behavior: "smooth", block: "center"});
    target.classList.add("roscale-anchor-flash");
    setTimeout(function () { target.classList.remove("roscale-anchor-flash"); }, 2000);
  }

  function start(root) {
    var scope = root && root.querySelectorAll ? root : document;
    if (scope.matches && scope.matches(WORKBENCHES)) wire(scope);
    Array.prototype.slice.call(scope.querySelectorAll(WORKBENCHES)).forEach(wire);
  }

  function startAndReveal(root) {
    start(root);
    reveal();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { startAndReveal(document); });
  } else {
    startAndReveal(document);
  }
  // A panel arrives by htmx after the page loaded; its anchor exists only then.
  document.addEventListener("htmx:afterSettle", function (evt) {
    var arrived = evt.target || document;
    var hadWorkbench = arrived.querySelector && (arrived.querySelector(WORKBENCHES) || (arrived.matches && arrived.matches(WORKBENCHES)));
    start(arrived);
    if (hadWorkbench) reveal();
  });
  window.addEventListener("hashchange", reveal);
})();
