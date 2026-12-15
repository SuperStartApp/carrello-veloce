import { useState } from "react";
import { call, money, type Props, type Product } from "./model";
import { Orders } from "./orders";
import { ProductArt } from "./ProductArt";

export function AgentStudio(props: Props) {
 const {data,t,run,busy,reload}=props;
 const [tab,setTab]=useState("home"),[customer,setCustomer]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(0);
 const [result,setResult]=useState<{rows:Product[];count:number;customer:string}>({rows:[],count:0,customer:""});
 const [from,setFrom]=useState(""),[to,setTo]=useState("");
 const day=(date:string)=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(date));
 const today=day(new Date().toISOString());
 const orders=data.orders.filter(o=>(!from||day(o.created_at)>=from)&&(!to||day(o.created_at)<=to));
 const active=orders.filter(o=>o.status!=="cancelled");
 function load(id:string,term:string,pg:number) {
  if(!id)return;
  run(async()=>{const r=await call("agentCatalog",{org:data.org,customer:id,q:term,page:pg});setResult({...r,customer:id});setPage(pg);});
 }
 return <>
 <div className="row"><small>AGENT STUDIO</small><select aria-label={t("Azienda","Company")} value={data.org} onChange={e=>run(()=>reload(e.target.value))}>{data.orgs.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></div>
 <nav className="tabs">{[["home",t("Panoramica","Overview")],["clients",t("I miei clienti","My customers")],["orders",t("Ordini","Orders")],["catalog",t("Catalogo","Catalogue")]].map(([v,label])=><button key={v} aria-pressed={tab===v} onClick={()=>setTab(v)}>{label}</button>)}</nav>
 {(tab==="home"||tab==="orders")&&<div className="tools"><label>{t("Dal","From")}<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>{t("Al","To")}<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>}
 {tab==="home"&&<><div className="stats">{[[t("Clienti assegnati","Assigned customers"),data.clients.length],[t("Ordini ricevuti oggi","Orders received today"),data.orders.filter(o=>day(o.created_at)===today).length],[t("Ordini del periodo","Orders in period"),orders.length],[t("Valore non annullato","Non-cancelled total"),money(active.reduce((sum,o)=>sum+Number(o.total),0))]].map(([s,n])=><section key={s}><small>{s}</small><strong>{n}</strong></section>)}</div><Orders {...props} data={{...data,orders:orders.filter(o=>o.status==="submitted")}}/></>}
 {tab==="orders"&&<Orders {...props} data={{...data,orders}}/>}
 {tab==="clients"&&<><input type="search" className="finder" placeholder={t("Cerca cliente","Find customer")} value={q} onChange={e=>setQ(e.target.value)}/>{data.clients.filter(c=>c.name.toLowerCase().includes(q.toLowerCase())).map(c=><section key={c.id}><strong>{c.name}</strong><p>{[c.contact,c.email,c.phone,c.address].filter(Boolean).join(" · ")}</p><small>{t("Sconto generale","General discount")}: {c.discount??0}% · {t("Ultimo ordine","Last order")}: {data.orders.filter(o=>o.client_id===c.id).map(o=>o.created_at).sort().at(-1)?.slice(0,10)??"—"}</small><button disabled={!c.active||busy} onClick={()=>{setCustomer(c.id);setQ("");setTab("catalog");load(c.id,"",0);}}>{t("Prezzi riservati","Customer prices")}</button></section>)}</>}
 {tab==="catalog"&&<><div className="tools"><select aria-label={t("Cliente","Customer")} value={customer} disabled={busy} onChange={e=>{setCustomer(e.target.value);setQ("");setResult({rows:[],count:0,customer:""});load(e.target.value,"",0);}}><option value="">{t("Seleziona cliente","Select customer")}</option>{data.clients.filter(c=>c.active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><form onSubmit={e=>{e.preventDefault();load(customer,q,0);}}><div className="tools"><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder={t("Prodotto, SKU o categoria","Product, SKU or category")}/><button disabled={!customer||busy}>{t("Cerca","Search")}</button></div></form></div>{result.customer===customer&&customer&&<><div className="grid">{result.rows.map(p=><article key={p.id} className="product"><ProductArt image={p.image_url} name={p.name} category={p.category}/><small>{p.category} · {p.sku}</small><strong>{p.name}</strong><small>{p.packaging} · {p.unit}</small><span className="product-price">{money(p.price)} <small>+ {t("IVA","VAT")} {p.vat}%</small></span></article>)}</div><div className="tools"><button disabled={busy||page===0} onClick={()=>load(customer,q,page-1)}>←</button>{page+1} / {Math.max(1,Math.ceil(result.count/12))}<button disabled={busy||(page+1)*12>=result.count} onClick={()=>load(customer,q,page+1)}>→</button></div></>}</>}
 </>;
}
