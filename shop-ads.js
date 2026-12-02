(() => {"use strict";
const cfg={url:"https://bftgnubawqwvpbqkldpm.supabase.co",key:"sb_publishable_Uoky_Y8iSnzCu0wOa5_y-w_McGOJcJ4"};
const db=window.supabase.createClient(cfg.url,cfg.key),$=id=>document.getElementById(id),status=$("status");
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function say(t){status.textContent=t}
function dateVal(v){if(!v)return null;return new Date(v).toISOString()}
function localVal(v){if(!v)return "";const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function reset(){ $("ad-form").reset();$("ad-id").value="";$("sort").value="0";$("form-title").textContent="Create an ad";}
async function loadAds(){const {data,error}=await db.from("shop_ads").select("*").order("sort_order").order("created_at",{ascending:false});if(error){$("ads-list").textContent=error.message;return;}
$("ads-list").innerHTML=(data||[]).map(a=>'<div class="ad-row"><img src="'+esc(a.image_url)+'" alt=""><div><strong>'+esc(a.title)+'</strong><small>'+esc(a.placement)+' · '+(a.is_active?"Published":"Draft")+'</small></div><button data-edit="'+a.id+'">Edit</button></div>').join("")||'<p class="hint">No shop ads yet. Create your first banner.</p>';
$("ads-list").querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>edit(data.find(a=>a.id===b.dataset.edit))));
}
function edit(a){$("ad-id").value=a.id;$("title").value=a.title;$("image").value=a.image_url;$("link").value=a.link_url;$("placement").value=a.placement;$("starts").value=localVal(a.starts_at);$("ends").value=localVal(a.ends_at);$("sort").value=a.sort_order;$("active").checked=a.is_active;$("form-title").textContent="Edit ad";window.scrollTo({top:0,behavior:"smooth"});}
$("ad-form").addEventListener("submit",async e=>{e.preventDefault();const id=$("ad-id").value;const payload={title:$("title").value.trim(),image_url:$("image").value.trim(),link_url:$("link").value.trim(),placement:$("placement").value,starts_at:dateVal($("starts").value),ends_at:dateVal($("ends").value),sort_order:Number($("sort").value)||0,is_active:$("active").checked,updated_at:new Date().toISOString()};
const result=id?await db.from("shop_ads").update(payload).eq("id",id):await db.from("shop_ads").insert({...payload,created_by:(await db.auth.getUser()).data.user?.id});
if(result.error){say("Could not save ad: "+result.error.message);return;}say("Ad saved.");reset();loadAds();});
$("reset").addEventListener("click",reset);
async function init(){const {data:{session}}=await db.auth.getSession();if(!session){say("Please sign in to Nemawashi first, then reopen this page.");return;}
const {data:employees,error}=await db.from("employees").select("id,employee_roles(role_id,roles(slug))").eq("user_id",session.user.id).eq("active",true);
const authorized=!error&&(employees||[]).some(e=>(e.employee_roles||[]).some(er=>["super-administrator","administrator"].includes(er.roles?.slug)));
if(!authorized){say("Access restricted. This page is available to Nemawashi administrators only.");return;}
$("manager").classList.remove("hidden");say("Signed in · authorized staff access");loadAds();}
init();
})();