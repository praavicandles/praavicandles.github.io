/* GST invoice: maths + printable layout. Used by the Orders app (preview) and /invoice/ (customer link).
   Praavi Candles by default. A Manashops shop sets SELLER from its own details; a shop with no GSTIN gets a plain Bill (no GST lines). */
(function(g){
const SELLER={trade:"Praavi Candles",legal:"ROWTHU PRAVALIKA",gstin:"37EBKPA2557M1ZB",state:"Andhra Pradesh",code:"37",phone:"+91 94937 35855",web:"praavi-candles.vercel.app"};
const RATE_GST=5;
const STATES=[["Andhra Pradesh","37"],["Telangana","36"],["Karnataka","29"],["Tamil Nadu","33"],["Kerala","32"],["Odisha","21"],["Maharashtra","27"],["Delhi","07"],["Gujarat","24"],["West Bengal","19"],["Uttar Pradesh","09"],["Rajasthan","08"],["Madhya Pradesh","23"],["Chhattisgarh","22"],["Bihar","10"],["Jharkhand","20"],["Punjab","03"],["Haryana","06"],["Himachal Pradesh","02"],["Jammu and Kashmir","01"],["Ladakh","38"],["Uttarakhand","05"],["Chandigarh","04"],["Goa","30"],["Puducherry","34"],["Assam","18"],["Arunachal Pradesh","12"],["Nagaland","13"],["Manipur","14"],["Mizoram","15"],["Tripura","16"],["Meghalaya","17"],["Sikkim","11"],["Andaman and Nicobar Islands","35"],["Lakshadweep","31"],["Dadra and Nagar Haveli and Daman and Diu","26"]];
const ALIAS={"ap":"Andhra Pradesh","andhra":"Andhra Pradesh","ts":"Telangana","hyderabad":"Telangana","bangalore":"Karnataka","bengaluru":"Karnataka","chennai":"Tamil Nadu","tn":"Tamil Nadu","mumbai":"Maharashtra","pune":"Maharashtra","kolkata":"West Bengal","orissa":"Odisha","new delhi":"Delhi"};
const stCode=s=>(STATES.find(x=>x[0]===s)||["","—"])[1];
function guessState(addr){const a=" "+String(addr||"").toLowerCase()+" ";
  for(const [n] of STATES)if(a.includes(n.toLowerCase()))return n;
  for(const k in ALIAS)if(new RegExp("[^a-z]"+k+"[^a-z]").test(a))return ALIAS[k];
  return "Andhra Pradesh"}
const r2=n=>Math.round((n+Number.EPSILON)*100)/100;
/* o: {items:[{name,price,qty}], total, gst_incl, buyer_state} */
function calc(o){
  const RATE=SELLER.gstin?RATE_GST:0,incl=o.gst_incl!==false, inter=(o.buyer_state||SELLER.state)!==SELLER.state;
  const lines=(o.items||[]).map(it=>{const qty=+it.qty||0, price=+it.price||0, amt=price*qty;
    const taxable=incl?r2(amt*100/(100+RATE)):amt;return{name:it.name,qty,rate:incl?r2(price*100/(100+RATE)):price,taxable}});
  const gross=lines.reduce((a,l)=>a+(+l.qty* (incl?0:0)),0);void gross;
  const itemsTaxable=r2(lines.reduce((a,l)=>a+l.taxable,0));
  const sum=(o.items||[]).reduce((a,it)=>a+(+it.price||0)*(+it.qty||0),0);
  /* coupon discount (₹ off the shown prices), taken off before GST */
  const disc=Math.min(Math.max(Math.round(+o.discount||0),0),sum), net=sum-disc;
  const taxable=!disc?itemsTaxable:incl?r2(net*100/(100+RATE)):r2(itemsTaxable-disc);
  const base=incl?net:taxable;
  const tax=incl?r2(net-taxable):r2(taxable*RATE/100);
  const exact=r2(taxable+tax), grand=Math.round(exact), round=r2(grand-exact);
  const cgst=inter?0:r2(tax/2), sgst=inter?0:r2(tax-cgst), igst=inter?tax:0;
  return{incl,inter,lines,taxable,tax,cgst,sgst,igst,round,grand,base,disc,itemsTaxable,discTaxable:r2(itemsTaxable-taxable),qty:lines.reduce((a,l)=>a+l.qty,0)};
}
/* Amount the customer owes for an order: invoice total if made, else by the current GST setting. */
function due(o,cfgIncl){return calc({items:o.items,discount:o.discount,buyer_state:o.buyer_state,gst_incl:o.inv_no?o.inv_gst_incl!==false:cfgIncl!==false}).grand}
const ONES=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"],TENS=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
function w2(n){return n<20?ONES[n]:TENS[Math.floor(n/10)]+(n%10?" "+ONES[n%10]:"")}
function w3(n){return (n>=100?ONES[Math.floor(n/100)]+" Hundred"+(n%100?" ":""):"")+(n%100?w2(n%100):"")}
function words(n){n=Math.round(+n||0);if(!n)return"Zero";const out=[];
  const cr=Math.floor(n/1e7);n%=1e7;const l=Math.floor(n/1e5);n%=1e5;const t=Math.floor(n/1e3);n%=1e3;
  if(cr)out.push(words(cr)+" Crore");if(l)out.push(w2(l)+" Lakh");if(t)out.push(w2(t)+" Thousand");if(n)out.push(w3(n));return out.join(" ")}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const m=n=>Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const dt=d=>{const x=d?new Date(String(d).slice(0,10)+"T00:00:00"):new Date();return x.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})};
