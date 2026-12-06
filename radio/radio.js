document.addEventListener("DOMContentLoaded", async () => {
 const $=s=>document.querySelector(s), esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
 const grid=$("#station-grid"),dialog=$("#station-dialog"),form=$("#station-form"),errorBox=$("#form-error");
 let user=null,artists=[],songs=[],dems=[],stations=[],editing=null;
 const slugify=v=>String(v||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 const setError=m=>errorBox.textContent=m||"";
 async function loadSources(){
  const [a,s,d]=await Promise.all([
   supabaseClient.from("in_music_home_artists").select("id,artist_name,slug").eq("is_active",true).order("artist_name"),
   supabaseClient.from("in_music_home_songs").select("id,title,home_artist_id,dem_slug").order("title"),
   supabaseClient.from("indesign_dems").select("slug,title,artist").eq("is_public",true).eq("visibility","public").order("title")
  ]);
  if(a.error)throw a.error;if(s.error)throw s.error;if(d.error)throw d.error;
  artists=a.data||[];songs=s.data||[];dems=d.data||[];
  $("#artist-options").innerHTML=artists.map(x=>'<label class="option"><input type="checkbox" name="artists" value="'+esc(x.id)+'">'+esc(x.artist_name)+'</label>').join("")||'<p class="muted">No In-Home Artists available.</p>';
  $("#song-options").innerHTML=songs.map(x=>'<label class="option"><input type="checkbox" name="songs" value="'+esc(x.id)+'">'+esc(x.title)+'</label>').join("")||'<p class="muted">No In-Home songs available.</p>';
  $("#dem-options").innerHTML=dems.map(x=>'<label class="option"><input type="checkbox" name="specials" value="'+esc(x.slug)+'">'+esc(x.title)+' <small>· '+esc(x.artist)+'</small></label>').join("")||'<p class="muted">No public DEMs available.</p>';
  $("#highlight-options").innerHTML=artists.map(x=>'<div class="highlight-row"><strong>'+esc(x.artist_name)+'</strong>'+days.map((day,i)=>'<label title="'+day+'"><input type="checkbox" name="highlight" data-artist="'+esc(x.id)+'" value="'+i+'" aria-label="'+day+'"></label>').join("")+'</div>').join("")||'<p class="muted">No artists available.</p>';
 }
 function selected(name){return [...form.querySelectorAll('input[name="'+name+'"]:checked')].map(x=>x.value);}
function renderSeparators(items){const box=$("#separator-list");if(!box)return;box.innerHTML=items.length?items.map(x=>'<label class="option"><input type="checkbox" name="existing-separators" value="'+esc(x.id)+'" '+(x.enabled!==false?'checked':'')+'>'+esc(x.title||"Station separator")+' <small>· '+(x.duration_seconds?Number(x.duration_seconds).toFixed(1)+" sec":"duration pending")+'</small></label>').join(""):'<p class="muted">No separators uploaded yet.</p>';}
 async function packSeparator(file){const ctx=new (window.AudioContext||window.webkitAudioContext)();let duration;try{duration=(await ctx.decodeAudioData(await file.arrayBuffer())).duration;}finally{await ctx.close();}const audio=new Uint8Array(await file.arrayBuffer()),meta=new TextEncoder().encode(JSON.stringify({format:"nemawashi-seperator",version:1,filename:file.name,mime:"audio/wav",duration_seconds:duration})),out=new Uint8Array(12+meta.length+audio.length);out.set(new TextEncoder().encode("NMWSEPR1"),0);new DataView(out.buffer).setUint32(8,meta.length,true);out.set(meta,12);out.set(audio,12+meta.length);return {blob:new Blob([out],{type:"application/octet-stream"}),duration};}
  async function artwork(file,kind){
  if(!file)return null;if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Artwork must be JPG, PNG or WebP.");
  if(file.size>12*1024*1024)throw new Error("Artwork must be 12 MB or smaller.");
  const ext=file.type.split("/")[1].replace("jpeg","jpg"),path=user.id+"/"+crypto.randomUUID()+"-"+kind+"."+ext;
  const {error}=await supabaseClient.storage.from("nemawashi-radio-artwork").upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;
  return supabaseClient.storage.from("nemawashi-radio-artwork").getPublicUrl(path).data.publicUrl;
 }
 function resetForm(){
  form.reset();editing=null;$("#dialog-title").textContent="Create a station";$("#station-published").checked=false;
  form.querySelectorAll('input[type="checkbox"]').forEach(x=>x.checked=false);$("#station-slug").disabled=false;setError("");
 }
 function openEditor(station=null){
  resetForm();editing=station;
  if(station){
   $("#dialog-title").textContent="Edit station";$("#station-name").value=station.name;$("#station-slug").value=station.slug;$("#station-slug").disabled=true;
   $("#station-description").value=station.description||"";$("#station-genre").value=station.genre||"Mixed";$("#station-published").checked=station.is_published;$("#separator-mode").value=station.separator_mode||"random";$("#song-separator-overlap").value=station.song_separator_overlap_ms||0;$("#separator-song-overlap").value=station.separator_song_overlap_ms||0;$("#song-fade").value=station.song_fade_in_ms||0;$("#separator-fade-in").value=station.separator_fade_in_ms||0;$("#separator-fade-out").value=station.separator_fade_out_ms||0;renderSeparators(station.separators||[]);
   (station.songs||[]).forEach(x=>{const el=form.querySelector('input[name="songs"][value="'+CSS.escape(x.song_id)+'"]');if(el)el.checked=x.enabled;});
   (station.artists||[]).forEach(x=>{const el=form.querySelector('input[name="artists"][value="'+CSS.escape(x.home_artist_id)+'"]');if(el)el.checked=x.enabled;});
   (station.specials||[]).forEach(x=>{const el=form.querySelector('input[name="specials"][value="'+CSS.escape(x.dem_slug)+'"]');if(el)el.checked=x.enabled;});
   (station.highlights||[]).forEach(x=>{const el=form.querySelector('input[name="highlight"][data-artist="'+CSS.escape(x.home_artist_id)+'"][value="'+x.day_of_week+'"]');if(el)el.checked=true;});
  }
  dialog.showModal();
 }
 function render(){
  $("#station-count").textContent=stations.length+" station"+(stations.length===1?"":"s");
  grid.innerHTML=stations.map(s=>'<article class="station-card"><div class="station-banner" style="'+(s.banner_url?'background-image:url(&quot;'+esc(s.banner_url)+'&quot;)':'')+'"></div><div class="station-body"><div class="station-title-row"><div><img class="station-avatar" src="'+esc(s.avatar_url||"")+'" alt="" onerror="this.style.display=\'none\'"><h3>'+esc(s.name)+'</h3></div><span class="genre">'+esc(s.genre||"Mixed")+'</span></div><p>'+esc(s.description||"A Nemawashi Radio station.")+'</p><div class="station-meta"><span>'+(s.songs?.length||0)+' selected songs</span><span>'+(s.artists?.length||0)+' artists</span></div><div class="station-actions"><span>'+ (s.is_published?'<span style="color:#399b73">Published</span>':'Draft')+'</span>'+(user&&s.owner_id===user.id?'<button class="edit" data-edit="'+s.id+'">Edit station</button>':'')+'</div></div></article>').join("")||'<div class="empty">No radio stations yet. Create the first station to get started.</div>';
  grid.querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>openEditor(stations.find(s=>s.id===b.dataset.edit))));
 }
 async function loadStations(){
  const {data,error}=await supabaseClient.from("nemawashi_radio_stations").select("*,songs:nemawashi_radio_station_songs(*),artists:nemawashi_radio_station_artists(*),specials:nemawashi_radio_station_specials(*),highlights:nemawashi_radio_artist_highlights(*),separators:nemawashi_radio_separators(*)").order("created_at",{ascending:false});
  if(error)throw error;stations=data||[];render();
 }
 async function save(event){
  event.preventDefault();setError("");const button=$("#save-station");button.disabled=true;button.textContent="Saving…";
  try{
   if(!user)throw new Error("Sign in to create or manage a station.");
   const name=$("#station-name").value.trim(),slug=slugify($("#station-slug").value||name);if(!name||!slug)throw new Error("Add a station name and URL.");
   const avatar=await artwork($("#station-avatar").files[0],"avatar"),banner=await artwork($("#station-banner").files[0],"banner");
   const payload={owner_id:user.id,name,slug,description:$("#station-description").value.trim(),genre:$("#station-genre").value,is_published:$("#station-published").checked,separator_mode:$("#separator-mode").value,song_separator_overlap_ms:Number($("#song-separator-overlap").value)||0,separator_song_overlap_ms:Number($("#separator-song-overlap").value)||0,song_fade_in_ms:Number($("#song-fade").value)||0,separator_fade_in_ms:Number($("#separator-fade-in").value)||0,separator_fade_out_ms:Number($("#separator-fade-out").value)||0,updated_at:new Date().toISOString()};
   if(avatar)payload.avatar_url=avatar;if(banner)payload.banner_url=banner;
   let stationId=editing?.id;
   if(editing){const {error}=await supabaseClient.from("nemawashi_radio_stations").update(payload).eq("id",stationId);if(error)throw error;}
   else{const {data,error}=await supabaseClient.from("nemawashi_radio_stations").insert(payload).select("id").single();if(error)throw error;stationId=data.id;}
   const operations=[
    supabaseClient.from("nemawashi_radio_station_songs").delete().eq("station_id",stationId),
    supabaseClient.from("nemawashi_radio_station_artists").delete().eq("station_id",stationId),
    supabaseClient.from("nemawashi_radio_station_specials").delete().eq("station_id",stationId),
    supabaseClient.from("nemawashi_radio_artist_highlights").delete().eq("station_id",stationId)
   ];
   const deleted=await Promise.all(operations);const failed=deleted.find(x=>x.error);if(failed)throw failed.error;
   const songRows=selected("songs").map((song_id,i)=>({station_id:stationId,song_id,sort_order:i}));
   const artistRows=selected("artists").map(home_artist_id=>({station_id:stationId,home_artist_id}));
   const specialRows=selected("specials").map(dem_slug=>({station_id:stationId,dem_slug,label:"Special DEM"}));
   const highlightRows=[...form.querySelectorAll('input[name="highlight"]:checked')].map(x=>({station_id:stationId,home_artist_id:x.dataset.artist,day_of_week:Number(x.value)}));
   for(const [table,rows] of [["nemawashi_radio_station_songs",songRows],["nemawashi_radio_station_artists",artistRows],["nemawashi_radio_station_specials",specialRows],["nemawashi_radio_artist_highlights",highlightRows]]){
    if(!rows.length)continue;const {error}=await supabaseClient.from(table).insert(rows);if(error)throw error;
   }
   if(editing){const keep=selected("existing-separators");const {error:offError}=await supabaseClient.from("nemawashi_radio_separators").update({enabled:false}).eq("station_id",stationId);if(offError)throw offError;if(keep.length){const {error:onError}=await supabaseClient.from("nemawashi_radio_separators").update({enabled:true}).eq("station_id",stationId).in("id",keep);if(onError)throw onError;}}
   const {data:orderRows,error:orderError}=await supabaseClient.from("nemawashi_radio_separators").select("sort_order").eq("station_id",stationId).order("sort_order",{ascending:false}).limit(1);if(orderError)throw orderError;let nextSeparatorOrder=(orderRows?.[0]?.sort_order??-1)+1;
   for(const file of [...($("#station-separators").files||[])]){if(!/\.wav$/i.test(file.name))throw new Error("Separators must be WAV files.");const packed=await packSeparator(file),path=user.id+"/"+stationId+"/"+crypto.randomUUID()+".seperator";const {error:upError}=await supabaseClient.storage.from("nemawashi-radio-separators").upload(path,packed.blob,{contentType:"application/octet-stream",upsert:false});if(upError)throw upError;const {error:rowError}=await supabaseClient.from("nemawashi_radio_separators").insert({station_id:stationId,title:file.name.replace(/\.wav$/i,""),storage_path:path,duration_seconds:packed.duration,sort_order:nextSeparatorOrder});if(rowError){await supabaseClient.storage.from("nemawashi-radio-separators").remove([path]);throw rowError;}nextSeparatorOrder++;}
   dialog.close();resetForm();await loadStations();
  }catch(e){setError(e.message||"Unable to save this station.");}
  finally{button.disabled=false;button.textContent="Save station";}
 }
 $("#station-name").addEventListener("input",()=>{if(!editing)$("#station-slug").value=slugify($("#station-name").value);});
 $("#create-station").addEventListener("click",()=>user?openEditor():location.href="../login.html");
 $("#close-dialog").addEventListener("click",()=>dialog.close());$("#cancel-station").addEventListener("click",()=>dialog.close());form.addEventListener("submit",save);
 try{
  const {data}=await supabaseClient.auth.getUser();user=data.user||null;
  $("#account-status").textContent=user?(user.email||"Signed in"):"Not signed in";
  $("#login-link").textContent=user?"Open Nemawashi":"Sign in";$("#login-link").href=user?"../dashboard.html":"../login.html";
  await loadSources();await loadStations();
 }catch(e){console.error("Nemawashi Radio",e);grid.innerHTML='<div class="empty">Radio stations could not be loaded. '+esc(e.message||"Please try again later.")+'</div>';}
 supabaseClient.auth.onAuthStateChange(async()=>{const {data}=await supabaseClient.auth.getUser();user=data.user||null;$("#account-status").textContent=user?(user.email||"Signed in"):"Not signed in";loadStations().catch(console.error);});
});