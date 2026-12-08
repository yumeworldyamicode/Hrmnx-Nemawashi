document.addEventListener("DOMContentLoaded", async () => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
  const slugify = (value) => String(value || "").toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const editor = $("#editor");
  const form = $("#tutorial-form");
  const slideList = $("#slide-editor-list");
  const errorBox = $("#form-error");
  let user = null;
  let tutorials = [];
  let editing = null;

  function setError(message = "") { errorBox.textContent = message; }

  function slideMarkup(data = {}, index = 0, total = 1) {
    const id = data.id || "";
    const imageUrl = data.image_url || "";
    const theme = data.theme || "clear";
    return `
      <article class="slide-editor" data-id="${escapeHtml(id)}" data-image-url="${escapeHtml(imageUrl)}" data-image-path="${escapeHtml(data.image_path || "")}" data-remove-image="false">
        <div class="slide-editor-head">
          <span class="slide-index">SLIDE <b>${String(index + 1).padStart(2, "0")}</b></span>
          <div class="slide-controls">
            <button type="button" data-move="up" aria-label="Move slide up" ${index === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>
            <button type="button" data-move="down" aria-label="Move slide down" ${index === total - 1 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m-6-6 6 6 6-6"/></svg></button>
            <button type="button" data-remove-slide>Remove</button>
          </div>
        </div>
        <div class="slide-fields">
          <label class="wide">Slide heading
            <input data-field="heading" maxlength="160" value="${escapeHtml(data.heading || "")}" placeholder="What is this slide about?">
          </label>
          <label class="wide">Slide text
            <textarea data-field="body" rows="4" maxlength="5000" placeholder="Explain the feature or describe what the reader should do…">${escapeHtml(data.body || "")}</textarea>
          </label>
          <div class="step-fields wide">
            <label>Step number (optional)
              <input data-field="step_number" type="number" min="1" max="99" value="${escapeHtml(data.step_number ?? "")}" placeholder="e.g. 1">
            </label>
            <label>Step label
              <input data-field="step_label" maxlength="40" value="${escapeHtml(data.step_label || "Step")}" placeholder="Step">
            </label>
          </div>
          <label>Slide appearance
            <select data-field="theme">
              <option value="clear" ${theme === "clear" ? "selected" : ""}>Clear theme</option>
              <option value="luna" ${theme === "luna" ? "selected" : ""}>Luna main theme</option>
            </select>
          </label>
          <label>Image position
            <select data-field="image_position">
              <option value="right" ${(data.image_position || "right") === "right" ? "selected" : ""}>Image on the right</option>
              <option value="left" ${data.image_position === "left" ? "selected" : ""}>Image on the left</option>
            </select>
          </label>
          <div class="image-controls wide">
            <label class="image-upload">Slide image (optional)
              <input data-field="image_file" type="file" accept="image/png,image/jpeg,image/webp,image/avif">
              <span class="image-note">JPG, PNG, WebP or AVIF · maximum 15 MB</span>
              <button type="button" class="remove-image" data-remove-image-button ${imageUrl ? "" : "hidden"}>Remove current image</button>
            </label>
            <img class="image-preview" src="${escapeHtml(imageUrl)}" alt="Slide image preview" ${imageUrl ? "" : "hidden"}>
          </div>
        </div>
      </article>`;
  }

  function refreshSlideNumbers() {
    const cards = $$(".slide-editor", slideList);
    cards.forEach((card, index) => {
      $(".slide-index b", card).textContent = String(index + 1).padStart(2, "0");
      $('[data-move="up"]', card).disabled = index === 0;
      $('[data-move="down"]', card).disabled = index === cards.length - 1;
    });
  }

  function addSlide(data = {}) {
    const count = $$(".slide-editor", slideList).length;
    slideList.insertAdjacentHTML("beforeend", slideMarkup(data, count, count + 1));
    refreshSlideNumbers();
  }

  function clearEditor() {
    form.reset();
    slideList.innerHTML = "";
    editing = null;
    $("#editor-title").textContent = "Create a tutorial";
    $("#tutorial-slug").disabled = false;
    delete $("#tutorial-slug").dataset.touched;
    $("#tutorial-service").value = "clear";
    $("#tutorial-status").value = "draft";
    setError("");
  }

  function openEditor(tutorial = null) {
    clearEditor();
    editing = tutorial;
    if (tutorial) {
      $("#editor-title").textContent = "Edit tutorial";
      $("#tutorial-title").value = tutorial.title || "";
      $("#tutorial-slug").value = tutorial.slug || "";
      $("#tutorial-slug").disabled = false;
      $("#tutorial-summary").value = tutorial.summary || "";
      $("#tutorial-service").value = tutorial.service_slug || "clear";
      $("#tutorial-status").value = tutorial.status || "draft";
      const orderedSlides = [...(tutorial.slides || [])].sort((a, b) => a.sort_order - b.sort_order);
      orderedSlides.forEach((slide) => addSlide(slide));
    } else {
      addSlide({ theme: "clear" });
    }
    editor.hidden = false;
    editor.scrollIntoView({ behavior: "smooth", block: "start" });
    $("#tutorial-title").focus({ preventScroll: true });
  }

  function renderTutorials() {
    $("#tutorial-count").textContent = `${tutorials.length} tutorial${tutorials.length === 1 ? "" : "s"}`;
    const grid = $("#tutorial-grid");
    if (!tutorials.length) {
      grid.innerHTML = '<div class="empty">No tutorials yet. Create your first Luna tutorial to get started.</div>';
      return;
    }
    grid.innerHTML = tutorials.map((tutorial) => {
      const serviceNames = { clear: "Clear", nemawashi: "Nemawashi", kiki: "KiKi", indesign: "InDesign Music", yuubin: "Yuubin" };
      return `
        <article class="tutorial-card">
          <div class="tutorial-card-top">
            <span class="service-tag">${escapeHtml(serviceNames[tutorial.service_slug] || tutorial.service_slug)}</span>
            <span class="status ${tutorial.status === "published" ? "published" : ""}">${tutorial.status === "published" ? "PUBLISHED" : "DRAFT"}</span>
          </div>
          <h3>${escapeHtml(tutorial.title)}</h3>
          <p>${escapeHtml(tutorial.summary || "No description added yet.")}</p>
          <div class="tutorial-meta">
            <span>${(tutorial.slides || []).length} slide${(tutorial.slides || []).length === 1 ? "" : "s"}</span>
            <div class="card-actions">
              ${tutorial.status === "published" ? `<a class="edit-button" href="https://luna.hrmnx.site/${encodeURIComponent(tutorial.service_slug || "clear")}/tutorial?slug=${encodeURIComponent(tutorial.slug)}" target="_blank" rel="noopener">View tutorial <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></a><button type="button" data-copy-link="${escapeHtml(tutorial.slug)}">Copy link</button>` : ""}
              <button class="edit-button" type="button" data-edit="${tutorial.id}">Edit</button>
              <button type="button" data-delete="${tutorial.id}">Delete</button>
            </div>
          </div>
        </article>`;
    }).join("");

    $$("[data-edit]", grid).forEach((button) => {
      button.addEventListener("click", () => openEditor(tutorials.find((item) => item.id === button.dataset.edit)));
    });
    $$("[data-delete]", grid).forEach((button) => {
      button.addEventListener("click", () => deleteTutorial(button.dataset.delete));
    });
    $$("[data-copy-link]", grid).forEach((button) => {
      button.addEventListener("click", async () => {
        const tutorial = tutorials.find((item) => item.slug === button.dataset.copyLink);
        const service = tutorial?.service_slug || "clear";
        const url = new URL(`/${encodeURIComponent(service)}/tutorial`, "https://luna.hrmnx.site");
        url.searchParams.set("slug", button.dataset.copyLink);
        try {
          await navigator.clipboard.writeText(url.href);
          button.textContent = "Copied!";
          setTimeout(() => { button.textContent = "Copy link"; }, 1800);
        } catch {
          window.prompt("Copy this tutorial link:", url.href);
        }
      });
    });
  }

  async function loadTutorials() {
    const { data, error } = await supabaseClient.from("nemawashi_luna_tutorials")
      .select("*, slides:nemawashi_luna_slides(*)")
      .order("updated_at", { ascending: false });
    if (error) throw error;
    tutorials = data || [];
    renderTutorials();
  }

  async function uploadImage(file, tutorialId) {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];
    if (!allowed.includes(file.type)) throw new Error("Slide images must be JPG, PNG, WebP or AVIF.");
    if (file.size > 15 * 1024 * 1024) throw new Error("Each slide image must be 15 MB or smaller.");
    const extension = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${user.id}/${tutorialId}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabaseClient.storage.from("nemawashi-luna-images")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    const { data } = supabaseClient.storage.from("nemawashi-luna-images").getPublicUrl(path);
    return { path, url: data.publicUrl };
  }

  async function saveTutorial(event) {
    event.preventDefault();
    setError("");
    const button = $("#save-tutorial");
    button.disabled = true;
    button.textContent = "Saving…";
    const uploadedPaths = [];
    const oldPathsToRemove = [];
    try {
      // Refresh and verify the Supabase session immediately before any write.
      // The workspace can remain visually signed in after its access token expires;
      // without a current bearer token Postgres sees auth.uid() as null.
      const { data: refreshedAuth, error: refreshError } = await supabaseClient.auth.refreshSession();
      if (refreshError) throw new Error("Your Nemawashi session could not be refreshed. Please copy your tutorial text, sign in again, and retry.");
      if (!refreshedAuth?.session?.access_token || !refreshedAuth?.user?.id) {
        throw new Error("Your Nemawashi session has expired. Please copy your tutorial text, sign in again, and retry.");
      }
      user = refreshedAuth.user;

      const { data: verifiedAuth, error: verifyError } = await supabaseClient.auth.getUser(refreshedAuth.session.access_token);
      if (verifyError || !verifiedAuth?.user?.id || verifiedAuth.user.id !== user.id) {
        throw new Error("Supabase could not verify your active account. Please copy your tutorial text, sign in again, and retry.");
      }

      const title = $("#tutorial-title").value.trim();
      const slug = slugify($("#tutorial-slug").value || title);
      const slideCards = $$(".slide-editor", slideList);
      if (title.length < 2) throw new Error("Add a tutorial title.");
      if (!slug) throw new Error("Add a valid tutorial URL slug.");
      if (!slideCards.length) throw new Error("Add at least one slide.");

      const tutorialPayload = {
        title, slug,
        summary: $("#tutorial-summary").value.trim(),
        service_slug: $("#tutorial-service").value,
        status: $("#tutorial-status").value,
        updated_at: new Date().toISOString()
      };

      let tutorialId = editing?.id;
      if (editing) {
        const { error } = await supabaseClient.from("nemawashi_luna_tutorials")
          .update(tutorialPayload).eq("id", tutorialId);
        if (error) throw error;
      } else {
        const { data, error } = await supabaseClient.from("nemawashi_luna_tutorials")
          .insert({ ...tutorialPayload, created_by: user.id }).select("id").single();
        if (error) throw error;
        tutorialId = data.id;
      }

      const retainedIds = [];
      for (let index = 0; index < slideCards.length; index++) {
        const card = slideCards[index];
        const slideId = card.dataset.id || null;
        const oldImagePath = card.dataset.imagePath || null;
        let imageUrl = card.dataset.imageUrl || null;
        let imagePath = oldImagePath;
        const file = $('[data-field="image_file"]', card).files[0];
        const removeImage = card.dataset.removeImage === "true";

        if (file) {
          const uploaded = await uploadImage(file, tutorialId);
          uploadedPaths.push(uploaded.path);
          imageUrl = uploaded.url;
          imagePath = uploaded.path;
          if (oldImagePath) oldPathsToRemove.push(oldImagePath);
        } else if (removeImage) {
          imageUrl = null;
          imagePath = null;
          if (oldImagePath) oldPathsToRemove.push(oldImagePath);
        }

        const stepValue = $('[data-field="step_number"]', card).value.trim();
        const row = {
          tutorial_id: tutorialId,
          sort_order: index,
          heading: $('[data-field="heading"]', card).value.trim(),
          body: $('[data-field="body"]', card).value.trim(),
          step_number: stepValue ? Number(stepValue) : null,
          step_label: $('[data-field="step_label"]', card).value.trim() || "Step",
          image_url: imageUrl,
          image_path: imagePath,
          image_position: $('[data-field="image_position"]', card).value,
          theme: $('[data-field="theme"]', card).value,
          updated_at: new Date().toISOString()
        };
        if (slideId) {
          const { error } = await supabaseClient.from("nemawashi_luna_slides")
            .update(row).eq("id", slideId).eq("tutorial_id", tutorialId);
          if (error) throw error;
          retainedIds.push(slideId);
        } else {
          const { data, error } = await supabaseClient.from("nemawashi_luna_slides")
            .insert(row).select("id").single();
          if (error) throw error;
          retainedIds.push(data.id);
        }
      }

      const previousSlides = editing?.slides || [];
      for (const previous of previousSlides) {
        if (!retainedIds.includes(previous.id)) {
          const { error } = await supabaseClient.from("nemawashi_luna_slides")
            .delete().eq("id", previous.id).eq("tutorial_id", tutorialId);
          if (error) throw error;
          if (previous.image_path) oldPathsToRemove.push(previous.image_path);
        }
      }

      if (oldPathsToRemove.length) {
        await supabaseClient.storage.from("nemawashi-luna-images").remove([...new Set(oldPathsToRemove)]);
      }
      uploadedPaths.length = 0;
      editor.hidden = true;
      clearEditor();
      await loadTutorials();
      $("#workspace").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      if (uploadedPaths.length) await supabaseClient.storage.from("nemawashi-luna-images").remove(uploadedPaths);
      setError(error.message || "Unable to save this tutorial. Please try again.");
    } finally {
      button.disabled = false;
      button.textContent = "Save tutorial";
    }
  }

  async function deleteTutorial(id) {
    const tutorial = tutorials.find((item) => item.id === id);
    if (!tutorial || !window.confirm(`Delete “${tutorial.title}” and all its slides?`)) return;
    try {
      const paths = (tutorial.slides || []).map((slide) => slide.image_path).filter(Boolean);
      const { error } = await supabaseClient.from("nemawashi_luna_tutorials").delete().eq("id", id);
      if (error) throw error;
      if (paths.length) await supabaseClient.storage.from("nemawashi-luna-images").remove(paths);
      await loadTutorials();
    } catch (error) {
      window.alert(error.message || "Unable to delete this tutorial.");
    }
  }

  $("#new-tutorial").addEventListener("click", () => openEditor());
  $("#add-slide").addEventListener("click", () => addSlide({ theme: $("#tutorial-service").value === "clear" ? "clear" : "luna" }));
  $("#close-editor").addEventListener("click", () => { editor.hidden = true; clearEditor(); });
  $("#cancel-edit").addEventListener("click", () => { editor.hidden = true; clearEditor(); });
  $("#tutorial-title").addEventListener("input", () => {
    if (!editing && !$("#tutorial-slug").dataset.touched) $("#tutorial-slug").value = slugify($("#tutorial-title").value);
  });
  $("#tutorial-slug").addEventListener("input", () => { $("#tutorial-slug").dataset.touched = "true"; });

  slideList.addEventListener("click", (event) => {
    const card = event.target.closest(".slide-editor");
    if (!card) return;
    if (event.target.closest("[data-remove-slide]")) {
      card.remove();
      refreshSlideNumbers();
    } else if (event.target.closest("[data-move]")) {
      const direction = event.target.closest("[data-move]").dataset.move;
      if (direction === "up" && card.previousElementSibling) slideList.insertBefore(card, card.previousElementSibling);
      if (direction === "down" && card.nextElementSibling) slideList.insertBefore(card.nextElementSibling, card);
      refreshSlideNumbers();
    } else if (event.target.closest("[data-remove-image-button]")) {
      event.preventDefault();
      event.stopPropagation();
      card.dataset.removeImage = "true";
      card.dataset.imageUrl = "";
      const preview = $(".image-preview", card);
      preview.hidden = true;
      preview.removeAttribute("src");
      event.target.closest("[data-remove-image-button]").hidden = true;
      $('[data-field="image_file"]', card).value = "";
    }
  });

  slideList.addEventListener("change", (event) => {
    if (event.target.matches('[data-field="image_file"]')) {
      const card = event.target.closest(".slide-editor");
      const file = event.target.files[0];
      if (!file) return;
      if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
        event.target.value = "";
        setError("Choose a JPG, PNG, WebP or AVIF image.");
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        event.target.value = "";
        setError("Each slide image must be 15 MB or smaller.");
        return;
      }
      setError("");
      card.dataset.removeImage = "false";
      const preview = $(".image-preview", card);
      preview.src = URL.createObjectURL(file);
      preview.hidden = false;
      $("[data-remove-image-button]", card).hidden = false;
    }
  });

  form.addEventListener("submit", saveTutorial);
  $("#tutorial-service").addEventListener("change", () => {
    // New slides inherit the service's visual identity; existing slides keep
    // their individually selected theme.
  });

  try {
    const { data: authData, error: authError } = await supabaseClient.auth.getUser();
    if (authError) throw authError;
    user = authData.user;
    if (!user) {
      window.location.replace("../login.html?next=" + encodeURIComponent("/luna/"));
      return;
    }
    const { data: profile, error: profileError } = await supabaseClient.from("profiles")
      .select("is_staff").eq("id", user.id).single();
    if (profileError) throw profileError;
    if (!profile?.is_staff) {
      $("#tutorial-grid").innerHTML = '<div class="empty">Nemawashi Luna tutorial editing is available to staff accounts only.</div>';
      $("#tutorial-count").textContent = "Staff access required";
      $("#new-tutorial").disabled = true;
      $("#new-tutorial").title = "Staff access required";
      $("#account-status").textContent = "Signed in";
      $("#login-link").textContent = "Dashboard";
      $("#login-link").href = "../dashboard.html";
      return;
    }
    $("#account-status").textContent = user.email || "Signed in";
    $("#login-link").textContent = "Dashboard";
    $("#login-link").href = "../dashboard.html";
    await loadTutorials();
  } catch (error) {
    console.error("Nemawashi Luna:", error);
    $("#tutorial-grid").innerHTML = `<div class="empty">Luna could not load your workspace. ${escapeHtml(error.message || "Please try again.")}</div>`;
    $("#tutorial-count").textContent = "Unable to load";
  }
});