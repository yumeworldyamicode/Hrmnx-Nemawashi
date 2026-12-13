(()=>{const root=document.getElementById("im-artists-list"),client=window.supabaseClient,esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));async function start(){const [{data:artists,error:ae},{data:profiles,error:pe}]=await Promise.all([client.from("in_music_verified_artists").select("user_id,artist_name").eq("verified",true).order("name"),client.from("in_music_public_profiles").select("user_id,username,display_name,avatar_url,bio")]);if(ae)throw ae;if(pe)throw pe;const byId=new Map((profiles||[]).map(p=>[p.user_id,p]));const rows=(artists||[]).map(a=>({...a,profile:byId.get(a.user_id)})).filter(a=>a.profile);if(!rows.length){root.innerHTML='<div class="im-state">No verified artist channels are available yet.</div>';return;}const cards=await Promise.all(rows.map(async a=>{const {data:count,error}=await client.rpc("in_music_channel_follower_count",{target_user:a.user_id});if(error)throw error;const p=a.profile;return '<a class="im-artist-card" href="artist.html?u='+encodeURIComponent(p.username)+'">'+(p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':'<span class="im-artist-avatar-fallback">'+esc((a.artist_name||p.display_name||"A").slice(0,1).toUpperCase())+'</span>')+'<div><small><svg class="im-icon"><use href="icons.svg#verified"></use></svg> VERIFIED ARTIST</small><h2>'+esc(a.artist_name)+'</h2><p>@'+esc(p.username)+'</p><span>'+Number(count||0).toLocaleString()+' followers</span></div><svg class="im-icon im-artist-arrow"><use href="icons.svg#arrow-right"></use></svg></a>';}));root.innerHTML=cards.join("");}start().catch(e=>root.innerHTML='<div class="im-state">'+esc(e.message||"Could not load artists.")+'</div>');})();
// Hrmnx home-artist directory, OCO releases and upcoming countdowns.
(async()=>{
 const root=document.getElementById("im-home-artists-list"),releaseRoot=document.getElementById("im-home-releases"),client=window.supabaseClient;
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 if(!root)return;
 const coverUrl=path=>!path?null:/^https?:\/\//i.test(path)?path:client.storage.from("in-music-artwork").getPublicUrl(path).data.publicUrl;
 try{
  const [{data:artists,error:ae},{data:legacyReleases,error:le},{data:ocoReleases,error:oe}]=await Promise.all([
   client.from("artists").select("id,artist_name:name,slug,description,avatar_url,artist_type:in_home_artist_type").eq("is_in_home_artist",true).eq("in_home_is_active",true).order("name"),
   client.from("in_music_home_releases").select("id,artist_id,title,release_type,release_date,cover_url,description").order("release_date"),
   client.from("oco_releases").select("id,artist_id,title,release_type,release_date,cover_path,description").eq("status","distributed").order("distributed_at",{ascending:false})
  ]);
  if(ae)throw ae;if(le)throw le;if(oe)throw oe;
  const allReleases=[...(legacyReleases||[]).map(r=>({...r,cover:coverUrl(r.cover_url)})),...(ocoReleases||[]).map(r=>({...r,cover:coverUrl(r.cover_path),distributed:true}))];
  root.innerHTML=artists?.length?'<div class="im-home-artist-list">'+artists.map(a=>'<a class="im-home-artist-card" href="#home-songs-'+encodeURIComponent(a.slug)+'">'+(a.avatar_url?'<img src="'+esc(a.avatar_url)+'" alt="">':'<span class="im-artist-avatar-fallback">'+esc((a.artist_name||"A").slice(0,1))+'</span>')+'<div><h3>'+esc(a.artist_name)+'</h3><p>HRMNX HOME ARTIST · '+esc((a.artist_type||"solo").toUpperCase())+'</p><p>'+esc(a.description)+'</p></div></a>').join("")+'</div>':'<div class="im-state">Home artists will appear here.</div>';
  if(!allReleases.length){releaseRoot.innerHTML="";return;}
  releaseRoot.innerHTML='<div class="im-artists-section-head"><p class="im-eyebrow">ALBUMS & RELEASES</p><h2>Albums & releases</h2></div><div class="im-home-releases">'+allReleases.map(r=>{const date=r.release_date?new Date(r.release_date):null,delta=date?date.getTime()-Date.now():-1,count=delta>0?Math.ceil(delta/86400000):0,artist=artists.find(a=>a.id===r.artist_id);return '<article class="im-home-release">'+(r.cover?'<img src="'+esc(r.cover)+'" alt="">':'')+'<small class="im-eyebrow">'+esc(artist?.artist_name||"HRMNX ARTIST")+' · '+esc((r.release_type||"release").toUpperCase())+'</small><h3>'+esc(r.title)+'</h3><p>'+(date?date.toLocaleDateString(undefined,{year:"numeric",month:"long",day:"numeric"}):"Release date not set")+'</p><div class="im-release-countdown">'+(delta>0?count+' DAY'+(count===1?'':'S')+' UNTIL RELEASE':'OUT NOW')+'</div></article>';}).join("")+'</div>';
  const updateCountdowns=()=>releaseRoot.querySelectorAll(".im-home-release").forEach((card,i)=>{const r=allReleases[i],date=r.release_date?new Date(r.release_date):null,delta=date?date.getTime()-Date.now():-1,days=Math.ceil(delta/86400000),node=card.querySelector(".im-release-countdown");if(node)node.textContent=delta>0?days+' DAY'+(days===1?'':'S')+' UNTIL RELEASE':'OUT NOW';});
  updateCountdowns();setInterval(updateCountdowns,60000);
 }catch(e){root.innerHTML='<div class="im-state">'+esc(e.message||"Could not load home artists.")+'</div>';if(releaseRoot)releaseRoot.innerHTML="";}
})();

(async()=>{
const client=window.supabaseClient,root=document.getElementById("im-home-artists-list");
if(!root)return;
try{
 const [{data:artists,error:a},{data:songs,error:s}]=await Promise.all([
  client.from("artists").select("id,artist_name:name").eq("is_in_home_artist",true).eq("in_home_is_active",true).order("name"),
  client.from("in_music_home_songs").select("artist_id,title,dem_slug").order("created_at",{ascending:false})
 ]);
 if(a)throw a;if(s)throw s;
 const section=document.createElement("section");section.className="im-home-song-directory";
 const header=document.createElement("div");header.className="im-artists-section-head";
 header.innerHTML="<p class='im-eyebrow'>HOME ARTIST CATALOGUE</p><h2>Songs</h2>";section.append(header);
 (artists||[]).forEach(artist=>{
  const items=(songs||[]).filter(song=>song.artist_id===artist.id);
  const block=document.createElement("div");block.className="im-home-song-list";block.id="home-songs-"+artist.slug;
  const h=document.createElement("h3");h.textContent=artist.artist_name+" · Songs";block.append(h);
  if(items.length){const ul=document.createElement("ul");items.forEach(song=>{const li=document.createElement("li");li.textContent=song.title;ul.append(li);});block.append(ul);}
  else{const p=document.createElement("p");p.textContent="No generated songs yet.";block.append(p);}
  section.append(block);
 });
 root.after(section);
}catch(e){console.warn("Home song listing unavailable",e);}
})();
