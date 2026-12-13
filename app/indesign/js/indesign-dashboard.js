(function () {
    "use strict";
    const content = document.getElementById("dashboard-content");
    const title = document.getElementById("page-title");
    const toast = document.getElementById("toast");
    let employee = null;
    let projects = [];
    let activeProject = null;
    const table = "indesign_projects";
    const typeLabels = { moodboard: "Moodboard", board: "Regular board", brainstorm: "Brainstorm", choreography: "Choreography" };

    function notify(message) {
        toast.textContent = message;
        toast.classList.add("visible");
        window.setTimeout(() => toast.classList.remove("visible"), 2600);
    }
    function showLoading(titleText, detailText) {
        let overlay=document.getElementById("indesign-loading-overlay");
        if(!overlay){
            overlay=document.createElement("div");
            overlay.id="indesign-loading-overlay";
            overlay.className="indesign-loading-overlay";
            overlay.setAttribute("role","status");
            overlay.setAttribute("aria-live","polite");
            overlay.setAttribute("aria-modal","true");
            overlay.innerHTML='<div class="indesign-loading-card"><span class="indesign-loading-spinner" aria-hidden="true"></span><strong class="indesign-loading-title"></strong><p class="indesign-loading-detail"></p><span class="indesign-loading-note">Please keep this window open</span></div>';
            document.body.appendChild(overlay);
            overlay.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();});
        }
        overlay.querySelector(".indesign-loading-title").textContent=titleText||"Loading";
        overlay.querySelector(".indesign-loading-detail").textContent=detailText||"Please wait while indesign finishes this step.";
        document.body.classList.add("indesign-loading-active");
        return overlay;
    }
    function hideLoading(){
        document.getElementById("indesign-loading-overlay")?.remove();
        document.body.classList.remove("indesign-loading-active");
    }
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    }
    function showDialog(options = {}) {
        return new Promise(resolve => {
            const kind = options.kind || "prompt";
            const isConfirm = kind === "confirm";
            const isSelect = kind === "select";
            const isTextarea = kind === "textarea";
            const value = options.value ?? "";
            const overlay = document.createElement("div");
            overlay.className = "indesign-dialog-overlay";
            overlay.innerHTML = '<section class="indesign-dialog" role="dialog" aria-modal="true" aria-labelledby="indesign-dialog-title">' +
              '<div class="indesign-dialog-top"><span class="indesign-dialog-mark">indesign<span>.</span></span><button type="button" class="indesign-dialog-close" data-dialog-cancel aria-label="Close">${window.HrmnxIcons.svg("close")}</button></div>' +
              '<h2 id="indesign-dialog-title">' + escapeHTML(options.title || "A quick question") + '</h2>' +
              (options.message ? '<p class="indesign-dialog-message">' + escapeHTML(options.message) + '</p>' : '') +
              (isConfirm ? '' : (isSelect ? '<label class="indesign-dialog-label">' + escapeHTML(options.label || "Choose an option") + '<select class="indesign-dialog-input" id="indesign-dialog-value">' + (options.options || []).map(o => '<option value="' + escapeHTML(o.value) + '"' + (o.value === value ? " selected" : "") + '>' + escapeHTML(o.label) + '</option>').join("") + '</select></label>' : '<label class="indesign-dialog-label">' + escapeHTML(options.label || "Your answer") + (isTextarea ? '<textarea class="indesign-dialog-input" id="indesign-dialog-value" rows="4" placeholder="' + escapeHTML(options.placeholder || "") + '">' + escapeHTML(value) + '</textarea>' : '<input class="indesign-dialog-input" id="indesign-dialog-value" type="' + escapeHTML(options.inputType || "text") + '" value="' + escapeHTML(value) + '" placeholder="' + escapeHTML(options.placeholder || "") + '" autocomplete="off">') + '</label>')) +
              '<div class="indesign-dialog-actions"><button type="button" class="indesign-dialog-cancel" data-dialog-cancel>' + escapeHTML(options.cancelLabel || "Cancel") + '</button><button type="button" class="indesign-dialog-submit">' + escapeHTML(options.confirmLabel || (isConfirm ? "Continue" : "Save")) + '</button></div></section>';
            const finish = result => { overlay.classList.remove("visible"); window.setTimeout(() => overlay.remove(), 180); document.removeEventListener("keydown", onKey); resolve(result); };
            const submit = () => { const field = overlay.querySelector("#indesign-dialog-value"); finish(isConfirm ? true : field ? field.value : ""); };
            const onKey = event => { if (event.key === "Escape") finish(isConfirm ? false : null); if (event.key === "Enter" && !isTextarea && !isConfirm) { event.preventDefault(); submit(); } };
            overlay.addEventListener("click", event => { if (event.target === overlay || event.target.closest("[data-dialog-cancel]")) finish(isConfirm ? false : null); if (event.target.closest(".indesign-dialog-submit")) submit(); });
            document.addEventListener("keydown", onKey);
            document.body.appendChild(overlay);
            requestAnimationFrame(() => { overlay.classList.add("visible"); overlay.querySelector("#indesign-dialog-value")?.focus(); });
        });
    }
    const ask = (title, value = "", placeholder = "") => showDialog({ title, value, placeholder, label: " " });
    const confirmAction = (title, message, confirmLabel = "Continue") => showDialog({ kind: "confirm", title, message, confirmLabel });

    function displayName() {
        return employee?.profile?.display_name || employee?.profile?.username ||
            employee?.user?.email?.split("@")[0] || "Your account";
    }
    function setIdentity() {
        const name = displayName(), avatarUrl = employee?.profile?.avatar_url;
        document.getElementById("sidebar-name").textContent = name;
        ["sidebar-avatar", "header-avatar"].forEach(id => {
            const node = document.getElementById(id);
            if (avatarUrl) {
                node.textContent = "";
                node.style.backgroundImage = "url('" + avatarUrl.replace(/'/g, "%27") + "')";
                node.style.backgroundSize = "cover"; node.style.backgroundPosition = "center";
            } else node.textContent = name.charAt(0).toUpperCase();
        });
    }
    async function loadProjects() {
        const { data, error } = await window.supabaseClient.from(table)
            .select("id, owner_id, name, type, description, content, created_at, updated_at")
            .order("updated_at", { ascending: false });
        if (error) throw error;
        projects = data || [];
        return projects;
    }
    function projectCards(items) {
        if (!items.length) return '<div class="empty-state"><span>＋</span><strong>No projects yet.</strong><p>Create your first project to get started.</p></div>';
        return '<div class="indesign-project-grid">' + items.map(p => `
            <article class="indesign-project-card">
              <button class="project-open" data-open-project="${escapeHTML(p.id)}">
                <span class="project-kind">${escapeHTML(typeLabels[p.type] || "Project")}</span>
                <strong>${escapeHTML(p.name)}</strong>
                <small>Updated ${new Date(p.updated_at || p.created_at).toLocaleDateString()}</small>
              </button>
              <div class="project-actions">
                <button data-rename-project="${escapeHTML(p.id)}" aria-label="Rename ${escapeHTML(p.name)}">Rename</button>
                <button data-export-project="${escapeHTML(p.id)}">Export .in</button>
                <button data-delete-project="${escapeHTML(p.id)}">Delete</button>
              </div>
            </article>`).join("") + "</div>";
    }
    function renderHome() {
        title.textContent = "Home";
        const recent = projects.slice(0, 3);
        content.innerHTML = `
          <div class="welcome-row"><div><p class="eyebrow">YOUR CREATIVE WORKSPACE</p><h2>Make room<br>for new ideas.</h2><p class="muted">Start something new or continue where you left off.</p></div><button class="button button-dark" id="create-project-button">${window.HrmnxIcons.svg("plus")} Create project</button></div>
          <div class="section-heading"><h3>Start creating</h3><span>CHOOSE A PROJECT TYPE</span></div>
          <div class="project-types">
            <button class="type-card" data-create="moodboard"><span class="type-number">01</span><span class="type-symbol">${window.HrmnxIcons.svg("grid")}</span><strong>Moodboard</strong><small>Collect references and connect ideas.</small><span class="type-arrow">${window.HrmnxIcons.svg("arrow")}</span></button>
            <button class="type-card" data-create="board"><span class="type-number">02</span><span class="type-symbol">${window.HrmnxIcons.svg("board")}</span><strong>Regular board</strong><small>Design freely on a flexible canvas.</small><span class="type-arrow">${window.HrmnxIcons.svg("arrow")}</span></button>
            <button class="type-card" data-create="brainstorm"><span class="type-number">03</span><span class="type-symbol">${window.HrmnxIcons.svg("sparkles")}</span><strong>Brainstorm</strong><small>Develop music or comeback concepts.</small><span class="type-arrow">${window.HrmnxIcons.svg("arrow")}</span></button>\n            <button class="type-card choreo-type-card" data-create="choreography"><span class="type-number">04</span><span class="type-symbol">${window.HrmnxIcons.svg("users")}</span><strong>Choreography</strong><small>Stage performers and create dance formations.</small><span class="type-arrow">${window.HrmnxIcons.svg("arrow")}</span></button>
          </div>
          <div class="section-heading recent-heading"><h3>Recent projects</h3><button class="text-button" data-view="projects">View all ${window.HrmnxIcons.svg("external-link")}</button></div>
          ${projectCards(recent)}`;
    }
    function renderProjects() {
        title.textContent = "Projects";
        content.innerHTML = `
          <div class="welcome-row"><div><p class="eyebrow">YOUR WORK</p><h2>All projects.</h2><p class="muted">Your creative projects, saved to your employee account.</p></div>
          <div class="project-toolbar"><button class="button button-dark" id="create-project-button">${window.HrmnxIcons.svg("plus")} Create project</button><button class="button button-outline" id="import-project-button">Import .in</button><input id="import-project-file" type="file" accept=".in,.json,application/json" hidden></div></div>
          <div class="section-heading"><h3>All projects</h3><span>${projects.length} TOTAL</span></div>
          ${projectCards(projects)}`;
    }
    async function loadPublications(){const {data,error}=await window.supabaseClient.from("indesign_dems").select("id,slug,title,artist,description,visibility,theme,project_id,created_at,updated_at").eq("owner_id",employee.user.id).order("created_at",{ascending:false});if(error)throw error;return data||[];}
    async function renderRecentPublications(){title.textContent="Recent publications";content.innerHTML='<p class="eyebrow">YOUR MUSIC RELEASES</p><h2 style="font-size:clamp(38px,7vw,56px);letter-spacing:-3px">Recent publications.</h2><p class="muted">Every DEM you publish is kept here, linked to its brainstorm.</p><div class="empty-state"><span>…</span><strong>Loading publications</strong></div>';try{const rows=await loadPublications();content.innerHTML='<div class="welcome-row"><div><p class="eyebrow">YOUR MUSIC RELEASES</p><h2>Recent publications.</h2><p class="muted">Your published DEMs, all in one place.</p></div></div>'+(rows.length?'<div class="indesign-publication-list">'+rows.map(p=>'<article class="indesign-publication-card"><div class="indesign-publication-art">in.</div><div class="indesign-publication-copy"><strong>'+escapeHTML(p.title)+'</strong><span>'+escapeHTML(p.artist)+'</span><small>'+escapeHTML(p.visibility==="public"?"PUBLIC":"UNLISTED · LINK ONLY")+' · '+new Date(p.created_at).toLocaleDateString()+'</small></div><div class="indesign-publication-actions"><a class="button button-outline" href="dem.html?id='+encodeURIComponent(p.slug)+'" target="_blank" rel="noopener">View DEM '+window.HrmnxIcons.svg("external-link")+'</a><button class="button button-outline" data-edit-publication="'+escapeHTML(p.id)+'">DEM settings</button><button class="button button-outline" data-delete-publication="'+escapeHTML(p.id)+'">Delete DEM</button></div></article>').join("")+'</div>':'<div class="empty-state"><span>♫</span><strong>No publications yet.</strong><p>Create a .dem from a Music Brainstorm and it will appear here.</p></div>');}catch(error){console.error(error);content.innerHTML='<div class="empty-state"><strong>Could not load publications.</strong><p>'+escapeHTML(error.message||"Run the Stage 1 database migration first.")+'</p></div>';}}
    async function deletePublication(id){const {data:p,error}=await window.supabaseClient.from("indesign_dems").select("id,slug,package_path,cover_path,title").eq("id",id).eq("owner_id",employee.user.id).single();if(error||!p){notify("Could not find this DEM.");return;}if(!(await confirmAction("Delete DEM?","“"+p.title+"” and its stored package/artwork will be permanently deleted.","Delete DEM")))return;const {error:dbError}=await window.supabaseClient.from("indesign_dems").delete().eq("id",id).eq("owner_id",employee.user.id);if(dbError){notify("Could not delete DEM: "+dbError.message);return;}const paths=[p.package_path].filter(Boolean);if(paths.length)await window.supabaseClient.storage.from("indesign-dems").remove(paths);if(p.cover_path)await window.supabaseClient.storage.from("in-music-artwork").remove([p.cover_path]);notify("DEM deleted.");renderRecentPublications();}
    async function editPublication(id){const {data:p,error}=await window.supabaseClient.from("indesign_dems").select("*").eq("id",id).eq("owner_id",employee.user.id).single();if(error||!p){notify("Could not open DEM settings.");return;}const visibility=await showDialog({kind:"select",title:"Publication visibility",message:"Public DEMs can appear in in. music. Unlisted DEMs are only accessible to people with the unique link.",value:p.visibility||"public",options:[{value:"public",label:"Public - discoverable"},{value:"unlisted",label:"Unlisted - link only"}]});if(!visibility)return;const theme=await showDialog({kind:"select",title:"DEM appearance",message:"Choose the player background.",value:p.theme||"blur",options:[{value:"blur",label:"Blurred album artwork"},{value:"light",label:"White background"},{value:"dark",label:"Dark background"}]});if(!theme)return;const description=await showDialog({kind:"textarea",title:"Publication description",value:p.description||"",placeholder:"Describe this DEM…",confirmLabel:"Save settings"});if(description===null)return;const {error:updateError}=await window.supabaseClient.from("indesign_dems").update({visibility,is_public:visibility==="public",theme,description,updated_at:new Date().toISOString()}).eq("id",id).eq("owner_id",employee.user.id);if(updateError){notify(updateError.message||"Could not save DEM settings.");return;}notify("DEM settings saved.");renderRecentPublications();}
    async function renderHomeArtistManager(){
        title.textContent="Home artist releases";
        const allowed=String(employee?.user?.email||"").toLowerCase()==="mollyatkashi@gmail.com";
        if(!allowed){content.innerHTML='<div class="empty-state"><strong>Restricted</strong><span>Only Cinnasugar can create or manage Hrmnx home artist Songs and Albums.</span></div>';return;}
        content.innerHTML='<div class="welcome-row"><div><p class="eyebrow">HRMNX HOME ARTISTS</p><h2>Albums & songs.</h2><p class="muted">Create release entries and generate song listings without lyric syncing.</p></div></div><form id="home-release-form" class="indesign-release-manager-form"><label>Home artist<select name="artist" required></select></label><label>Release title<input name="title" maxlength="160" required></label><label>Type<select name="type"><option value="single">Single</option><option value="ep">EP</option><option value="album">Album</option></select></label><label>Release date & time<input name="date" type="datetime-local" required></label><label>Cover image URL<input name="cover" type="url" placeholder="Optional"></label><label>Track titles - one per line<textarea name="songs" rows="5" placeholder="Song 1&#10;Song 2"></textarea><small>Song entries are generated without synced lyrics.</small></label><button class="button button-dark" type="submit">Create album / release</button></form><section class="indesign-release-manager-list" id="home-release-manager-list"><p class="muted">Loading existing releases…</p></section>';
        const form=content.querySelector("#home-release-form");
        const {data:artists,error}=await window.supabaseClient.from("artists").select("id,name").eq("is_in_home_artist",true).eq("in_home_is_active",true).order("name");
        if(error){notify("Could not load home artists.");return;}
        form.elements.artist.innerHTML=(artists||[]).map(a=>'<option value="'+escapeHTML(a.id)+'">'+escapeHTML(a.name)+'</option>').join("");
        const load=async()=>{const [{data:legacy,error:le},{data:oco,error:oe}]=await Promise.all([window.supabaseClient.from("in_music_home_releases").select("id,title,release_type,release_date,artist_id").order("release_date",{ascending:false}),window.supabaseClient.from("oco_releases").select("id,title,release_type,release_date,artist_id").eq("status","distributed").order("distributed_at",{ascending:false})]);if(le)throw le;if(oe)throw oe;const all=[...(legacy||[]).map(r=>({...r,source:"IN DESIGN"})),...(oco||[]).map(r=>({...r,source:"OCO · DISTRIBUTED"}))];content.querySelector("#home-release-manager-list").innerHTML='<h3>Existing releases</h3>'+((all).map(r=>'<article><strong>'+escapeHTML(r.title)+'</strong><span>'+escapeHTML(artists.find(a=>a.id===r.artist_id)?.name||"Artist")+' · '+escapeHTML((r.release_type||"release").toUpperCase())+' · '+(r.release_date?new Date(r.release_date).toLocaleDateString():"Date not set")+' · '+escapeHTML(r.source)+'</span></article>').join("")||'<p class="muted">No releases yet.</p>');}
        await load();
        form.addEventListener("submit",async e=>{e.preventDefault();const fd=new FormData(form),artistId=fd.get("artist"),titleValue=String(fd.get("title")||"").trim(),dateValue=new Date(String(fd.get("date"))).toISOString(),cover=String(fd.get("cover")||"").trim(),tracks=String(fd.get("songs")||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const {data:release,error:re}=await window.supabaseClient.from("in_music_home_releases").insert({artist_id:artistId,title:titleValue,release_type:String(fd.get("type")),release_date:dateValue,cover_url:cover||null,created_by:employee.user.id}).select("id").single();if(re){console.error(re);notify("Release could not be saved. Check the SQL migration.");return;}if(tracks.length){const rows=tracks.map(track=>({artist_id:artistId,release_id:release.id,title:track,synced_lyrics:[]}));const {error:se}=await window.supabaseClient.from("in_music_home_songs").insert(rows);if(se){console.error(se);notify("Release saved, but tracklist creation failed.");}}form.reset();await load();notify("Home artist release created.");});
    }
    function renderDemSettings(){
        title.textContent="DEM settings";
        const current=localStorage.getItem("indesign-default-dem-theme")||"blur";
        content.innerHTML='<p class="eyebrow">PUBLICATION PREFERENCES</p><h2 style="font-size:clamp(38px,7vw,56px);letter-spacing:-3px">DEM settings.</h2><p class="muted">Choose the default appearance for new DEM publications. You can still customise the appearance and visibility of each DEM separately from Recent publications.</p><div style="max-width:620px;margin-top:32px"><div class="section-heading"><h3>Default player appearance</h3></div><div class="dem-theme-options"><button class="dem-theme-option '+(current==="blur"?"active":"")+'" data-default-dem-theme="blur"><span class="dem-theme-swatch dem-theme-blur"></span><strong>Blurred artwork</strong><small>Soft album-cover colours</small></button><button class="dem-theme-option '+(current==="light"?"active":"")+'" data-default-dem-theme="light"><span class="dem-theme-swatch dem-theme-light"></span><strong>White</strong><small>Clean, light player</small></button><button class="dem-theme-option '+(current==="dark"?"active":"")+'" data-default-dem-theme="dark"><span class="dem-theme-swatch dem-theme-dark"></span><strong>Dark</strong><small>Dark player</small></button></div><p class="muted" style="margin-top:18px;font-size:12px">These are defaults only. Existing publications keep their individual settings.</p></div>';
    }
    function renderMessages() {
        title.textContent = "Messages";
        if (window.indesignMessages) { window.indesignMessages.render(content); return; }
        content.innerHTML = '<div class="empty-state"><strong>Messages could not be loaded.</strong><p>Refresh the page and try again.</p></div>';
    }

    function renderAccount() {
        title.textContent = "Account";
        const theme = document.body.classList.contains("dark-theme") ? "dark" : "light";
        content.innerHTML = `<p class="eyebrow">PERSONAL SETTINGS</p><h2 style="font-size:48px;letter-spacing:-3px">Your account.</h2><div style="max-width:560px;margin-top:35px;border-top:1px solid var(--line);padding-top:24px"><p><strong>${escapeHTML(displayName())}</strong></p><p class="muted">${escapeHTML(employee.user.email || "")}</p><div class="section-heading"><h3>Appearance</h3></div><label style="font-size:13px;font-weight:700">App theme</label><div style="display:flex;gap:10px;margin-top:12px"><button class="button ${theme === "light" ? "button-dark" : "button-outline"}" data-theme="light">Light</button><button class="button ${theme === "dark" ? "button-dark" : "button-outline"}" data-theme="dark">Dark</button></div><div class="section-heading"><h3>Session</h3></div><button class="button button-dark" id="sign-out-button">Sign out</button></div>`;
    }
    function boardElements() {
        return Array.isArray(activeProject?.content?.elements) ? activeProject.content.elements : [];
    }
    function boardElementHTML(item, index) {
        const style = "left:" + Number(item.x || 0) + "px;top:" + Number(item.y || 0) + "px;color:" + escapeHTML(item.color || "#111111") + ";";
        const selected = selectedBoardElement === index ? " selected" : "";
        if (item.kind === "shape") return '<div class="board-object board-shape' + selected + '" data-board-element="' + index + '" style="' + style + 'background:' + escapeHTML(item.color || "#748fe8") + '"></div>';
        if (item.kind === "image") return '<div class="board-object board-image' + selected + '" data-board-element="' + index + '" style="' + style + '"><img src="' + escapeHTML(item.src || "") + '" alt="' + escapeHTML(item.label || "Board image") + '"><span>' + escapeHTML(item.label || "Image") + '</span></div>';
        return '<div class="board-object board-text' + selected + '" data-board-element="' + index + '" style="' + style + '">' + escapeHTML(item.text || "Double-click to edit") + '</div>';
    }
    let selectedBoardElement = null;
    let boardDrag = null;
    function redrawBoard() {
        const stage = document.getElementById("board-stage");
        const layers = document.getElementById("board-layers");
        if (!stage || !layers) return;
        stage.innerHTML = boardElements().map(boardElementHTML).join("");
        layers.innerHTML = boardElements().map((item, i) =>
            '<button class="board-layer' + (selectedBoardElement === i ? " active" : "") + '" data-select-board-element="' + i + '"><span>' +
            escapeHTML(item.kind === "shape" ? "▰ Shape" : item.kind === "image" ? "▧ " + (item.label || "Image") : "T " + (item.text || "Text").slice(0, 24)) +
            '</span><small>' + (i + 1) + '</small></button>'
        ).join("") || '<p class="muted board-no-layers">Your layers will appear here.</p>';
        const status = document.getElementById("board-status");
        if (status) status.textContent = boardElements().length + " OBJECTS";
    }
    function bindBoardInteractions() {
        const stage = document.getElementById("board-stage");
        if (!stage) return;
        stage.addEventListener("pointerdown", event => {
            const object = event.target.closest("[data-board-element]");
            if (!object) { selectedBoardElement = null; redrawBoard(); return; }
            const index = Number(object.dataset.boardElement);
            selectedBoardElement = index;
            const item = boardElements()[index];
            const rect = stage.getBoundingClientRect();
            boardDrag = { index, pointerX: event.clientX, pointerY: event.clientY, x: Number(item.x || 0), y: Number(item.y || 0) };
            object.setPointerCapture?.(event.pointerId);
            stage.querySelectorAll(".board-object").forEach(node => node.classList.toggle("selected", node === object));
            document.querySelectorAll(".board-layer").forEach((node, layerIndex) => node.classList.toggle("active", layerIndex === index));
            event.preventDefault();
        });
        stage.addEventListener("pointermove", event => {
            if (!boardDrag) return;
            const item = boardElements()[boardDrag.index];
            if (!item) return;
            item.x = Math.max(0, Math.round(boardDrag.x + event.clientX - boardDrag.pointerX));
            item.y = Math.max(0, Math.round(boardDrag.y + event.clientY - boardDrag.pointerY));
            const object = stage.querySelector('[data-board-element="' + boardDrag.index + '"]');
            if (object) { object.style.left = item.x + "px"; object.style.top = item.y + "px"; }
        });
        const stopDrag = () => { if (boardDrag) { boardDrag = null; redrawBoard(); } };
        stage.addEventListener("pointerup", stopDrag);
        stage.addEventListener("pointercancel", stopDrag);
        stage.addEventListener("dblclick", async event => {
            const object = event.target.closest(".board-text");
            if (!object) return;
            const item = boardElements()[Number(object.dataset.boardElement)];
            const value = await ask("Edit text", item.text || "");
            if (value !== null) { item.text = value; redrawBoard(); }
        });
    }
    let selectedMoodRefs = [];
    let selectedMoodObject = null;
    let moodViewport = { x: 0, y: 0, zoom: 1 };
    let moodPointer = null;
    function moodboardData() {
        if (!activeProject.content || typeof activeProject.content !== "object") activeProject.content = {};
        const data = activeProject.content;
        if (!Array.isArray(data.references)) data.references = [];
        if (!Array.isArray(data.connections)) data.connections = [];
        if (!Array.isArray(data.palette)) data.palette = [];
        if (!Array.isArray(data.notes)) data.notes = [];
        if (typeof data.purpose !== "string") data.purpose = "";
        data.references.forEach((item, i) => {
            if (!Number.isFinite(Number(item.x))) item.x = 90 + (i % 3) * 290;
            if (!Number.isFinite(Number(item.y))) item.y = 90 + Math.floor(i / 3) * 280;
        });
        data.notes.forEach((item, i) => {
            if (!Number.isFinite(Number(item.x))) item.x = 120 + i * 36;
            if (!Number.isFinite(Number(item.y))) item.y = 420 + i * 36;
        });
        data.palette.forEach((item, i) => {
            if (typeof item === "string") data.palette[i] = { color: item, x: 110 + i * 110, y: 760 };
            else {
                if (!Number.isFinite(Number(item.x))) item.x = 110 + i * 110;
                if (!Number.isFinite(Number(item.y))) item.y = 760;
            }
        });
        return data;
    }
    function moodObjectList() {
        const d = moodboardData();
        return [
            ...d.references.map((item, index) => ({ type: "reference", index, item })),
            ...d.notes.map((item, index) => ({ type: "note", index, item })),
            ...d.palette.map((item, index) => ({ type: "color", index, item }))
        ];
    }
    function moodObjectHTML(entry) {
        const { type, index, item } = entry;
        const selected = selectedMoodObject && selectedMoodObject.type === type && selectedMoodObject.index === index;
        const common = 'class="mood-canvas-object mood-object-' + type + (selected ? ' selected' : '') + '" data-mood-object="' + type + ':' + index + '" style="left:' + Number(item.x || 0) + 'px;top:' + Number(item.y || 0) + 'px"';
        if (type === "reference") return '<article ' + common + '><img src="' + escapeHTML(item.src) + '" alt="' + escapeHTML(item.title || "Moodboard reference") + '" draggable="false"><div class="mood-object-copy"><strong>' + escapeHTML(item.title || "Untitled reference") + '</strong><p>' + escapeHTML(item.notes || "") + '</p></div><button class="mood-object-edit" data-edit-mood-ref="' + index + '" title="Edit reference">···</button></article>';
        if (type === "note") return '<article ' + common + '><div class="mood-note-grip">NOTE</div><div class="mood-note-text">' + escapeHTML(item.text || "New note") + '</div><button class="mood-object-edit" data-edit-mood-note="' + index + '" title="Edit note">···</button></article>';
        return '<article ' + common + '><div class="mood-color-swatch" style="background:' + escapeHTML(item.color || "#748fe8") + '"></div><span>' + escapeHTML(item.color || "#748fe8") + '</span><button class="mood-object-edit" data-remove-mood-color="' + index + '" title="Remove color">' + window.HrmnxIcons.svg("close") + '</button></article>';
    }
    function renderMoodboard() {
        const data = moodboardData();
        document.body.classList.remove("indesign-brainstorm-fullscreen");
        document.body.classList.add("moodboard-fullscreen");
        title.textContent = activeProject.name;
        const objects = moodObjectList();
        const connectionLines = data.connections.map(pair => {
            const a = data.references[pair[0]], b = data.references[pair[1]];
            if (!a || !b) return "";
            return '<line x1="' + (Number(a.x || 0) + 115) + '" y1="' + (Number(a.y || 0) + 100) + '" x2="' + (Number(b.x || 0) + 115) + '" y2="' + (Number(b.y || 0) + 100) + '" />';
        }).join("");
        const layerHTML = objects.map(o => '<button class="mood-layer' + (selectedMoodObject && selectedMoodObject.type === o.type && selectedMoodObject.index === o.index ? ' active' : '') + '" data-select-mood-object="' + o.type + ':' + o.index + '"><span>' + escapeHTML(o.type === "reference" ? (o.item.title || "Image") : o.type === "note" ? (o.item.text || "Note").slice(0, 25) : o.item.color) + '</span><small>' + (o.type === "reference" ? "Image" : o.type === "note" ? "Note" : "Color") + '</small></button>').join("");
        const palette = data.palette.map(c => '<button class="mood-sidebar-color" data-remove-mood-color="' + data.palette.indexOf(c) + '"><i style="background:' + escapeHTML(c.color || c) + '"></i><span>' + escapeHTML(c.color || c) + '</span></button>').join("");
        content.innerHTML = '<div class="mood-workspace">' +
          '<header class="mood-topbar"><button class="mood-back" id="back-to-projects" title="Back to projects">' + window.HrmnxIcons.svg("back") + '</button><div class="mood-doc-title"><strong>' + escapeHTML(activeProject.name) + '</strong><small>MOODBOARD</small></div><button class="mood-purpose-button" id="edit-mood-purpose">' + escapeHTML(data.purpose || "Add a purpose…") + '</button><span class="mood-save-state" id="mood-save-state">Unsaved changes</span><button class="mood-top-action" id="save-moodboard-button">Save</button><div class="mood-export-wrap"><button class="mood-top-action" id="mood-export-toggle">Export ↓</button><div class="mood-export-menu" id="mood-export-menu"><button data-export-moodboard="png">Download PNG</button><button data-export-moodboard="json">Download JSON</button><button data-export-project="' + escapeHTML(activeProject.id) + '">Download .in</button></div></div></header>' +
          '<div class="mood-toolstrip"><button class="active" data-mood-tool="select" title="Select">↖</button><button data-mood-tool="pan" title="Pan">' + window.HrmnxIcons.svg("hand") + '</button><i></i><button data-add-mood-ref title="Add image">' + window.HrmnxIcons.svg("image") + '</button><button data-add-mood-note title="Add note">T</button><button data-add-mood-color title="Add color">' + window.HrmnxIcons.svg("palette") + '</button><button data-connect-mood-refs title="Connect two selected images" ' + (selectedMoodRefs.length === 2 ? '' : 'disabled') + '>' + window.HrmnxIcons.svg("link") + '</button><span class="mood-tool-hint">Drag objects to move · Select two images to connect · Drag empty space to pan · Scroll to zoom</span></div>' +
          '<div class="mood-workarea"><aside class="mood-left-panel"><div class="mood-panel-heading">LAYERS <span>' + objects.length + '</span></div><div class="mood-layer-list">' + (layerHTML || '<p class="mood-panel-empty">Your objects will appear here.</p>') + '</div><div class="mood-panel-heading mood-panel-subhead">COLOR PALETTE <button data-add-mood-color>' + window.HrmnxIcons.svg("plus") + '</button></div><div class="mood-sidebar-palette">' + (palette || '<p class="mood-panel-empty">No colors yet.</p>') + '</div><div class="mood-panel-heading mood-panel-subhead">CONNECTIONS <span>' + data.connections.length + '</span></div><div class="mood-connection-list">' + data.connections.map((p,i) => '<div><span>' + escapeHTML(data.references[p[0]]?.title || "Image " + (p[0]+1)) + ' ↔ ' + escapeHTML(data.references[p[1]]?.title || "Image " + (p[1]+1)) + '</span><button data-delete-mood-connection="' + i + '">' + window.HrmnxIcons.svg("close") + '</button></div>').join("") + '</div></aside>' +
          '<main class="mood-canvas-viewport" id="mood-canvas-viewport"><div class="mood-canvas-world" id="mood-canvas-world" style="transform:translate(' + moodViewport.x + 'px,' + moodViewport.y + 'px) scale(' + moodViewport.zoom + ')"><svg class="mood-connection-svg" id="mood-connection-svg">' + connectionLines + '</svg>' + objects.map(moodObjectHTML).join("") + '</div></main>' +
          '<aside class="mood-right-panel"><div class="mood-panel-heading">MOODBOARD</div><label class="mood-field-label">Name</label><div class="mood-field-value">' + escapeHTML(activeProject.name) + '</div><label class="mood-field-label">Purpose</label><div class="mood-field-value mood-purpose-value">' + escapeHTML(data.purpose || "No purpose added yet.") + '</div><button class="mood-panel-button" id="edit-mood-purpose">Edit purpose</button><div class="mood-panel-divider"></div><div class="mood-panel-heading">SELECTED OBJECT</div><div id="mood-selection-details" class="mood-selection-details">' + (selectedMoodObject ? escapeHTML(selectedMoodObject.type === "reference" ? (data.references[selectedMoodObject.index]?.title || "Image") : selectedMoodObject.type === "note" ? (data.notes[selectedMoodObject.index]?.text || "Note") : (data.palette[selectedMoodObject.index]?.color || data.palette[selectedMoodObject.index] || "Color")) : 'Select an object on the canvas to see its details.') + '</div><div class="mood-panel-divider"></div><div class="mood-panel-heading">CANVAS</div><div class="mood-zoom-controls"><button id="mood-zoom-out">−</button><span id="mood-zoom-label">' + Math.round(moodViewport.zoom * 100) + '%</span><button id="mood-zoom-in">' + window.HrmnxIcons.svg("plus") + '</button><button id="mood-zoom-fit">Fit</button></div></aside></div></div>';
        bindMoodCanvas();
    }
    function updateMoodTransform() {
        const world = document.getElementById("mood-canvas-world");
        const label = document.getElementById("mood-zoom-label");
        if (world) world.style.transform = 'translate(' + moodViewport.x + 'px,' + moodViewport.y + 'px) scale(' + moodViewport.zoom + ')';
        if (label) label.textContent = Math.round(moodViewport.zoom * 100) + "%";
    }
    function bindMoodCanvas() {
        const viewport = document.getElementById("mood-canvas-viewport");
        const world = document.getElementById("mood-canvas-world");
        if (!viewport || !world) return;
        viewport.addEventListener("wheel", event => {
            event.preventDefault();
            const rect = viewport.getBoundingClientRect();
            const px = event.clientX - rect.left, py = event.clientY - rect.top;
            const old = moodViewport.zoom;
            const next = Math.max(.2, Math.min(2.5, old * (event.deltaY < 0 ? 1.1 : .9)));
            moodViewport.x = px - (px - moodViewport.x) * (next / old);
            moodViewport.y = py - (py - moodViewport.y) * (next / old);
            moodViewport.zoom = next; updateMoodTransform();
        }, { passive: false });
        viewport.addEventListener("pointerdown", event => {
            const object = event.target.closest("[data-mood-object]");
            if (object && !event.target.closest("button") && !viewport.classList.contains("pan-tool")) {
                const [type, rawIndex] = object.dataset.moodObject.split(":");
                const index = Number(rawIndex);
                selectedMoodObject = { type, index };
                if (type === "reference" && !selectedMoodRefs.includes(index)) selectedMoodRefs = selectedMoodRefs.concat(index).slice(-2);
                const item = type === "reference" ? moodboardData().references[index] : type === "note" ? moodboardData().notes[index] : moodboardData().palette[index];
                moodPointer = { mode: "object", type, index, startX: event.clientX, startY: event.clientY, x: Number(item.x || 0), y: Number(item.y || 0), pointerId: event.pointerId };
                object.setPointerCapture(event.pointerId);
                document.querySelectorAll(".mood-canvas-object").forEach(n => n.classList.toggle("selected", n === object));
                const connect = document.querySelector("[data-connect-mood-refs]");
                if (connect) connect.disabled = selectedMoodRefs.length !== 2;
                const details = document.getElementById("mood-selection-details");
                if (details) details.textContent = type === "reference" ? (item.title || "Image reference") : type === "note" ? (item.text || "Note") : (item.color || item);
                event.preventDefault(); return;
            }
            if (!object || viewport.classList.contains("pan-tool")) {
                moodPointer = { mode: "pan", startX: event.clientX, startY: event.clientY, x: moodViewport.x, y: moodViewport.y, pointerId: event.pointerId };
                viewport.setPointerCapture(event.pointerId);
                viewport.classList.add("is-panning");
            }
        });
        viewport.addEventListener("pointermove", event => {
            if (!moodPointer) return;
            const dx = (event.clientX - moodPointer.startX) / (moodPointer.mode === "object" ? moodViewport.zoom : 1);
            const dy = (event.clientY - moodPointer.startY) / (moodPointer.mode === "object" ? moodViewport.zoom : 1);
            if (moodPointer.mode === "pan") {
                moodViewport.x = moodPointer.x + dx; moodViewport.y = moodPointer.y + dy; updateMoodTransform();
            } else {
                const d = moodboardData();
                const item = moodPointer.type === "reference" ? d.references[moodPointer.index] : moodPointer.type === "note" ? d.notes[moodPointer.index] : d.palette[moodPointer.index];
                if (!item) return;
                item.x = Math.round(moodPointer.x + dx); item.y = Math.round(moodPointer.y + dy);
                const node = world.querySelector('[data-mood-object="' + moodPointer.type + ':' + moodPointer.index + '"]');
                if (node) { node.style.left = item.x + "px"; node.style.top = item.y + "px"; }
                const saveState = document.getElementById("mood-save-state");
                if (saveState) saveState.textContent = "Unsaved changes";
                updateMoodConnections();
            }
        });
        const stop = () => { moodPointer = null; viewport.classList.remove("is-panning"); };
        viewport.addEventListener("pointerup", stop); viewport.addEventListener("pointercancel", stop);
    }
    function updateMoodConnections() {
        const svg = document.getElementById("mood-connection-svg");
        if (!svg) return;
        svg.innerHTML = moodboardData().connections.map(pair => {
            const a = moodboardData().references[pair[0]], b = moodboardData().references[pair[1]];
            return a && b ? '<line x1="' + (Number(a.x || 0)+115) + '" y1="' + (Number(a.y || 0)+100) + '" x2="' + (Number(b.x || 0)+115) + '" y2="' + (Number(b.y || 0)+100) + '" />' : "";
        }).join("");
    }
    async function addMoodReference() {
        const value = await ask("Add image reference", "", "Paste an HTTPS image URL");
        if (!value) return;
        let src;
        try { const url = new URL(value); if (url.protocol !== "https:") throw new Error("https required"); src = url.href; }
        catch (_) { notify("Please enter a valid HTTPS image URL."); return; }
        const titleValue = await ask("Name this reference", "New reference");
        if (titleValue === null) return;
        const notes = await showDialog({ kind: "textarea", title: "Add a note", value: "", placeholder: "What should you remember about this reference?" });
        if (notes === null) return;
        moodboardData().references.push({ src, title: titleValue.trim() || "Untitled reference", notes: notes || "", x: 100 + moodboardData().references.length * 34, y: 100 + moodboardData().references.length * 34 });
        renderMoodboard();
    }
    async function editMoodReference(index) {
        const item = moodboardData().references[index];
        if (!item) return;
        const titleValue = await ask("Edit reference name", item.title || "");
        if (titleValue === null) return;
        const notes = await showDialog({ kind: "textarea", title: "Edit reference notes", value: item.notes || "" });
        if (notes === null) return;
        item.title = titleValue.trim();
        item.notes = notes;
        renderMoodboard();
    }
    async function addMoodColor() {
        const value = await ask("Add a palette color", "#748fe8", "Hex color, e.g. #748fe8");
        if (!value) return;
        if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim())) { notify("Enter a valid 3- or 6-digit hex color."); return; }
        moodboardData().palette.push({ color: value.trim().toLowerCase(), x: 120 + moodboardData().palette.length * 35, y: 760 });
        renderMoodboard();
    }
    async function addMoodNote() {
        const value = await showDialog({ kind: "textarea", title: "New moodboard note", value: "New idea", placeholder: "Write your idea…" });
        if (value === null) return;
        const notes = moodboardData().notes;
        notes.push({ text: value, x: 140 + notes.length * 35, y: 430 + notes.length * 35 });
        selectedMoodObject = { type: "note", index: notes.length - 1 };
        renderMoodboard();
    }
    async function editMoodNote(index) {
        const item = moodboardData().notes[index];
        if (!item) return;
        const value = await showDialog({ kind: "textarea", title: "Edit note", value: item.text || "" });
        if (value !== null) { item.text = value; renderMoodboard(); }
    }
    function exportMoodboardJSON() {
        const project = activeProject;
        const blob = new Blob([JSON.stringify({ format: "indesign", version: 1, project }, null, 2)], { type: "application/json" });
        downloadBlob(blob, project.name, ".json");
    }
    function downloadBlob(blob, name, extension) {
        const url = URL.createObjectURL(blob), a = document.createElement("a");
        a.href = url; a.download = name.replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-") + extension;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    async function exportMoodboardPNG() {
        const d = moodboardData(), canvas = document.createElement("canvas");
        const allObjects = [...d.references, ...d.notes, ...d.palette];
        const maxX = Math.max(0, ...allObjects.map(item => Number(item.x || 0) + 320));
        const maxY = Math.max(0, ...allObjects.map(item => Number(item.y || 0) + 300));
        canvas.width = Math.min(4096, Math.max(1800, Math.ceil(128 + maxX * .75)));
        canvas.height = Math.min(4096, Math.max(1200, Math.ceil(180 + maxY * .75)));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#f1f2f5"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#111"; ctx.font = "600 34px Arial"; ctx.fillText(activeProject.name, 64, 68);
        if (d.purpose) { ctx.fillStyle = "#777"; ctx.font = "18px Arial"; ctx.fillText(d.purpose.slice(0, 110), 64, 102); }
        d.connections.forEach(pair => {
            const a = d.references[pair[0]], b = d.references[pair[1]];
            if (!a || !b) return;
            ctx.beginPath();
            ctx.moveTo(64 + (Number(a.x || 0) + 115) * .75, 150 + (Number(a.y || 0) + 100) * .75);
            ctx.lineTo(64 + (Number(b.x || 0) + 115) * .75, 150 + (Number(b.y || 0) + 100) * .75);
            ctx.strokeStyle = "#748fe8"; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
        });
        for (const item of d.references) {
            const x = 64 + Number(item.x || 0) * .75, y = 150 + Number(item.y || 0) * .75;
            const img = new Image(); img.crossOrigin = "anonymous";
            try {
                await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = item.src; });
                const w = 250, h = 190, ratio = Math.min(w / img.width, h / img.height);
                ctx.drawImage(img, x, y, img.width * ratio, img.height * ratio);
            } catch (_) {
                ctx.fillStyle = "#e8e8ec"; ctx.fillRect(x, y, 250, 150);
                ctx.fillStyle = "#555"; ctx.font = "14px Arial"; ctx.fillText("Image unavailable", x + 12, y + 78);
            }
            ctx.fillStyle = "#111"; ctx.font = "bold 16px Arial"; ctx.fillText((item.title || "Reference").slice(0, 32), x, y + 214);
            ctx.fillStyle = "#777"; ctx.font = "13px Arial"; ctx.fillText((item.notes || "").slice(0, 48), x, y + 236);
        }
        for (const item of d.notes) {
            const x = 64 + Number(item.x || 0) * .75, y = 150 + Number(item.y || 0) * .75;
            ctx.fillStyle = "#fff4a8"; ctx.fillRect(x, y, 220, 130);
            ctx.fillStyle = "#222"; ctx.font = "16px Arial"; ctx.fillText((item.text || "").slice(0, 100), x + 12, y + 28, 195);
        }
        d.palette.forEach(item => {
            const color = item.color || item, x = 64 + Number(item.x || 0) * .75, y = 150 + Number(item.y || 0) * .75;
            ctx.fillStyle = color; ctx.fillRect(x, y, 54, 54);
            ctx.fillStyle = "#333"; ctx.font = "12px Arial"; ctx.fillText(color, x, y + 72);
        });
        canvas.toBlob(blob => {
            if (!blob) { notify("PNG export failed. Try exporting JSON or .in instead."); return; }
            downloadBlob(blob, activeProject.name, ".png"); notify("PNG exported.");
        }, "image/png");
    }
    function brainstormData() {
        if (!activeProject.content || typeof activeProject.content !== "object") activeProject.content = {};
        const data = activeProject.content;
        if (!["music", "comeback"].includes(data.mode)) data.mode = "music";
        if (!data.music || typeof data.music !== "object") data.music = {};
        if (!data.comeback || typeof data.comeback !== "object") data.comeback = {};
        const defaults = {
            music: [{ id: "ideas", title: "Song ideas", items: [] }, { id: "production", title: "Production", items: [] }, { id: "lyrics", title: "Lyrics & topline", items: [] }, { id: "arrangement", title: "Arrangement", items: [] }],
            comeback: [{ id: "concept", title: "Concept & story", items: [] }, { id: "visuals", title: "Visual direction", items: [] }, { id: "promotion", title: "Promotion", items: [] }, { id: "content", title: "Content ideas", items: [] }]
        };
        ["music", "comeback"].forEach(mode => {
            const part = data[mode];
            if (!Array.isArray(part.sections)) part.sections = defaults[mode].map(section => ({ ...section }));
            part.sections.forEach((section, index) => {
                if (!section.id) section.id = mode + "-" + index;
                if (!Array.isArray(section.items)) section.items = [];
            });
        });
        return data;
    }
    function activeBrainstormPart() {
        const data = brainstormData();
        return data[data.mode];
    }

    let brainstormAudioUrl = null;
    let brainstormAudioBlob = null;
    let brainstormCoverUrl = null;
    let brainstormCoverBlob = null;
    function renderMusicReferences(text) {
        const refs=[]; let match;
        const timePattern=/\b(\d{1,2}:\d{2})\s*(?:to|-)\s*(\d{1,2}:\d{2})\b/gi;
        while((match=timePattern.exec(text))!==null)refs.push({type:"time",start:match[1],end:match[2]});
        const rulePattern=/\\bRule\\s*(\\d+)(?:\\s*(?:to|-)\\s*Rule?\\s*(\\d+))?\\b/gi;
        while((match=rulePattern.exec(text))!==null)refs.push({type:"rule",start:Number(match[1]),end:match[2]?Number(match[2]):Number(match[1])});
        return refs.map(ref=>ref.type==="time"?'<button class="brainstorm-reference-chip" data-play-range="'+ref.start+':'+ref.end+'">' + window.HrmnxIcons.svg("music") + ' '+ref.start+' - '+ref.end+'</button>':'<button class="brainstorm-reference-chip lyric" data-show-rules="'+ref.start+':'+ref.end+'">' + window.HrmnxIcons.svg("layers") + ' Rule '+ref.start+(ref.end!==ref.start?' - '+ref.end:'')+'</button>').join("");
    }
    function parseClock(value){const p=value.split(":").map(Number);return p[0]*60+p[1];}
    function showRuleRange(start,end){
        const lyrics=brainstormData().music.lyrics;
        if(!lyrics?.sections){notify("Import a .lyrdem package first.");return;}
        const rules=lyrics.sections.flatMap(section=>(section.rules||[]).map(rule=>({...rule,section:section.title}))).filter(rule=>rule.number>=start&&rule.number<=end);
        if(!rules.length){notify("Those lyric rules are not in the imported package.");return;}
        const html=rules.map(rule=>'<article class="music-rule-preview"><small>'+escapeHTML(rule.section)+' · RULE '+rule.number+'</small><p>'+escapeHTML(rule.text)+'</p>'+(rule.romanized?'<p class="music-rule-romanized"><small>ROMANIZATION</small>'+escapeHTML(rule.romanized)+'</p>':'')+(rule.translations?.length?rule.translations.map(t=>'<p class="music-rule-translation"><small>TRANSLATION · '+escapeHTML(t.language)+'</small>'+escapeHTML(t.text)+'</p>').join(""):'')+(rule.adlibs?.length?'<em>'+escapeHTML(rule.adlibs.join(" / "))+'</em>':'')+(rule.members?.length?'<small>PERFORMER: '+escapeHTML(rule.members.join(", "))+'</small>':'')+'</article>').join("");
        const modal=document.createElement("div");modal.className="indesign-dialog-overlay visible music-reference-overlay";
        modal.innerHTML='<section class="music-reference-dialog"><header><strong>Lyrics reference</strong><button type="button" data-close-reference>' + window.HrmnxIcons.svg("close") + '</button></header><div>'+html+'</div></section>';
        document.body.appendChild(modal);modal.addEventListener("click",event=>{if(event.target===modal||event.target.closest("[data-close-reference]"))modal.remove();});
    }
    async function detectAudioMime(filename,blob){
        const ext=(String(filename||"").split(".").pop()||"").toLowerCase();
        const byExt={mp3:"audio/mpeg",mpeg:"audio/mpeg",mpga:"audio/mpeg",wav:"audio/wav",wave:"audio/wav",m4a:"audio/mp4",mp4:"audio/mp4",aac:"audio/aac",ogg:"audio/ogg",oga:"audio/ogg",opus:"audio/ogg",flac:"audio/flac",webm:"audio/webm",aif:"audio/aiff",aiff:"audio/aiff"};
        if(byExt[ext])return byExt[ext];
        const bytes=new Uint8Array(await blob.slice(0,16).arrayBuffer());
        const ascii=(start,end)=>String.fromCharCode(...bytes.slice(start,end));
        if(ascii(0,4)==="RIFF"&&ascii(8,12)==="WAVE")return "audio/wav";
        if(ascii(0,4)==="OggS")return "audio/ogg";
        if(ascii(0,4)==="fLaC")return "audio/flac";
        if(ascii(0,3)==="ID3"||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0))return "audio/mpeg";
        if(ascii(4,8)==="ftyp")return "audio/mp4";
        if(bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)return "audio/webm";
        if(bytes[0]===0xff&&(bytes[1]&0xf6)===0xf0)return "audio/aac";
        return blob.type&&blob.type!=="application/octet-stream"?blob.type:"";
    }
    async function detectArtworkMime(blob){
        if(!blob)return "";
        const bytes=new Uint8Array(await blob.slice(0,16).arrayBuffer());
        if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return "image/jpeg";
        if(bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47)return "image/png";
        if(bytes[0]===0x47&&bytes[1]===0x49&&bytes[2]===0x46&&bytes[3]===0x38)return "image/gif";
        if(bytes[0]===0x52&&bytes[1]===0x49&&bytes[2]===0x46&&bytes[3]===0x46&&bytes[8]===0x57&&bytes[9]===0x45&&bytes[10]===0x42&&bytes[11]===0x50)return "image/webp";
        return "";
    }
    async function importBrainstormPackage(file,kind){
        try{
            if(!window.JSZip)throw new Error("Package library did not load. Refresh and try again.");
            const zip=await window.JSZip.loadAsync(file),mf=zip.file("manifest.json");
            if(!mf)throw new Error("This package has no manifest.json.");
            const data=JSON.parse(await mf.async("string")),expected=kind==="prodem"?"indesign-prodem":"indesign-lyrdem";
            if(data.format!==expected||data.version!==1)throw new Error("This is not a supported ."+kind+" package.");
            const music=brainstormData().music;
            if(kind==="prodem"){
                const track=data.track||{};music.production={title:track.title||"",artist:track.artist||"",bpm:track.bpm||"",key:track.key||"",producers:track.producers||[],credits:track.credits||"",contributions:Array.isArray(track.contributions)?track.contributions:[],audioName:data.assets?.audio||""};
                if(brainstormAudioUrl)URL.revokeObjectURL(brainstormAudioUrl);
                const path=data.assets?.audio?"audio/"+data.assets.audio:"";
                if(path&&zip.file(path)){const raw=await zip.file(path).async("blob");const mime=await detectAudioMime(data.assets.audio,raw);if(!mime)throw new Error("Could not recognize the audio format in this .prodem package. Please re-export the production audio with its file extension.");const blob=new Blob([raw],{type:mime});brainstormAudioBlob=blob;brainstormAudioUrl=URL.createObjectURL(blob);const artPath=data.assets?.artwork?"artwork/"+data.assets.artwork:"";if(brainstormCoverUrl)URL.revokeObjectURL(brainstormCoverUrl);if(artPath&&zip.file(artPath)){brainstormCoverBlob=await zip.file(artPath).async("blob");brainstormCoverUrl=URL.createObjectURL(brainstormCoverBlob);}}
            }else music.lyrics={artist:data.artist||{},sections:data.sections||[],credits:data.credits||{}};
            const state=document.getElementById("brainstorm-save-state");if(state)state.textContent="Unsaved changes";
            renderBrainstorm();notify("."+kind+" imported into this brainstorm.");
        }catch(error){notify(error.message||"Could not import package.");}
    }

    function flattenDemRules(){const lyrics=brainstormData().music.lyrics;return(lyrics?.sections||[]).flatMap(section=>(section.rules||[]).map(rule=>({...rule,section:section.title})));}
    function openDemBuilder(){
        const music=brainstormData().music,rules=flattenDemRules();
        if(!brainstormAudioBlob){notify("Import a .prodem with audio first.");return;}
        const overlay=document.createElement("div");overlay.className="indesign-dialog-overlay dem-builder-overlay visible";
        overlay.innerHTML='<section class="dem-builder-dialog"><header><div><strong>indesign<span>.</span></strong><small>DEMO PACKAGE BUILDER</small></div><button type="button" data-dem-close>' + window.HrmnxIcons.svg("close") + '</button></header><div class="dem-builder-body"><p class="eyebrow">STEP 1 / DETAILS</p><h2>Create your .dem</h2><label class="dem-field">DEM title<input id="dem-title" value="'+escapeHTML(music.production?.title||activeProject.name)+'"></label><label class="dem-field">Artist<input id="dem-artist" value="'+escapeHTML(music.production?.artist||music.lyrics?.artist?.name||"")+'"></label><label class="dem-field">Vocal content<select id="dem-vocal-mode"><option value="vocals"'+(rules.length?' selected':'')+'>Vocals present</option><option value="instrumental"'+(!rules.length?' selected':'')+'>Instrumental / no vocals</option></select></label><label class="dem-field" id="dem-lyrics-pending-field" hidden><input type="checkbox" id="dem-lyrics-pending"> Lyrics will be added later (mark this DEM as in progress)</label><p class="dem-builder-note">Play the production and press Space at the beginning of each lyric rule. You can click a line to retake its timestamp.</p><button class="music-tool-primary" id="dem-start-sync">Start lyric sync</button><div id="dem-sync-panel" hidden><div class="dem-sync-player"><audio id="dem-sync-audio" controls preload="metadata" src="'+brainstormAudioUrl+'"></audio><div><span id="dem-sync-time">00:00.000</span><span id="dem-sync-progress">0 / '+rules.length+'</span></div></div><div class="dem-sync-list" id="dem-sync-list">'+rules.map((r,i)=>'<button type="button" data-dem-rule="'+i+'"><small>RULE '+r.number+' · '+escapeHTML(r.section)+'</small><span>'+escapeHTML(r.text)+'</span><em>Not synced</em></button>').join("")+'</div><p class="dem-builder-note">Space timestamps the highlighted rule. Click another line to select it and retake its timing.</p></div><button class="music-tool-primary" id="dem-publish">Build and publish .dem</button><p class="music-tool-note" id="dem-status"></p></div></section>';
        document.body.appendChild(overlay);
        let current=0;const timings=rules.map(()=>null),audio=overlay.querySelector("#dem-sync-audio"),status=overlay.querySelector("#dem-status"),timeLabel=overlay.querySelector("#dem-sync-time"),progress=overlay.querySelector("#dem-sync-progress"),list=overlay.querySelector("#dem-sync-list");
        const vocalMode=overlay.querySelector("#dem-vocal-mode");const syncPanel=overlay.querySelector("#dem-sync-panel");const syncStart=overlay.querySelector("#dem-start-sync");const publishButton=overlay.querySelector("#dem-publish");const pendingField=overlay.querySelector("#dem-lyrics-pending-field");const updateVocalMode=()=>{const instrumental=vocalMode.value==="instrumental";syncPanel.hidden=instrumental||!rules.length;syncStart.hidden=instrumental||!rules.length;pendingField.hidden=!instrumental;publishButton.textContent=instrumental?"Build instrumental .dem":"Build and publish .dem";};vocalMode.addEventListener("change",updateVocalMode);updateVocalMode();const fmt=t=>{const m=Math.floor(t/60),sec=Math.floor(t%60),ms=Math.floor(t%1*1000);return String(m).padStart(2,"0")+":"+String(sec).padStart(2,"0")+"."+String(ms).padStart(3,"0");};
        const paint=()=>{list.querySelectorAll("[data-dem-rule]").forEach((n,i)=>{n.classList.toggle("active",i===current);n.querySelector("em").textContent=timings[i]===null?"Not synced":fmt(timings[i]);});progress.textContent=timings.filter(x=>x!==null).length+" / "+rules.length;};
        const stamp=()=>{timings[current]=audio.currentTime;paint();if(current<rules.length-1)current++;paint();};
        audio.addEventListener("timeupdate",()=>timeLabel.textContent=fmt(audio.currentTime||0));
        const keyHandler=e=>{if(!document.body.contains(overlay)||overlay.querySelector("#dem-sync-panel").hidden)return;if(e.code==="Space"&&!["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName)){e.preventDefault();stamp();}};
        document.addEventListener("keydown",keyHandler);
        overlay.addEventListener("click",async e=>{
            if(e.target===overlay||e.target.closest("[data-dem-close]")){document.removeEventListener("keydown",keyHandler);overlay.remove();return;}
            const line=e.target.closest("[data-dem-rule]");if(line){current=Number(line.dataset.demRule);timings[current]=audio.currentTime;paint();return;}
            if(e.target.closest("#dem-start-sync")){overlay.querySelector("#dem-sync-panel").hidden=false;overlay.querySelector("#dem-start-sync").hidden=true;audio.play().catch(()=>{});return;}
            if(e.target.closest("#dem-publish")){try{
                const titleValue=overlay.querySelector("#dem-title").value.trim(),artist=overlay.querySelector("#dem-artist").value.trim();
                if(!titleValue||!artist)throw new Error("Add a DEM title and artist.");
                const instrumental=overlay.querySelector("#dem-vocal-mode").value==="instrumental";if(!instrumental&&(!rules.length||timings.some(t=>t===null)))throw new Error("Sync every lyric rule first. "+timings.filter(t=>t===null).length+" remain.");
                status.textContent="Building package…";
                const manifest={format:"indesign-dem",version:1,createdAt:new Date().toISOString(),title:titleValue,artist,vocalMode:overlay.querySelector("#dem-vocal-mode").value,lyricsPending:instrumental&&overlay.querySelector("#dem-lyrics-pending").checked,production:music.production||{},contributions:Array.isArray(music.production?.contributions)?music.production.contributions:[],lyrics:instrumental?{artist:{},sections:[],rules:[]}:{artist:music.lyrics?.artist||{},sections:music.lyrics?.sections||[],rules:rules.map((r,i)=>({...r,time:timings[i]}))},assets:{audio:music.production?.audioName||"production-audio",artwork:brainstormCoverBlob?"cover":null}};
                const zip=new window.JSZip();zip.file("manifest.json",JSON.stringify(manifest,null,2));zip.file("audio/"+manifest.assets.audio,brainstormAudioBlob);if(brainstormCoverBlob)zip.file("artwork/cover",brainstormCoverBlob);
                const packageZip=await zip.generateAsync({type:"blob",compression:"DEFLATE"}),packageBlob=new Blob([packageZip],{type:"application/zip"}),slug=crypto.randomUUID(),path=slug+".zip";
                const uploadBucket="indesign-dems";
                console.info("[in.design DEM upload diagnostic]",{bucket:uploadBucket,path,mime:packageBlob.type,size:packageBlob.size,zipBlobType:packageZip.type,extension:path.split(".").pop()});
                const {data:uploadData,error:upErr}=await window.supabaseClient.storage.from(uploadBucket).upload(path,packageBlob,{contentType:"application/zip",cacheControl:"3600",upsert:false});
                if(upErr){console.error("[in.design DEM upload failed]",{name:upErr.name,message:upErr.message,statusCode:upErr.statusCode,error:upErr.error,details:upErr.details,hint:upErr.hint,bucket:uploadBucket,path,mime:packageBlob.type,size:packageBlob.size});throw new Error("Storage upload rejected ("+(upErr.statusCode||upErr.name||"unknown")+"): "+(upErr.message||"Unknown upload error")+" | bucket: "+uploadBucket+" | path: "+path+" | Blob MIME: "+packageBlob.type+" | size: "+packageBlob.size+" bytes");}
                console.info("[in.design DEM upload success]",uploadData);
                let coverPath=null;
                if(brainstormCoverBlob){coverPath=slug+"-cover";const coverType=await detectArtworkMime(brainstormCoverBlob);if(!coverType){await window.supabaseClient.storage.from("indesign-dems").remove([path]);throw new Error("The artwork file format could not be recognized. Please import a JPG, PNG, WebP, or GIF cover.");}const coverBlob=new Blob([brainstormCoverBlob],{type:coverType});console.info("[in.design DEM artwork upload]",{path:coverPath,mime:coverType,size:coverBlob.size});const {error:coverErr}=await window.supabaseClient.storage.from("in-music-artwork").upload(coverPath,coverBlob,{contentType:coverType,upsert:true});if(coverErr){await window.supabaseClient.storage.from("indesign-dems").remove([path]);throw new Error("Artwork upload rejected ("+(coverErr.statusCode||coverErr.name||"unknown")+"): "+(coverErr.message||"Unknown upload error")+" | MIME: "+coverType);}}
                const visibility=await showDialog({kind:"select",title:"Publication visibility",message:"Public DEMs can be discovered in future in. music feeds. Unlisted DEMs can only be opened by someone with the unique link.",value:"public",options:[{value:"public",label:"Public - discoverable"},{value:"unlisted",label:"Unlisted - link only"}],confirmLabel:"Continue"});
                if(!visibility){await window.supabaseClient.storage.from("indesign-dems").remove([path]);if(coverPath)await window.supabaseClient.storage.from("in-music-artwork").remove([coverPath]);return;}
                const description=visibility==="public"?(await showDialog({kind:"textarea",title:"Publication description",value:"",placeholder:"Add a description for this DEM…",confirmLabel:"Continue"})):"";
                if(description===null){await window.supabaseClient.storage.from("indesign-dems").remove([path]);if(coverPath)await window.supabaseClient.storage.from("in-music-artwork").remove([coverPath]);return;}
                let scheduledAt=null;if(visibility==="public"){const scheduleInput=prompt("Publish now, or enter a future date/time in your local timezone (YYYY-MM-DD HH:mm). Leave blank to publish now.");if(scheduleInput===null){await window.supabaseClient.storage.from("indesign-dems").remove([path]);if(coverPath)await window.supabaseClient.storage.from("in-music-artwork").remove([coverPath]);return;}if(scheduleInput.trim()){const parsed=new Date(scheduleInput.trim().replace(" ","T"));if(!Number.isFinite(parsed.getTime())||parsed<=new Date()){await window.supabaseClient.storage.from("indesign-dems").remove([path]);if(coverPath)await window.supabaseClient.storage.from("in-music-artwork").remove([coverPath]);throw new Error("Scheduled publication time must be a valid future date/time.");}scheduledAt=parsed.toISOString();}}
                const {error:dbErr}=await window.supabaseClient.from("indesign_dems").insert({slug,title:titleValue,artist,owner_id:employee.user.id,project_id:activeProject?.id||null,package_path:path,cover_path:coverPath,is_public:visibility==="public",visibility,description,scheduled_at:scheduledAt,contributions:manifest.contributions,theme:localStorage.getItem("indesign-default-dem-theme")||"blur"});
                if(dbErr){await window.supabaseClient.storage.from("indesign-dems").remove([path]);if(coverPath)await window.supabaseClient.storage.from("in-music-artwork").remove([coverPath]);throw dbErr;}
                const homeArtistInput=visibility==="public"?prompt("Produced for Hrmnx home artist(s)? Enter artist names separated by commas, or leave blank."):null;
                if(homeArtistInput&&homeArtistInput.trim()){const {data:homeArtists,error:homeArtistError}=await window.supabaseClient.from("artists").select("id,name").eq("is_in_home_artist",true).eq("in_home_is_active",true);if(homeArtistError)throw homeArtistError;const requested=homeArtistInput.split(",").map(x=>x.trim()).filter(Boolean);const matched=(homeArtists||[]).filter(a=>requested.some(name=>name.toLowerCase()===a.name.toLowerCase()));const unknown=requested.filter(name=>!(homeArtists||[]).some(a=>name.toLowerCase()===a.name.toLowerCase()));if(unknown.length)notify("Unknown home artist(s) skipped: "+unknown.join(", "));if(matched.length){const creditRows=matched.map(a=>({dem_slug:slug,artist_id:a.id,credit_role:"produced_for"}));const {error:creditError}=await window.supabaseClient.from("in_music_home_artist_credits").insert(creditRows);if(creditError)throw creditError;const songRows=matched.map(a=>({artist_id:a.id,title:titleValue,dem_slug:slug,synced_lyrics:[]}));const {error:songError}=await window.supabaseClient.from("in_music_home_songs").insert(songRows);if(songError)throw songError;}}
                if(dbErr){await window.supabase.storage.from("indesign-dems").remove([path]);throw dbErr;}
                const url=new URL("dem.html?id="+encodeURIComponent(slug),location.href).href,body=overlay.querySelector(".dem-builder-body");
                body.innerHTML='<p class="eyebrow">PUBLISHED DEM</p><h2>Congratulations!</h2><p class="dem-builder-note">Your DEM is saved in Recent publications. You can manage its appearance and visibility there.</p><div class="dem-share-link"><input id="dem-share-url" readonly value="'+escapeHTML(url)+'"><button type="button" id="dem-copy-link">Copy link</button></div><button class="music-tool-primary" id="dem-download-package">Download .dem</button><a class="dem-open-link" href="'+escapeHTML(url)+'" target="_blank" rel="noopener">Open DEM page '+window.HrmnxIcons.svg("external-link")+'</a>';
                body.querySelector("#dem-copy-link").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(url);notify("DEM link copied.");}catch(_){body.querySelector("#dem-share-url").select();notify("Select and copy the link.");}});
                body.querySelector("#dem-download-package").addEventListener("click",()=>{const obj=URL.createObjectURL(packageBlob),a=document.createElement("a");a.href=obj;a.download=titleValue.replace(/[^a-z0-9-_]+/gi,"-")+".dem";a.click();setTimeout(()=>URL.revokeObjectURL(obj),2000);});
            }catch(err){status.textContent=err.message||"Could not publish DEM.";}}
        });
        paint();
    }

    function bindIndesignAudio(root){
        root.querySelectorAll("[data-audio-toggle]").forEach(button=>{
            const id=button.dataset.audioToggle,audio=root.querySelector("#"+id),seek=root.querySelector('[data-audio-seek="'+id+'"]'),time=root.querySelector('[data-audio-time="'+id+'"]');
            if(!audio||button.dataset.bound)return;button.dataset.bound="1";
            const fmt=t=>{if(!Number.isFinite(t))return"00:00";return String(Math.floor(t/60)).padStart(2,"0")+":"+String(Math.floor(t%60)).padStart(2,"0");};
            button.addEventListener("click",()=>{if(audio.paused)audio.play().catch(()=>{});else audio.pause();});
            audio.addEventListener("play",()=>button.textContent="Ⅱ");audio.addEventListener("pause",()=>button.textContent="▶");
            audio.addEventListener("timeupdate",()=>{if(audio.duration){seek.value=Math.round(audio.currentTime/audio.duration*1000);time.textContent=fmt(audio.currentTime)+" / "+fmt(audio.duration);}});
            audio.addEventListener("loadedmetadata",()=>time.textContent="00:00 / "+fmt(audio.duration));
            seek.addEventListener("input",()=>{if(audio.duration)audio.currentTime=audio.duration*Number(seek.value)/1000;});
        });
    }
    function renderBrainstorm() {
        document.body.classList.remove("moodboard-fullscreen");
        document.body.classList.add("indesign-brainstorm-fullscreen");
        const data = brainstormData(), mode = data.mode, part = activeBrainstormPart();
        const music = mode === "music";
        const fields = music
          ? [["projectName","Project name"],["daw","DAW"],["bpm","BPM"],["key","Key"],["contributors","Contributors"],["visibility","Session access"]]
          : [["artist","Artist"],["release","Release"],["concept","Creative direction"],["launchDate","Target date"],["campaignLead","Campaign lead"]];
        const fieldValues = fields.map(([key,label]) => '<div class="brainstorm-field"><span>' + escapeHTML(label) + '</span><strong>' + escapeHTML(part[key] || "Add details") + '</strong><button data-edit-brainstorm-field="' + key + '">Edit</button></div>').join("");
        const sectionHTML = part.sections.map((section,index) => '<section class="brainstorm-section" data-brainstorm-section="' + index + '"><header><div><span class="brainstorm-section-index">' + String(index+1).padStart(2,"0") + '</span><input class="brainstorm-section-title" data-brainstorm-section-title="' + index + '" value="' + escapeHTML(section.title) + '" aria-label="Section title"></div><div class="brainstorm-section-actions"><button data-move-brainstorm-section="' + index + ':-1" title="Move up" ' + (index===0?'disabled':'') + '>' + window.HrmnxIcons.svg("arrow-up") + '</button><button data-move-brainstorm-section="' + index + ':1" title="Move down" ' + (index===part.sections.length-1?'disabled':'') + '>' + window.HrmnxIcons.svg("arrow-down") + '</button><button data-delete-brainstorm-section="' + index + '" title="Delete section">' + window.HrmnxIcons.svg("close") + '</button></div></header><div class="brainstorm-ideas">' + (section.items.map((item,itemIndex) => '<article class="brainstorm-idea"><span class="brainstorm-idea-dot"></span><div class="brainstorm-idea-copy"><p>' + escapeHTML(item.text || "") + '</p>' + renderMusicReferences(item.text || "") + '</div><button data-edit-brainstorm-idea="' + index + ':' + itemIndex + '" title="Edit idea">···</button><button data-delete-brainstorm-idea="' + index + ':' + itemIndex + '" title="Remove idea">' + window.HrmnxIcons.svg("close") + '</button></article>').join("") || '<p class="brainstorm-empty">Nothing here yet. Add your first idea.</p>') + '</div><button class="brainstorm-add-idea" data-add-brainstorm-idea="' + index + '">' + window.HrmnxIcons.svg("plus") + ' Add an idea</button></section>').join("");
        title.textContent = activeProject.name;
        content.innerHTML = '<div class="brainstorm-workspace"><header class="brainstorm-topbar"><button class="mood-back" id="back-to-projects" title="Back to projects">' + window.HrmnxIcons.svg("back") + '</button><div class="mood-doc-title"><strong>' + escapeHTML(activeProject.name) + '</strong><small>BRAINSTORM</small></div><div class="brainstorm-mode-switch"><button data-brainstorm-mode="music" class="' + (music?'active':'') + '">Music</button><button data-brainstorm-mode="comeback" class="' + (!music?'active':'') + '">Comebacks</button></div><span class="mood-save-state" id="brainstorm-save-state">Unsaved changes</span>' + (music ? '<button class="mood-top-action" id="open-music-tools">Music tools</button><button class="mood-top-action mood-top-action-primary" id="create-dem-button">Create .dem</button><button class="mood-top-action" id="import-prodem-trigger">Import .prodem</button><input id="brainstorm-prodem-file" type="file" accept=".prodem" hidden><button class="mood-top-action" id="import-lyrdem-trigger">Import .lyrdem</button><input id="brainstorm-lyrdem-file" type="file" accept=".lyrdem" hidden>' : '') + '<button class="mood-top-action" id="save-brainstorm-button">Save</button><button class="mood-top-action" data-export-project="' + escapeHTML(activeProject.id) + '">Export .in</button></header><div class="brainstorm-body"><aside class="brainstorm-sidebar"><div class="mood-panel-heading">WORKSPACE</div><p class="brainstorm-side-description">' + (music?'Build a song from its first idea to a finished production plan.':'Shape the release concept and organize the campaign around it.') + '</p><div class="mood-panel-heading">PROJECT DETAILS</div>' + fieldValues + '<button class="brainstorm-add-section" id="add-brainstorm-section">' + window.HrmnxIcons.svg("plus") + ' Add section</button></aside><main class="brainstorm-main"><div class="brainstorm-heading"><div><p class="eyebrow">' + (music?'MUSIC DEVELOPMENT':'COMEBACK DEVELOPMENT') + '</p><h2>' + (music?'Build the sound.':'Build the era.') + '</h2><p>' + (music?'Collect production thoughts, lyrics, and arrangement ideas in one place.':'Collect the concept, visual language, and promotional direction.') + '</p></div><span class="brainstorm-section-count">' + part.sections.length + ' SECTIONS</span></div><div class="brainstorm-imported-assets">' + (part.production ? '<div class="brainstorm-asset-card"><strong>' + window.HrmnxIcons.svg("music") + ' ' + escapeHTML(part.production.title || "Production audio") + '</strong><span>' + escapeHTML(part.production.artist || "") + ' · ' + escapeHTML(part.production.bpm || "—") + ' BPM · ' + escapeHTML(part.production.key || "Key not set") + '</span>' + (brainstormCoverUrl ? '<img class="brainstorm-cover-thumb" src="' + brainstormCoverUrl + '" alt="Track artwork">' : '') + (brainstormAudioUrl ? '<div class="indesign-audio-player"><button type="button" data-audio-toggle="brainstorm-audio" aria-label="Play production">' + window.HrmnxIcons.svg("play") + '</button><input type="range" min="0" max="1000" value="0" data-audio-seek="brainstorm-audio" aria-label="Seek production"><span data-audio-time="brainstorm-audio">00:00</span></div><audio id="brainstorm-audio" preload="metadata" src="' + brainstormAudioUrl + '" hidden></audio>' : '<small>Re-import the .prodem to play audio in this session.</small>') + '</div>' : '') + (part.lyrics ? '<div class="brainstorm-asset-card"><strong>' + window.HrmnxIcons.svg("layers") + ' ' + escapeHTML(part.lyrics.artist?.name || "Lyrics") + '</strong><span>' + part.lyrics.sections.reduce((n,section)=>n+(section.rules||[]).length,0) + ' lyric rules imported</span></div>' : '') + '</div><div class="brainstorm-section-grid">' + sectionHTML + '</div></main></div></div>';
        bindIndesignAudio(content);
    }
    async function addBrainstormIdea(sectionIndex) {
        const section = activeBrainstormPart().sections[sectionIndex];
        if (!section) return;
        const value = await showDialog({ kind:"textarea", title:"Add an idea to " + section.title, value:"", placeholder:"Write down the idea…" });
        if (value === null || !value.trim()) return;
        section.items.push({ text:value.trim() });
        renderBrainstorm();
    }
    async function editBrainstormIdea(sectionIndex, itemIndex) {
        const item = activeBrainstormPart().sections[sectionIndex]?.items[itemIndex];
        if (!item) return;
        const value = await showDialog({ kind:"textarea", title:"Edit idea", value:item.text || "" });
        if (value === null) return;
        item.text = value.trim();
        renderBrainstorm();
    }
    async function editBrainstormField(key) {
        const part = activeBrainstormPart(), mode = brainstormData().mode;
        const labels = { projectName:"Project name", daw:"DAW", bpm:"BPM", key:"Key", contributors:"Contributors", visibility:"Session access", artist:"Artist", release:"Release", concept:"Creative direction", launchDate:"Target date", campaignLead:"Campaign lead" };
        const multiline = ["contributors","concept"].includes(key);
        const value = await showDialog({ kind:multiline?"textarea":"prompt", title:labels[key] || "Edit detail", value:part[key] || "", placeholder:labels[key] || "" });
        if (value === null) return;
        part[key] = value.trim();
        renderBrainstorm();
    }
    async function addBrainstormSection() {
        const value = await ask("Name your new section", "");
        if (!value || !value.trim()) return;
        const sections = activeBrainstormPart().sections;
        sections.push({ id:"section-" + Date.now(), title:value.trim(), items:[] });
        renderBrainstorm();
    }
    async function saveBrainstorm() {
        if (!activeProject || activeProject.type !== "brainstorm") return;
        const { data, error } = await window.supabaseClient.from(table).update({ content: brainstormData() }).eq("id", activeProject.id).select().single();
        if (error) { console.error(error); notify("Could not save brainstorm."); return; }
        activeProject = data;
        projects = projects.map(p => p.id === data.id ? data : p);
        const state = document.getElementById("brainstorm-save-state");
        if (state) state.textContent = "Saved";
        notify("Brainstorm saved.");
    }
    async function saveMoodboard() {
        if (!activeProject || activeProject.type !== "moodboard") return;
        const { data, error } = await window.supabaseClient.from(table)
            .update({ content: moodboardData() }).eq("id", activeProject.id).select().single();
        if (error) { console.error(error); notify("Could not save moodboard. Check that the Step 3 migration was run."); return; }
        activeProject = data;
        projects = projects.map(p => p.id === data.id ? data : p);
        const saveState = document.getElementById("mood-save-state");
        if (saveState) saveState.textContent = "Saved";
        notify("Moodboard saved.");
    }
    function renderProject(project) {
        activeProject = project;
        document.body.classList.remove("moodboard-fullscreen", "indesign-brainstorm-fullscreen");
        title.textContent = project.name;
        if (project.type === "moodboard") {
            if (!project.content || typeof project.content !== "object") project.content = {};
            selectedMoodRefs = [];
            selectedMoodObject = null;
            moodViewport = { x: 0, y: 0, zoom: 1 };
            renderMoodboard();
            return;
        }
        if (project.type === "brainstorm") { brainstormData(); renderBrainstorm(); return; }
        if (project.type === "choreography") { window.indesignChoreography?.render(project, notify); return; }
        if (project.type !== "board") {
            content.innerHTML = '<button class="text-button" id="back-to-projects">← All projects</button>' +
              '<div class="project-detail-head"><div><p class="eyebrow">' + escapeHTML(typeLabels[project.type] || "PROJECT") + '</p><h2>' + escapeHTML(project.name) + '</h2><p class="muted">' + escapeHTML(project.description || "Your project workspace is ready.") + '</p></div><div class="project-toolbar"><button class="button button-outline" data-rename-project="' + escapeHTML(project.id) + '">Rename</button><button class="button button-dark" data-export-project="' + escapeHTML(project.id) + '">Export .in</button></div></div>' +
              '<div class="project-workspace-placeholder"><span>' + (project.type === "moodboard" ? "▦" : "✳") + '</span><strong>' + escapeHTML(typeLabels[project.type] || "Project") + ' workspace</strong><p>This project type will receive its dedicated editor in a later stage.</p></div>';
            return;
        }
        if (!project.content || !Array.isArray(project.content.elements)) project.content = { elements: [] };
        content.innerHTML = '<button class="text-button" id="back-to-projects">← All projects</button>' +
          '<div class="board-topline"><div><p class="eyebrow">REGULAR BOARD</p><h2>' + escapeHTML(project.name) + '</h2></div><div class="project-toolbar"><button class="button button-outline" data-rename-project="' + escapeHTML(project.id) + '">Rename</button><button class="button button-dark" id="save-board-button">Save board</button><button class="button button-outline" data-export-project="' + escapeHTML(project.id) + '">Export .in</button></div></div>' +
          '<div class="board-toolbar"><button data-add-board="text">＋ Text</button><button data-add-board="shape">＋ Shape</button><button data-add-board="image">＋ Image URL</button><span id="board-status">0 OBJECTS</span></div>' +
          '<div class="board-editor"><aside class="board-inspector"><div class="board-panel-title">LAYERS</div><div id="board-layers"></div><div class="board-hint">Drag objects to move them. Double-click text to edit it.</div></aside><div class="board-canvas-wrap"><div class="board-stage" id="board-stage"></div></div></div>';
        selectedBoardElement = null;
        redrawBoard();
        bindBoardInteractions();
    }
    async function saveBoard() {
        if (!activeProject || activeProject.type !== "board") return;
        const payload = { elements: boardElements().map(item => ({
            kind: item.kind, x: Number(item.x || 0), y: Number(item.y || 0),
            color: item.color || "#111111", text: item.text || "",
            src: item.src || "", label: item.label || ""
        })) };
        const { data, error } = await window.supabaseClient.from(table)
            .update({ content: payload }).eq("id", activeProject.id).select().single();
        if (error) { console.error(error); notify("Could not save board. Run the Step 3 SQL migration first."); return; }
        activeProject = data;
        projects = projects.map(p => p.id === data.id ? data : p);
        notify("Board saved.");
    }
    async function addBoardElement(kind) {
        if (!activeProject || activeProject.type !== "board") return;
        const item = { kind, x: 70 + boardElements().length * 18, y: 65 + boardElements().length * 18, color: kind === "shape" ? "#748fe8" : "#111111" };
        if (kind === "text") {
            const value = await showDialog({ kind: "textarea", title: "Add text to board", value: "Your idea" });
            if (value === null) return;
            item.text = value;
        } else if (kind === "image") {
            const value = await ask("Add an image", "", "Paste an HTTPS image URL");
            if (!value) return;
            try { const url = new URL(value); if (url.protocol !== "https:") throw new Error("https required"); item.src = url.href; }
            catch (_) { notify("Please enter a valid HTTPS image URL."); return; }
            item.label = "Image";
        }
        activeProject.content.elements.push(item);
        selectedBoardElement = activeProject.content.elements.length - 1;
        redrawBoard();
    }
    async function createProject(type) {
        const name = await ask("Name your " + (typeLabels[type] || "project").toLowerCase());
        if (!name || !name.trim()) return;
        let initialContent;
        if(type==="moodboard") initialContent={purpose:"",references:[],connections:[],palette:[]};
        else if(type==="brainstorm") initialContent={mode:"music",music:{},comeback:{}};
        else if(type==="choreography"){
          const base=await showDialog({kind:"select",title:"Start choreography",message:"Choose whether to start from an existing DEM publication or build a stage from scratch.",value:"blank",options:[{value:"blank",label:"Start from scratch"},{value:"dem",label:"Use an existing DEM publication"}]});if(!base)return;
          let linkedDem=null,demManifest=null,extractedAudio=null;
          if(base==="dem"){
            showLoading("Loading DEM publications","Fetching your published songs…");
            const {data:pubs,error:pubError}=await window.supabaseClient.from("indesign_dems").select("id,slug,title,artist,package_path,cover_path,created_at").eq("owner_id",employee.user.id).order("created_at",{ascending:false});
            hideLoading();
            if(pubError){console.error("[Choreography DEM list]",pubError);notify("Could not load your DEM publications: "+pubError.message);return;}
            if(!pubs?.length){notify("You have no DEM publications yet. Publish a DEM first.");return;}
            const chosen=await showDialog({kind:"select",title:"Choose DEM publication",message:"The publication audio will be extracted into this choreography project.",value:pubs[0].id,options:pubs.map(p=>({value:p.id,label:p.title+" - "+p.artist}))});if(!chosen)return;linkedDem=pubs.find(p=>p.id===chosen);if(!linkedDem)return;
            try{showLoading("Extracting DEM audio","Downloading the publication package and preparing its audio for choreography…");const {data:packageBlob,error:downloadError}=await window.supabaseClient.storage.from("indesign-dems").download(linkedDem.package_path);if(downloadError)throw downloadError;if(!window.JSZip)throw new Error("The ZIP library is unavailable. Refresh and try again.");const zip=await window.JSZip.loadAsync(packageBlob),mf=zip.file("manifest.json");if(!mf)throw new Error("DEM package manifest missing.");demManifest=JSON.parse(await mf.async("string"));const audioAsset=String(demManifest.assets?.audio||"").replace(/^\/+|\.\.\//g,"");const audioPath=audioAsset?"audio/"+audioAsset:"";const audioEntry=audioPath?zip.file(audioPath):null;if(!audioEntry)throw new Error("Audio asset was listed in the manifest but was not found inside the DEM ZIP ("+audioPath+").");extractedAudio=await audioEntry.async("blob");if(!extractedAudio||!extractedAudio.size)throw new Error("The audio file extracted from the DEM is empty.");hideLoading();}catch(ex){hideLoading();console.error("[Choreography DEM extraction]",ex);notify("Could not extract audio from this DEM: "+(ex.message||"Package error"));return;}
          }
          const setup=await showDialog({kind:"select",title:"Choreography setup",message:"Choose the performer setup.",value:"group",options:[{value:"group",label:"Group"},{value:"solo",label:"Soloist"},{value:"custom",label:"Custom performers"}]});
          if(!setup)return;
          const artist=await ask(setup==="solo"?"Soloist / artist name":"Group / artist name","");
          if(artist===null)return;
          const gender=await showDialog({kind:"select",title:"Pictogram style",message:"Choose the default sign-style character.",value:"female",options:[{value:"female",label:"Female pictograms"},{value:"male",label:"Male pictograms"}]});
          if(!gender)return;
          let members=[];
          if(setup!=="solo"){
            const raw=await showDialog({kind:"textarea",title:"Group members",message:"Enter one member per line, or leave blank and add performers in the editor.",value:"",placeholder:"Member 1\nMember 2\nMember 3"});
            if(raw===null)return;
            members=raw.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
          }else members=[artist.trim()||"Soloist"];
          const rawCount=await ask("Number of background dancers","0","Enter 0 for none");
          if(rawCount===null)return;
          const bgCount=Math.max(0,Math.min(30,parseInt(rawCount,10)||0));
          const characters=members.map((name,i)=>({id:"idol-"+(i+1),name,kind:"idol",gender,x:35+(i%5)*8,y:38+Math.floor(i/5)*12}));
          for(let i=0;i<bgCount;i++)characters.push({id:"bg-"+(i+1),name:"Background dancer "+(i+1),kind:"background",gender,x:25+(i%6)*10,y:66+Math.floor(i/6)*8});
          initialContent={stage:{width:1000,height:560},song:{title:linkedDem?.title||demManifest?.title||"",artist:linkedDem?.artist||demManifest?.artist||""},projectType:setup,groupName:artist.trim(),characters,demPublication:linkedDem?{id:linkedDem.id,slug:linkedDem.slug,title:linkedDem.title,artist:linkedDem.artist,package_path:linkedDem.package_path,cover_path:linkedDem.cover_path||null}:null,demAudioExtracted:!!extractedAudio};
        }else initialContent={elements:[]};
        showLoading("Creating your project","Saving project details to your workspace…");
        const { data, error } = await window.supabaseClient.from(table).insert({
            owner_id: employee.user.id, name: name.trim(), type, description: "", content: initialContent
        }).select().single();
        if (error) { hideLoading(); console.error("[InDesign create project database error]",error); notify("Could not create project: "+(error.message||error.details||"Database error")+" (see Console for details)"); return; }
        if(type==="choreography"&&extractedAudio&&linkedDem){
            showLoading("Saving extracted audio","Uploading the song audio to your choreography project…");
            const originalName=demManifest?.assets?.audio||"audio";const mime=await detectAudioMime(originalName,extractedAudio);if(!mime)throw new Error("Could not identify the extracted audio format.");const ext=(originalName.split(".").pop()||"audio").toLowerCase().replace(/[^a-z0-9]/g,"")||"audio";const audioPath="choreography-audio/"+data.id+"."+ext;const audioBlob=new Blob([extractedAudio],{type:mime});
            const {error:audioUploadError}=await window.supabaseClient.storage.from("indesign-dems").upload(audioPath,audioBlob,{contentType:mime,upsert:false});
            if(audioUploadError){console.error("[Choreography extracted audio upload]",audioUploadError);hideLoading();notify("Project created, but extracted audio upload failed: "+audioUploadError.message);}
            else{showLoading("Finishing project","Linking the extracted audio and opening your stage…");data.content.demAudioPath=audioPath;data.content.demAudioMime=mime;data.content.demAudioExtracted=true;const {error:audioLinkError}=await window.supabaseClient.from(table).update({content:data.content}).eq("id",data.id);if(audioLinkError){console.error("[Choreography audio path save]",audioLinkError);hideLoading();notify("Audio uploaded, but its project reference could not be saved: "+audioLinkError.message);}else{data.content.demAudioPath=audioPath;data.content.demAudioMime=mime;data.content.demAudioExtracted=true;}}
        }
        projects.unshift(data); hideLoading(); notify("Project created."); window.location.href="project.html?id="+encodeURIComponent(data.id);
    }
    async function renameProject(id) {
        const project = activeProject?.id === id ? activeProject : projects.find(p => p.id === id);
        if (!project) return;
        const name = await ask("Rename project", project.name);
        if (!name || !name.trim() || name.trim() === project.name) return;
        const { data, error } = await window.supabaseClient.from(table).update({name:name.trim()}).eq("id",id).select().single();
        if (error) { console.error(error); notify("Could not rename project."); return; }
        projects = projects.map(p => p.id === id ? data : p);
        notify("Project renamed."); renderProject(data);
    }
    async function deleteProject(id) {
        const project = projects.find(p => p.id === id);
        if (!project || !(await confirmAction("Delete project?", "“" + project.name + "” will be permanently deleted. This cannot be undone.", "Delete project"))) return;
        const { error } = await window.supabaseClient.from(table).delete().eq("id",id);
        if (error) { console.error(error); notify("Could not delete project."); return; }
        projects = projects.filter(p => p.id !== id); activeProject = null;
        notify("Project deleted."); showView("projects");
    }
    function exportProject(id) {
        const project = activeProject?.id === id ? activeProject : projects.find(p => p.id === id);
        if (!project) return;
        const file = new Blob([JSON.stringify({format:"indesign",version:1,project},null,2)],{type:"application/json"});
        const url=URL.createObjectURL(file), a=document.createElement("a");
        a.href=url; a.download=project.name.replace(/[^a-z0-9-_ ]/gi,"").trim().replace(/\s+/g,"-")+".in";
        a.click(); URL.revokeObjectURL(url); notify("Project exported.");
    }
    async function importProject(file) {
        try {
            const parsed=JSON.parse(await file.text());
            const project=parsed.project;
            if(parsed.format!=="indesign" || !project || !typeLabels[project.type] || typeof project.name!=="string") throw new Error("This is not a valid indesign project file.");
            const {data,error}=await window.supabaseClient.from(table).insert({
                owner_id:employee.user.id,name:project.name,type:project.type,description:project.description||"",content:(project.content && typeof project.content === "object" && !Array.isArray(project.content)) ? project.content : (project.type === "moodboard" ? {purpose:"",references:[],connections:[],palette:[]} : {elements:[]})
            }).select().single();
            if(error) throw error;
            projects.unshift(data); notify("Project imported."); renderProject(data);
        } catch(error) { console.error(error); notify(error.message||"Could not import this .in file."); }
    }
    async function showView(view) {
        document.querySelectorAll(".nav-item").forEach(button=>button.classList.toggle("active",button.dataset.view===view));
        activeProject=null;
        document.body.classList.remove("moodboard-fullscreen", "indesign-brainstorm-fullscreen");
        if(view==="projects") { try { await loadProjects(); renderProjects(); } catch(e) { console.error(e); notify("Could not load projects. Check the database setup."); } }
        else if(view==="messages") renderMessages();
        else if(view==="recent-publications") await renderRecentPublications();
        else if(view==="home-artist-manager") await renderHomeArtistManager();
        else if(view==="producer-competitions") { title.textContent="Producer competitions"; if(window.indesignCompetitions) await window.indesignCompetitions.render(content); else content.innerHTML="<p class=\"muted\">Competition manager could not be loaded. Refresh the page.</p>"; }
        else if(view==="dem-settings") renderDemSettings();
        else if(view==="integrations") { title.textContent="Integrations"; content.innerHTML=window.indesignIntegrations ? window.indesignIntegrations.render() : '<p class="muted">Integrations could not be loaded. Refresh the page.</p>'; window.indesignFileExchange?.init(); }
        else if(view==="account") renderAccount();
        else { try { await loadProjects(); } catch(e) { console.error(e); } renderHome(); }
    }

    const managerNav=document.getElementById("home-artist-manager-nav");if(managerNav)managerNav.hidden=String(employee?.user?.email||"").toLowerCase()!=="mollyatkashi@gmail.com";
    document.addEventListener("click",async event=>{
        const nav=event.target.closest("[data-view]");
        if(nav){showView(nav.dataset.view);return;}
        const editPub=event.target.closest("[data-edit-publication]");if(editPub){editPublication(editPub.dataset.editPublication);return;}const deletePub=event.target.closest("[data-delete-publication]");if(deletePub){deletePublication(deletePub.dataset.deletePublication);return;}
        const defaultTheme=event.target.closest("[data-default-dem-theme]");if(defaultTheme){localStorage.setItem("indesign-default-dem-theme",defaultTheme.dataset.defaultDemTheme);notify("Default DEM appearance saved.");renderDemSettings();return;}
        const create=event.target.closest("[data-create]");
        if(create){createProject(create.dataset.create);return;}
        if(event.target.closest("#create-project-button")) {
            const type=await showDialog({ kind:"select", title:"Choose a project type", value:"board", options:[{value:"moodboard",label:"Moodboard"},{value:"board",label:"Regular board"},{value:"brainstorm",label:"Brainstorm"},{value:"choreography",label:"Choreography"}], confirmLabel:"Continue" });
            if(type && typeLabels[type]) createProject(type);
            return;
        }
        const open=event.target.closest("[data-open-project]");
        if(open){window.location.href="project.html?id="+encodeURIComponent(open.dataset.openProject);return;}
        const rename=event.target.closest("[data-rename-project]");
        if(rename){renameProject(rename.dataset.renameProject);return;}
        const del=event.target.closest("[data-delete-project]");
        if(del){deleteProject(del.dataset.deleteProject);return;}
        const exp=event.target.closest("[data-export-project]");
        if(exp){exportProject(exp.dataset.exportProject);return;}
        if(event.target.closest("#back-to-projects")){if(document.body.classList.contains("indesign-project-page"))window.location.href="dashboard.html?view=projects";else showView("projects");return;}
        const addBoard = event.target.closest("[data-add-board]");
        if(addBoard){await addBoardElement(addBoard.dataset.addBoard);return;}
        const layer = event.target.closest("[data-select-board-element]");
        if(layer){selectedBoardElement=Number(layer.dataset.selectBoardElement);redrawBoard();return;}
        if(event.target.closest("#save-board-button")){saveBoard();return;}
        if(event.target.closest("[data-add-mood-ref]")){await addMoodReference();return;}
        if(event.target.closest("[data-add-mood-note]")){await addMoodNote();return;}
        const moodNoteEdit=event.target.closest("[data-edit-mood-note]");
        if(moodNoteEdit){await editMoodNote(Number(moodNoteEdit.dataset.editMoodNote));return;}
        const moodNoteDelete=event.target.closest("[data-delete-mood-note]");
        if(moodNoteDelete){moodboardData().notes.splice(Number(moodNoteDelete.dataset.deleteMoodNote),1);selectedMoodObject=null;renderMoodboard();return;}
        if(event.target.closest("#mood-export-toggle")){document.getElementById("mood-export-menu")?.classList.toggle("visible");return;}
        const moodExport=event.target.closest("[data-export-moodboard]");
        if(moodExport){document.getElementById("mood-export-menu")?.classList.remove("visible");if(moodExport.dataset.exportMoodboard==="json")exportMoodboardJSON();else exportMoodboardPNG();return;}
        const moodObjectSelect=event.target.closest("[data-select-mood-object]");
        if(moodObjectSelect){const [type,index]=moodObjectSelect.dataset.selectMoodObject.split(":");selectedMoodObject={type,index:Number(index)};renderMoodboard();return;}
        if(event.target.closest("#mood-zoom-in")){moodViewport.zoom=Math.min(2.5,moodViewport.zoom*1.15);updateMoodTransform();return;}
        if(event.target.closest("#mood-zoom-out")){moodViewport.zoom=Math.max(.2,moodViewport.zoom/1.15);updateMoodTransform();return;}
        if(event.target.closest("#mood-zoom-fit")){moodViewport={x:0,y:0,zoom:1};updateMoodTransform();return;}
        const moodTool=event.target.closest("[data-mood-tool]");
        if(moodTool){document.querySelectorAll("[data-mood-tool]").forEach(b=>b.classList.toggle("active",b===moodTool));document.getElementById("mood-canvas-viewport")?.classList.toggle("pan-tool",moodTool.dataset.moodTool==="pan");return;}
        if(event.target.closest("[data-add-mood-color]")){await addMoodColor();return;}
        if(event.target.closest("#save-moodboard-button")){saveMoodboard();return;}
        if(event.target.closest("#open-music-tools")){window.indesignMusicTools?.open();return;}
        if(event.target.closest("#create-dem-button")){openDemBuilder();return;}
        if(event.target.closest("#import-prodem-trigger")){document.getElementById("brainstorm-prodem-file")?.click();return;}
        if(event.target.closest("#import-lyrdem-trigger")){document.getElementById("brainstorm-lyrdem-file")?.click();return;}
        const playRange=event.target.closest("[data-play-range]");
        if(playRange){const [from,to]=playRange.dataset.playRange.split(":");const audio=document.getElementById("brainstorm-audio");if(!audio){notify("Import a .prodem package with audio first.");return;}const start=parseClock(from),end=parseClock(to);if(end<=start){notify("The end of the range must be after the start.");return;}audio.currentTime=start;audio.play().catch(()=>notify("Audio playback could not start."));audio.ontimeupdate=()=>{if(audio.currentTime>=end){audio.pause();audio.ontimeupdate=null;}};return;}
        const ruleRange=event.target.closest("[data-show-rules]");
        if(ruleRange){const [start,end]=ruleRange.dataset.showRules.split(":").map(Number);showRuleRange(start,end);return;}
        if(event.target.closest("#save-brainstorm-button")){saveBrainstorm();return;}
        const brainstormMode=event.target.closest("[data-brainstorm-mode]");
        if(brainstormMode){brainstormData().mode=brainstormMode.dataset.brainstormMode;renderBrainstorm();return;}
        const brainstormField=event.target.closest("[data-edit-brainstorm-field]");
        if(brainstormField){await editBrainstormField(brainstormField.dataset.editBrainstormField);return;}
        if(event.target.closest("#add-brainstorm-section")){await addBrainstormSection();return;}
        const brainstormAddIdea=event.target.closest("[data-add-brainstorm-idea]");
        if(brainstormAddIdea){await addBrainstormIdea(Number(brainstormAddIdea.dataset.addBrainstormIdea));return;}
        const brainstormEditIdea=event.target.closest("[data-edit-brainstorm-idea]");
        if(brainstormEditIdea){const [sectionIndex,itemIndex]=brainstormEditIdea.dataset.editBrainstormIdea.split(":").map(Number);await editBrainstormIdea(sectionIndex,itemIndex);return;}
        const brainstormDeleteIdea=event.target.closest("[data-delete-brainstorm-idea]");
        if(brainstormDeleteIdea){const [sectionIndex,itemIndex]=brainstormDeleteIdea.dataset.deleteBrainstormIdea.split(":").map(Number);activeBrainstormPart().sections[sectionIndex]?.items.splice(itemIndex,1);renderBrainstorm();return;}
        const brainstormDeleteSection=event.target.closest("[data-delete-brainstorm-section]");
        if(brainstormDeleteSection){const index=Number(brainstormDeleteSection.dataset.deleteBrainstormSection);const ok=await confirmAction("Delete section?","This removes the section and all ideas inside it.","Delete section");if(ok){activeBrainstormPart().sections.splice(index,1);renderBrainstorm();}return;}
        const brainstormMoveSection=event.target.closest("[data-move-brainstorm-section]");
        if(brainstormMoveSection){const [index,delta]=brainstormMoveSection.dataset.moveBrainstormSection.split(":").map(Number);const sections=activeBrainstormPart().sections;const target=index+delta;if(target>=0&&target<sections.length){[sections[index],sections[target]]=[sections[target],sections[index]];renderBrainstorm();}return;}
        if(event.target.closest("#edit-mood-purpose")){
            const value=await showDialog({ kind:"textarea", title:"Moodboard purpose", value:moodboardData().purpose, placeholder:"Describe the direction of this moodboard…" });
            if(value!==null){moodboardData().purpose=value;renderMoodboard();}
            return;
        }
        const moodSelect=event.target.closest("[data-select-mood-ref]");
        if(moodSelect){
            const index=Number(moodSelect.dataset.selectMoodRef);
            selectedMoodRefs=selectedMoodRefs.includes(index)?selectedMoodRefs.filter(i=>i!==index):selectedMoodRefs.concat(index).slice(-2);
            renderMoodboard();return;
        }
        if(event.target.closest("[data-connect-mood-refs]")){
            if(selectedMoodRefs.length!==2){notify("Select two references first.");return;}
            const pair=[...selectedMoodRefs].sort((a,b)=>a-b);
            const exists=moodboardData().connections.some(p=>p[0]===pair[0]&&p[1]===pair[1]);
            if(!exists)moodboardData().connections.push(pair);
            selectedMoodRefs=[];renderMoodboard();return;
        }
        const moodEdit=event.target.closest("[data-edit-mood-ref]");
        if(moodEdit){await editMoodReference(Number(moodEdit.dataset.editMoodRef));return;}
        const moodDelete=event.target.closest("[data-delete-mood-ref]");
        if(moodDelete){
            const index=Number(moodDelete.dataset.deleteMoodRef);
            moodboardData().references.splice(index,1);
            moodboardData().connections=moodboardData().connections.filter(pair=>pair[0]!==index&&pair[1]!==index).map(pair=>pair.map(i=>i>index?i-1:i));
            selectedMoodRefs=[];renderMoodboard();return;
        }
        const moodColor=event.target.closest("[data-remove-mood-color]");
        if(moodColor){moodboardData().palette.splice(Number(moodColor.dataset.removeMoodColor),1);renderMoodboard();return;}
        const moodConnection=event.target.closest("[data-delete-mood-connection]");
        if(moodConnection){moodboardData().connections.splice(Number(moodConnection.dataset.deleteMoodConnection),1);renderMoodboard();return;}
        if(event.target.closest("#import-project-button")){document.getElementById("import-project-file").click();return;}
        const theme=event.target.closest("[data-theme]");
        if(theme){const dark=theme.dataset.theme==="dark";document.body.classList.toggle("dark-theme",dark);localStorage.setItem("indesign-theme",dark?"dark":"light");renderAccount();return;}
        if(event.target.closest("#sign-out-button")){try{await window.indesignAuth.signOut();}catch(e){console.error(e);notify("Could not sign out.");}}
    });
    document.addEventListener("change",event=>{
        if(event.target.id==="import-project-file" && event.target.files?.[0]) importProject(event.target.files[0]);
        if(event.target.id==="brainstorm-prodem-file"&&event.target.files?.[0])importBrainstormPackage(event.target.files[0],"prodem");
        if(event.target.id==="brainstorm-lyrdem-file"&&event.target.files?.[0])importBrainstormPackage(event.target.files[0],"lyrdem");
        const sectionTitle=event.target.closest("[data-brainstorm-section-title]");
        if(sectionTitle){const section=activeBrainstormPart()?.sections[Number(sectionTitle.dataset.brainstormSectionTitle)];if(section){section.title=sectionTitle.value.trim()||"Untitled section";const state=document.getElementById("brainstorm-save-state");if(state)state.textContent="Unsaved changes";}}
    });
    document.addEventListener("DOMContentLoaded",async()=>{
        if(localStorage.getItem("indesign-theme")==="dark") document.body.classList.add("dark-theme");
        try {
            employee=await window.indesignAuth.getEmployeeSession();
            if(!employee)return;
            setIdentity(); await loadProjects(); const projectId=new URLSearchParams(window.location.search).get("id"); if(document.body.classList.contains("indesign-project-page")&&projectId){const project=projects.find(p=>p.id===projectId);if(project)renderProject(project);else{title.textContent="Project";content.innerHTML="<p class=muted>Project not found or you do not have access.</p><a href=dashboard.html?view=projects>Back to projects</a>";}}else{const view=new URLSearchParams(window.location.search).get("view");if(view==="projects")renderProjects();else renderHome();}
        } catch(error){console.error("Could not load indesign dashboard:",error);notify("Could not load your account or projects.");}
    });
})();