const CSS=`.pi{--ink:#1C1C1E;--mut:#66606A;--ln:#E6DDE2;--br:#7A1F3D;background:#fff;color:var(--ink);font:13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Telugu",sans-serif;max-width:780px;margin:0 auto;padding:26px 26px 22px;border-radius:14px;box-shadow:0 4px 24px rgba(92,20,45,.12);color-scheme:light}
.pi *{box-sizing:border-box}.pi-hd{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:3px solid var(--br);padding-bottom:14px}
.pi-brand{font:700 24px/1.1 Georgia,"Times New Roman",serif;color:var(--br);letter-spacing:.3px}.pi-brand small{display:block;font:12px/1.5 system-ui,sans-serif;color:var(--mut);letter-spacing:0;margin-top:6px}
.pi-tt{text-align:right}.pi-tt b{display:block;font-size:17px;letter-spacing:1.5px;text-transform:uppercase;color:var(--br)}.pi-tt span{display:block;color:var(--mut);font-size:12px}.pi-tt .no{color:var(--ink);font-weight:700;font-size:14px;margin-top:4px}
.pi-pt{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:16px 0}.pi-box{background:#FBF6F8;border-radius:10px;padding:10px 12px}.pi-box h4{margin:0 0 4px;font-size:10.5px;letter-spacing:1.2px;text-transform:uppercase;color:var(--mut)}.pi-box p{margin:0}
.pi table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.pi th{font-size:10.5px;letter-spacing:.8px;text-transform:uppercase;color:#fff;background:var(--br);padding:7px 8px;text-align:right;font-weight:600}.pi th:first-child,.pi th:nth-child(2){text-align:left}
.pi td{padding:8px;border-bottom:1px solid var(--ln);text-align:right;vertical-align:top}.pi td:first-child{color:var(--mut);width:26px;text-align:left}.pi td:nth-child(2){text-align:left}.pi td small{color:var(--mut)}
.pi-sum{display:grid;grid-template-columns:1fr minmax(230px,300px);gap:18px;margin-top:14px;align-items:start}.pi-sum dl{margin:0;display:grid;grid-template-columns:1fr auto;gap:5px 14px;font-variant-numeric:tabular-nums}.pi-sum dt{color:var(--mut)}.pi-sum dd{margin:0;text-align:right}
.pi-sum .gt{border-top:2px solid var(--ink);padding-top:7px;font-weight:700;font-size:15.5px;color:var(--ink)}.pi-sum .bal{font-weight:700;color:var(--br)}
.pi-wd{font-size:12px;color:var(--mut)}.pi-wd b{color:var(--ink);font-weight:600}.pi-ft{display:flex;justify-content:space-between;gap:16px;align-items:flex-end;margin-top:26px;font-size:11.5px;color:var(--mut)}.pi-sig{text-align:right;color:var(--ink)}.pi-sig span{display:block;border-top:1px solid var(--ln);margin-top:34px;padding-top:4px;color:var(--mut);font-size:11px}
.pi-stamp{display:inline-block;margin-top:8px;padding:3px 10px;border:1.5px solid #1F7A4D;color:#1F7A4D;border-radius:999px;font-weight:700;font-size:11px;letter-spacing:1px}
@media (max-width:560px){.pi{padding:16px 13px;font-size:12px;border-radius:10px}.pi-pt,.pi-sum{grid-template-columns:1fr}.pi-brand{font-size:20px}.pi th:nth-child(4),.pi td:nth-child(4){display:none}.pi td,.pi th{padding:6px 5px}}
@media print{.pi{box-shadow:none;max-width:none;padding:0}}`;
function ensureCss(){if(typeof document==="undefined"||document.getElementById("pi-css"))return;const s=document.createElement("style");s.id="pi-css";s.textContent=CSS;document.head.appendChild(s)}
/* o: invoice data. sellerAddr, hsn from settings. draft=true shows "Preview" instead of number. */
function html(o,opt){ensureCss();opt=opt||{};const G=!!SELLER.gstin,RATE=G?RATE_GST:0,c=calc(o),hsn=o.hsn||opt.hsn||"3406",paid=+o.paid||0,bal=Math.max(c.grand-paid,0);
  const pos=(o.buyer_state||SELLER.state);
  return `<div class="pi">
  <div class="pi-hd"><div class="pi-brand">${esc(SELLER.trade)}<small>${esc(SELLER.legal)}<br>${esc(o.seller_addr||opt.addr||"")}${G?`<br>GSTIN <b style="color:#1C1C1E">${esc(SELLER.gstin)}</b> · State ${esc(SELLER.state)} (${esc(SELLER.code)})`:""}<br>${esc(SELLER.phone)}${SELLER.web?" · "+esc(SELLER.web):""}</small></div>
   <div class="pi-tt"><b>${G?"Tax Invoice":"Bill"}</b><span class="no">${o.inv_no?esc(o.inv_no):"Preview (no number yet)"}</span><span>Date: ${esc(dt(o.inv_date))}</span><span>Order: ${esc(o.code||"")}</span></div></div>
  <div class="pi-pt"><div class="pi-box"><h4>Bill to</h4><p><b>${esc(o.name||"Customer")}</b>${o.addr?"<br>"+esc(o.addr):""}${o.buyer_gstin?"<br>GSTIN "+esc(o.buyer_gstin):""}</p></div>
   ${G?`<div class="pi-box"><h4>Place of supply</h4><p><b>${esc(pos)} (${esc(stCode(pos))})</b><br>${c.inter?"Inter-state: IGST "+RATE+"%":"Within state: CGST "+RATE/2+"% + SGST "+RATE/2+"%"}<br>Reverse charge: No</p></div>`:""}</div>
  <table><thead><tr><th>#</th><th>Item</th><th>HSN</th><th>Qty</th><th>Rate</th><th>${G?"Taxable ₹":"Amount ₹"}</th></tr></thead><tbody>
  ${c.lines.map((l,i)=>`<tr><td>${i+1}</td><td>${esc(l.name)}<br><small>${l.qty} × ₹${m(l.rate)}</small></td><td>${esc(hsn)}</td><td>${l.qty} NOS</td><td>${m(l.rate)}</td><td>${m(l.taxable)}</td></tr>`).join("")}
  </tbody></table>
  <div class="pi-sum"><div class="pi-wd">Amount in words<br><b>Rupees ${esc(words(c.grand))} Only</b>${G&&c.incl?"<br><br>Prices include GST.":""}${paid&&!bal?'<br><span class="pi-stamp">PAID</span>':""}</div>
   <dl>${c.disc?`<dt>Items value</dt><dd>${m(c.itemsTaxable)}</dd><dt>Less: discount${o.coupon?" ("+esc(o.coupon)+")":""}</dt><dd>−${m(c.discTaxable)}</dd>`:""}${G?`<dt>Taxable value</dt><dd>${m(c.taxable)}</dd>
   ${c.inter?`<dt>IGST ${RATE}%</dt><dd>${m(c.igst)}</dd>`:`<dt>CGST ${RATE/2}%</dt><dd>${m(c.cgst)}</dd><dt>SGST ${RATE/2}%</dt><dd>${m(c.sgst)}</dd>`}`:""}
   ${c.round?`<dt>Round off</dt><dd>${c.round>0?"+":""}${m(c.round)}</dd>`:""}
   <dt class="gt">Total</dt><dd class="gt">₹${m(c.grand)}</dd>
   ${paid?`<dt>Paid</dt><dd>₹${m(paid)}</dd><dt class="bal">Balance due</dt><dd class="bal">₹${m(bal)}</dd>`:""}</dl></div>
  <div class="pi-ft"><div>Thank you for choosing ${esc(SELLER.trade)}.${G?"<br>Goods once sold can be exchanged only if damaged on arrival.":""}</div><div class="pi-sig">For ${esc(SELLER.trade)}<span>Authorised signatory</span></div></div>
  </div>`}
g.PraaviInvoice={SELLER,RATE:RATE_GST,STATES,stCode,guessState,calc,due,words,html,money:m,date:dt};
})(typeof window!=="undefined"?window:globalThis);
