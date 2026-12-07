document.addEventListener("DOMContentLoaded", async () => {
  const viewer = document.getElementById("tutorial-viewer");
  const state = document.getElementById("viewer-state");
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[char]));
  const slug = new URLSearchParams(location.search).get("slug");
  if (!slug) { state.textContent = "This tutorial link is missing its slug."; return; }
  try {
    const { data: tutorial, error } = await supabaseClient.from("nemawashi_luna_tutorials")
      .select("id,title,summary,service_slug,slides:nemawashi_luna_slides(*)")
      .eq("slug", slug).eq("status", "published").single();
    if (error || !tutorial) throw new Error("This tutorial could not be found. It may be unpublished or the link may be incorrect.");
    const slides = [...(tutorial.slides || [])].sort((a,b) => a.sort_order - b.sort_order);
    if (!slides.length) throw new Error("This tutorial has not added any slides yet.");
    const serviceNames = {clear:"Clear",nemawashi:"Nemawashi",kiki:"KiKi",indesign:"InDesign Music",yuubin:"Yuubin"};
    viewer.innerHTML = `
      <div class="progress"><span id="progress-fill"></span></div>
      <section class="intro" id="slide-start"><div class="intro-inner">
        <span class="eyebrow">${escapeHtml(serviceNames[tutorial.service_slug] || tutorial.service_slug)} · NEMAWASHI LUNA</span>
        <h1>${escapeHtml(tutorial.title)}</h1>
        <p>${escapeHtml(tutorial.summary || "A step-by-step guide from Nemawashi Luna.")}</p>
        <div class="controls"><button type="button" id="begin-tutorial">Start tutorial ↓</button></div>
      </div></section>
      ${slides.map((slide,index) => `
        <section class="slide ${slide.image_position === "left" ? "image-left" : ""}" data-theme="${escapeHtml(slide.theme || "luna")}" data-index="${index}">
          <div class="slide-inner">
            <div class="slide-copy">
              ${slide.step_number ? `<span class="step"><b>${escapeHtml(slide.step_number)}</b> ${escapeHtml(slide.step_label || "Step")}</span>` : `<span class="eyebrow"> ${String(index+1).padStart(2,"0")} / ${String(slides.length).padStart(2,"0")}</span>`}
              <h2>${escapeHtml(slide.heading || "Untitled slide")}</h2>
              <p>${escapeHtml(slide.body || "")}</p>
            </div>
            ${slide.image_url ? `<div class="slide-visual"><img src="${escapeHtml(slide.image_url)}" alt="${escapeHtml(slide.heading || "Tutorial illustration")}" loading="lazy"></div>` : `<div class="slide-visual empty">No image on this slide</div>`}
          </div>
          <div class="slide-footer"><span>${escapeHtml(tutorial.title)}</span><div class="controls"><button type="button" data-prev="${index}" ${index===0?"disabled":""}>← Back</button><button type="button" data-next="${index}">${index===slides.length-1?"Finish":"Next"} →</button></div></div>
        </section>`).join("")}
      <section class="end-card" id="slide-end"><div><span class="eyebrow">NEMAWASHI LUNA</span><h2>You're all set.</h2><p>You've reached the end of this tutorial.</p><div class="controls"><button type="button" id="restart-tutorial">Back to beginning ↑</button></div></div></section>`;
    document.title = tutorial.title + " · Nemawashi Luna";
    const sections = [...viewer.querySelectorAll(".intro,.slide,.end-card")];
    const progress = document.getElementById("progress-fill");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          const index = sections.indexOf(entry.target);
          progress.style.width = ((index + 1) / sections.length * 100) + "%";
        }
      });
    }, {threshold:0.35});
    sections.forEach(section => observer.observe(section));
    const go = target => target?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
    document.getElementById("begin-tutorial").addEventListener("click",()=>go(viewer.querySelector(".slide")));
    document.getElementById("restart-tutorial").addEventListener("click",()=>go(document.getElementById("slide-start")));
    viewer.querySelectorAll("[data-next]").forEach(button=>button.addEventListener("click",()=>{
      const index=Number(button.dataset.next);
      go(index===slides.length-1?document.getElementById("slide-end"):viewer.querySelectorAll(".slide")[index+1]);
    }));
    viewer.querySelectorAll("[data-prev]").forEach(button=>button.addEventListener("click",()=>{
      const index=Number(button.dataset.prev);
      go(index===0?document.getElementById("slide-start"):viewer.querySelectorAll(".slide")[index-1]);
    }));
  } catch (error) {
    state.textContent = error.message || "Unable to load this tutorial.";
  }
});