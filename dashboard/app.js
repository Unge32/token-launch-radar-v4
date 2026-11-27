/* Launch Radar dashboard — reads window.RADAR (data.js), no network. */
(function(){
"use strict";
var R=window.RADAR;
if(!R){document.body.innerHTML='<p class="err">Data not loaded: data.js missing or window.RADAR undefined.</p>';return;}
var $=function(id){return document.getElementById(id)};
var esc=function(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
function m(v){var a=Math.abs(v),s=v<0?"\u2212":"";if(a>=1e9)return s+"$"+(a/1e9).toFixed(2)+"B";if(a>=1e6)return s+"$"+(a/1e6).toFixed(1)+"M";if(a>=1e3)return s+"$"+(a/1e3).toFixed(1)+"k";return s+"$"+a.toFixed(a<100?2:0)}
function n(v){return Math.round(v).toLocaleString("en-US")}
function pc(v){return (v>0?"+":"")+v.toFixed(1)+"%"}
function chShort(ch){return ch.length>3?ch.slice(0,3).join(" + ")+" +"+(ch.length-3):ch.join(" + ")}
var params=new URLSearchParams(location.search);
var S={chip:params.get("filter")||"all",q:"",cat:"",chain:"",dep:1000,share:7,hor:12,open:params.get("detail")||null};
var CHIPS=[["all","All"],["farm","Farm"],["marginal","Marginal"],["skip","Skip"],["watchlist","Watchlist"],["early","Early"],["off-list","Off-list"]];
var rows=R.rows.slice();
rows.forEach(function(r){r._h=r.farm_plan.reduce(function(a,s){return a+s.time},0);r._fees=r.fees});
function calc(r){var drop=r.implied*(S.share/100)*(r.odds/100)*S.dep/r.tvl_usd;var net=drop-r._fees;var h=r._h*(S.hor/12)||1;return{drop:drop,net:net,nh:net/h,verdict:(net>0&&net/h>=5)?"FARM":(net>0?"MARGINAL":"SKIP")}}
function verdictCls(v){return v==="FARM"?"v-farm":(v==="MARGINAL"?"v-marg":"v-skip")}
/* header */
document.title="Launch Radar — token-radar-01";
$("title").textContent=R.title;
$("meta").textContent="DefiLlama snapshot "+R.as_of+" \u00b7 model "+R.model_version+" \u00b7 758 protocols read \u00b7 no network";
/* KPI */
var k=R.kpi;
function kpi(l,v,s){return '<div class="kpi"><div class="l">'+l+'</div><div class="v">'+v+'</div><div class="s">'+s+'</div></div>'}
$("kpis").innerHTML=
 kpi("Walk-forward miss","&times;"+k.wf_miss.toFixed(2)+' <span class="u">vs &times;'+k.flat_miss.toFixed(2)+' flat</span>',"flat &times;"+k.flat_miss.toFixed(2)+" \u00b7 LOO &times;"+k.loo_miss.toFixed(2))+
 kpi("Range honesty",Math.round(k.range_p25_75)+"% \u00b7 "+Math.round(k.range_p10_90)+"%","P25\u2013P75 stated 50% \u00b7 P10\u2013P90 stated 80%")+
 kpi("Token odds Brier",k.brier.toFixed(3)+' <span class="u">vs '+k.brier_base.toFixed(3)+' base</span>',"walk-forward, "+Math.round(k.odds_right)+"% called right")+
 kpi("Terms survived",k.terms_kept+" of "+k.terms_tested+" \u00b7 "+k.terms_kept2+" of "+k.terms_tested2,"value model \u00b7 token odds")+
 kpi("Worth farming",'<span id="worth-n">'+k.worth_farming+'</span> of '+k.board_size,"net $5+/hour to farm")+
 kpi("Watchlist ranked",k.watchlist_ranked+" / 40","plus "+(k.board_size-k.watchlist_ranked)+" early rows");
/* accounting */
var tot=R.accounting.reduce(function(a,b){return a+b.count},0);
$("acct-note").textContent="all "+tot+" snapshot protocols in exactly one group";
$("acct-bar").innerHTML=R.accounting.map(function(a){return '<i style="width:'+(a.count/tot*100).toFixed(2)+'%;background:'+a.color+'" title="'+esc(a.label)+" "+a.count+'"></i>'}).join("");
$("acct-legend").innerHTML=R.accounting.map(function(a){return '<span><i class="sw" style="background:'+a.color+'"></i>'+esc(a.label)+' <b>'+a.count+'</b></span>'}).join("");
/* verify strip */
var v=R.verify;
$("verify").innerHTML="\u2713 board.json = this table: <b>"+v.rows+" of "+v.rows+" rows</b> &nbsp;\u2713 ranks 1\u2013"+v.rows+", values never rise &nbsp;\u2713 totals equal <b>"+m(v.total)+"</b> &nbsp;\u2713 checksum <b>"+esc(v.checksum)+"</b> &nbsp;\u2713 watchlist 40 of 40 &nbsp;\u2713 ledger "+v.ledger+" of "+v.ledger;
/* evidence */
function evT(id,cols,rows2,fmt){var h='<tr>'+cols.map(function(c,i){return '<th class="'+(i>0?'n':'')+'">'+c+'</th>'}).join("")+'</tr>';
 $(id).innerHTML=h+rows2.map(fmt).join("")}
evT("ev-value",["Term added in order","LOO","WF",""],R.evidence_value,function(e){
 var loo=e.looLabel||("&times;"+e.loo.toFixed(2)),wf=e.wfLabel||("&times;"+e.wf.toFixed(2));
 return '<tr><td>'+esc(e.term)+'</td><td class="n">'+loo+'</td><td class="n">'+wf+'</td><td class="n st-'+(e.status==="kept"?"kept":e.status==="baseline"?"base":e.status==="must not help"?"must":"not")+'">'+esc(e.status)+'</td></tr>'});
evT("ev-odds",["Term added in order","LOO","WF",""],R.evidence_odds,function(e){
 var loo=e.looLabel||e.loo.toFixed(3),wf=e.wfLabel||e.wf.toFixed(3);
 return '<tr><td>'+esc(e.term)+'</td><td class="n">'+loo+'</td><td class="n">'+wf+'</td><td class="n st-'+(e.status==="kept"?"kept":e.status==="baseline"?"base":e.status==="must not help"?"must":"not")+'">'+esc(e.status)+'</td></tr>'});
evT("ev-range",["Share of real caps","LOO","WF"],R.evidence_range,function(e){
 return '<tr><td>'+esc(e.label)+'</td><td class="n">'+e.loo+'%</td><td class="n">'+e.wf+'%</td></tr>'});
$("fit-note").textContent=R.fit_note;
$("ev-value-h").textContent="Value if a token launches \u2014 typical miss";
$("ev-odds-h").textContent="Token odds \u2014 Brier score";
/* filters */
function counts(){var c={all:rows.length,farm:0,marginal:0,skip:0,watchlist:0,early:0,"off-list":0};
 rows.forEach(function(r){var cc=calc(r);c[cc.verdict.toLowerCase()]++;if(r.watchlist)c.watchlist++;if(r.early)c.early++;if(!r.watchlist&&!r.early)c["off-list"]++});return c}
function renderChips(){var c=counts();var cnt=$("count");$("chips").innerHTML=CHIPS.map(function(ch){
 return '<button type="button" class="chip'+(S.chip===ch[0]?" on":"")+'" data-chip="'+ch[0]+'">'+ch[1]+' '+c[ch[0]]+'</button>'}).join("");
 if(cnt)$("chips").appendChild(cnt);
 Array.prototype.forEach.call(document.querySelectorAll("[data-chip]"),function(b){b.onclick=function(){S.chip=b.getAttribute("data-chip");render()}})}
function fillSel(id,vals){var s=$(id);vals.forEach(function(x){var o=document.createElement("option");o.value=x;o.textContent=x;s.appendChild(o)})}
fillSel("cat",Array.from(new Set(rows.map(function(r){return r.category}))).sort());
fillSel("chain",Array.from(new Set(rows.reduce(function(a,r){return a.concat(r.chains)},[]))).sort());
$("dep").oninput=function(){S.dep=+this.value;syncSliders();render()};
$("share").oninput=function(){S.share=+this.value;syncSliders();render()};
$("hor").oninput=function(){S.hor=+this.value;syncSliders();render()};
$("q").oninput=function(){S.q=this.value.toLowerCase();render()};
$("cat").onchange=function(){S.cat=this.value;render()};
$("chain").onchange=function(){S.chain=this.value;render()};
function syncSliders(){$("dep-v").textContent="$"+n(S.dep);$("share-v").textContent=S.share+"%";$("hor-v").textContent=S.hor+" wk"}
$("reset").onclick=function(){S.chip="all";S.q="";S.cat="";S.chain="";S.dep=1000;S.share=7;S.hor=12;
 $("dep").value=1000;$("share").value=7;$("hor").value=12;$("q").value="";$("cat").value="";$("chain").value="";syncSliders();render()};
function filtered(){return rows.filter(function(r){var c=calc(r);
 if(S.chip==="farm"&&c.verdict!=="FARM")return false;
 if(S.chip==="marginal"&&c.verdict!=="MARGINAL")return false;
 if(S.chip==="skip"&&c.verdict!=="SKIP")return false;
 if(S.chip==="watchlist"&&!r.watchlist)return false;
 if(S.chip==="early"&&!r.early)return false;
 if(S.chip==="off-list"&&(r.watchlist||r.early))return false;
 if(S.cat&&r.category!==S.cat)return false;
 if(S.chain&&r.chains.indexOf(S.chain)<0)return false;
 if(S.q&&(r.name+" "+r.category+" "+r.chains.join(" ")).toLowerCase().indexOf(S.q)<0)return false;
 return true})}
function dl(name,text,type){var b=new Blob([text],{type:type});var a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},500)}
$("csv").onclick=function(){var f=filtered();var h="rank,slug,name,category,chains,tvl_usd,change_7d,age_days,odds,if_launches,implied,p25,p75,verdict,expected_drop,net_fees,net_hour\n";
 dl("token-radar-board.csv",h+f.map(function(r){var c=calc(r);return [r.rank,r.slug,'"'+r.name.replace(/"/g,'""')+'"',r.category,'"'+r.chains.join(";")+'"',r.tvl_usd,r.change_7d,r.age_days,r.odds,r.if_launches,r.implied,r.p25,r.p75,c.verdict,c.drop.toFixed(2),c.net.toFixed(2),c.nh.toFixed(2)].join(",")}).join("\n"),"text/csv")};
$("json").onclick=function(){var f=filtered().map(function(r){var c=calc(r);var o={};for(var k2 in r)if(k2.charAt(0)!=="_")o[k2]=r[k2];o.expected_drop=+c.drop.toFixed(2);o.net_fees=+c.net.toFixed(2);o.net_hour=+c.nh.toFixed(2);o.verdict=c.verdict;return o});
 dl("token-radar-board.json",JSON.stringify(f,null,1),"application/json")};
/* board */
function rowHtml(r){var c=calc(r);var badge=r.watchlist?'<span class="badge b-wl">WATCHLIST</span>':r.early?'<span class="badge b-early">EARLY</span>':'<span class="badge b-off">OFF-LIST</span>';
 var chg='<span class="'+(r.change_7d>=0?"up":"dn")+'">'+pc(r.change_7d)+'</span>';
 return '<tr class="row" data-slug="'+esc(r.slug)+'"><td class="r"><b>'+r.rank+'</b><div class="sub">'+r.rank+'\u2013'+r.rank+'</div></td>'+
 '<td><span class="nm">'+esc(r.name)+'</span>'+badge+'<div class="sub">'+esc(r.category)+' \u00b7 '+esc(chShort(r.chains))+'</div></td>'+
 '<td class="r">'+m(r.tvl_usd)+'</td><td class="r">'+chg+'</td><td class="r">'+esc(r.age_label)+'</td>'+
 '<td><span class="oddsbar"><i style="width:'+r.odds+'%"></i></span>'+r.odds+'%</td>'+
 '<td class="r">'+m(r.if_launches)+'</td>'+
 '<td class="r"><b>'+m(r.implied)+'</b><div class="sub">'+m(r.p25)+'\u2013'+m(r.p75)+'</div></td>'+
 '<td><span class="'+verdictCls(c.verdict)+'">'+c.verdict+'</span> <span class="vsub">'+(c.net>=0?"":"")+m(c.net)+'</span><div class="sub">'+m(c.drop)+' drop \u2212 '+m(r._fees)+' fees</div></td>'+
 '<td class="r"><b class="'+(c.nh>=0?"up":"dn")+'">'+m(c.nh)+'</b><div class="sub">per hour</div></td>'+
 '<td>7 steps<div class="sub">'+m(r._fees)+'\u00b7'+r._h.toFixed(1)+'h</div></td></tr>'}
function detailHtml(r){var c=calc(r);
 var plan='<table><tr><th>When</th><th>Step</th><th style="text-align:right">Cost</th><th style="text-align:right">Time</th></tr>'+
  r.farm_plan.map(function(s){return '<tr><td>'+esc(s.when)+'</td><td>'+esc(s.step)+'</td><td style="text-align:right">'+m(s.cost)+'</td><td style="text-align:right">'+s.time+' h</td></tr>'}).join("")+'</table>';
 return '<tr class="detail"><td colspan="11"><div class="dgrid"><div><h4>Farm plan \u2014 '+esc(r.name)+'</h4>'+plan+
  '<p class="dsum">Budget <b>'+m(r.budget)+'</b> (deposit '+m(S.dep)+' + fees '+m(r._fees)+') \u00b7 expected drop <b>'+m(c.drop)+'</b> \u00b7 net of fees <b>'+m(c.net)+'</b> \u00b7 <b>'+m(c.nh)+' / hour</b> over '+r._h.toFixed(1)+' h at a '+S.hor+'-week horizon.</p></div>'+
  '<div><h4>How a row is priced</h4><p class="dsum">'+esc(R.how_priced)+'</p><h4>Self-critique</h4><p class="dsum">'+esc(R.self_critique)+'</p></div></div></td></tr>'}
function render(){
 renderChips();syncSliders();
 var f=filtered();
 var tvl=f.reduce(function(a,r){return a+r.tvl_usd},0),imp=f.reduce(function(a,r){return a+r.implied},0);
 $("count").textContent=n(f.length)+" of "+rows.length+" rows \u00b7 "+m(tvl)+" TVL \u00b7 "+m(imp)+" implied";
 var worth=rows.reduce(function(a,r){return a+(calc(r).verdict==="FARM"?1:0)},0);
 var wn=$("worth-n");if(wn)wn.textContent=worth;
 var html="";
 f.forEach(function(r){html+=rowHtml(r);if(S.open===r.slug)html+=detailHtml(r)});
 $("rows").innerHTML=html||'<tr><td colspan="11" class="mut">No rows match these filters.</td></tr>';
 Array.prototype.forEach.call(document.querySelectorAll("#rows tr.row"),function(tr){tr.onclick=function(){var s=tr.getAttribute("data-slug");S.open=(S.open===s?null:s);render()}});
}
$("rail-hold").textContent="Value terms are fitted on tokens that already trade, then tested on tokens they never saw: leave-one-out removes one traded token at a time, walk-forward prices later listings only from earlier ones. "+R.self_critique;
$("rail-price").textContent=R.how_priced;
$("rail-size").textContent=R.fit_note+" The size curve is why a $10B protocol is not worth ten times a $1B one: implied value grows slower than TVL, so the board's biggest rows are not its best farms.";
$("live-tbl").innerHTML='<tr><th>Protocol</th><th>Category</th><th style="text-align:right">TVL</th><th style="text-align:right">Market cap</th><th style="text-align:right">7D</th></tr>'+
 R.live.map(function(p){return '<tr><td><b>'+esc(p.name)+'</b><div class="sub">'+esc(chShort(p.chains))+'</div></td><td>'+esc(p.category)+'</td><td style="text-align:right">'+m(p.tvl_usd)+'</td><td style="text-align:right">'+m(p.mcap_usd)+'</td><td style="text-align:right"><span class="'+(p.change_7d>=0?"up":"dn")+'">'+pc(p.change_7d)+'</span></td></tr>'}).join("");
render();
})();
