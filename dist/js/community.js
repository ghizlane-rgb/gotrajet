/* GOTRAJET: what members really say. With the real backend only (window.GJ_SERVER):
   - the home page shows the latest good reviews written by senders after a delivery, instead of the sample ones;
   - a trip's "Avis du voyageur" page lists that traveller's reviews.
   Without the backend (local demo), both stay exactly as before. */
(() => {
  PAGE_TITLES["traveler-reviews"] ??= "travelerReviews"; // breadcrumb showed the raw page name (both modes)
  if (!window.GJ_SERVER) return;
  phrase("realReviews", "Avis après livraison", "Reviews after delivery", "تقييمات بعد التسليم");
  phrase("realReviewsSub", "Écrits par les expéditeurs une fois leur colis remis, jamais modifiés par GOTRAJET.", "Written by senders once their parcel was handed over, never edited by GOTRAJET.", "يكتبها المرسلون بعد تسليم طرودهم، ولا تعدّلها GOTRAJET أبدًا.");
  phrase("noReviewsYet", "Ce voyageur n'a pas encore reçu d'avis.", "This traveller has no reviews yet.", "لم يتلقَّ هذا المسافر أي تقييم بعد.");
  phrase("reviewsLoading", "Chargement des avis…", "Loading reviews…", "جارٍ تحميل التقييمات…");
  phrase("reviewsOf", "avis", "reviews", "تقييم");

  const day = (iso) => (iso ? dateText(String(iso).slice(0, 10)) : "");
  const starRow = (n) => `<div class="review-stars" aria-label="${n} / 5">${"★".repeat(n)}<span>${"★".repeat(5 - n)}</span></div>`;

  /* ---------- Home page ---------- */
  let recent = null;
  const baseLanding = landingReviews;
  function realCards() {
    return `<div class="review-grid cm-grid">${recent
      .map(
        (r) =>
          `<figure class="review-card">${starRow(r.rating)}<blockquote dir="auto">“${esc(r.comment)}”</blockquote><figcaption>${avatar(r.name)}<span><b>${esc(r.name)}</b><small>${esc(r.route)} · ${esc(r.traveler)}</small></span></figcaption></figure>`,
      )
      .join("")}</div>`;
  }
  landingReviews = function () {
    if (!recent || recent.length < 3) return baseLanding();
    return `<section class="site-section" id="reviews"><div class="site-container">${sectionTitle(t("community"), t("testimonialsTitle"), t("realReviewsSub"), `<span class="badge cm-badge">${icon("check")}${t("realReviews")}</span>`)}${realCards()}</div></section>`;
  };
  fetch("/api/reviews/recent?limit=6", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data || !Array.isArray(data.reviews)) return;
      recent = data.reviews;
      // Swap the section in place: no full redraw, so the visitor's scroll position stays where it is.
      const old = document.getElementById("reviews");
      if (old && recent.length >= 3) old.outerHTML = landingReviews();
    })
    .catch(() => {});

  /* ---------- A traveller's reviews ---------- */
  const byTrip = {};
  function load(tid) {
    if (byTrip[tid]) return;
    byTrip[tid] = { loading: true };
    fetch(`/api/trips/${encodeURIComponent(tid)}/reviews`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        byTrip[tid] = data || { traveler: null, reviews: [] };
        if (route.page === "traveler-reviews" && route.param === tid) render();
      })
      .catch(() => {
        byTrip[tid] = { traveler: null, reviews: [] };
      });
  }
  travelerReviews = function () {
    const tid = route.param;
    if (!tid) return empty();
    load(tid);
    const data = byTrip[tid];
    const trip = getTrip(tid);
    const who = data?.traveler || (trip ? { name: trip.name, rating: trip.rating, reviews: trip.reviews } : null);
    if (!who && data?.loading) return head("travelerReviews") + panel(`<p class="cm-loading">${t("reviewsLoading")}</p>`);
    if (!who) return head("travelerReviews") + empty();
    const list = data?.reviews || [];
    return (
      head("travelerReviews", esc(who.name)) +
      panel(`<div class="traveler-row">${avatar(who.name)}<div><h2>${esc(who.name)}</h2>${stars(who.rating || 0)} · ${who.reviews || 0} ${t("reviewsOf")}</div></div><p class="map-note">${t("realReviewsSub")}</p>`) +
      (data?.loading
        ? panel(`<p class="cm-loading">${t("reviewsLoading")}</p>`)
        : list.length
          ? `<div class="cm-list">${list
              .map(
                (r) =>
                  panel(`<div class="cm-review"><div class="cm-review-head">${avatar(r.name)}<span><b>${esc(r.name)}</b><small>${esc(r.route)} · ${day(r.date)}</small></span>${starRow(r.rating)}</div>${r.comment ? `<p dir="auto">${esc(r.comment)}</p>` : ""}</div>`),
              )
              .join("")}</div>`
          : panel(`<p class="cm-empty">${t("noReviewsYet")}</p>`))
    );
  };
  pages["traveler-reviews"] = travelerReviews; // the page table keeps its own reference to the old function
})();
