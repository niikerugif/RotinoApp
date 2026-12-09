(function(){
var r=document.documentElement,b=document.getElementById("thm");
function set(t){r.dataset.theme=t;try{localStorage.setItem("rotino-theme",t)}catch(e){}var m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==="light"?"#efe9dc":"#080808"}
if(b)b.addEventListener("click",function(){set(r.dataset.theme==="light"?"dark":"light")});
try{var cf=window.ROTINO_CONFIG||{};if(cf.supabaseUrl||cf.apiUrl){var has=!!localStorage.getItem("rotino-token");for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^sb-.*-auth-token$/.test(k))has=true}
if(has){var app=function(a){return a.getAttribute("href").indexOf("index")>-1?"app/index.html":"/app/"};document.querySelectorAll('a[href*="modo=cadastro"]').forEach(function(a){a.textContent="Abrir o app";a.href=app(a)});document.querySelectorAll('a[href="/entrar/"],a[href="entrar/index.html"]').forEach(function(a){if(a.closest("header,nav"))a.style.display="none";else{a.textContent="Abrir o app";a.href=app(a)}})}}}catch(e){}
var n=document.getElementById("nav");function sc(){if(n)n.classList.toggle("sc",scrollY>8)}sc();addEventListener("scroll",sc,{passive:true});
var els=document.querySelectorAll(".rv");
if(!("IntersectionObserver" in window)){els.forEach(function(e){e.classList.add("in")});return}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}})},{threshold:.12});
els.forEach(function(e){io.observe(e)});
})();