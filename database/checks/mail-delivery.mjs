// Isolated transport contract. No network or provider credentials.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const source=readFileSync("app/api/sbo/delivery.ts","utf8");
const {manualDelivery,authDelivery,deliver,mailbox,fingerprint}=await import(
  "data:text/javascript;base64,"+Buffer.from(stripTypeScriptTypes(source)).toString("base64")
);
let called=0;
globalThis.fetch=async (url,options)=>{
  called++;
  assert.equal(url,"https://api.resend.com/emails");
  assert.equal(options.redirect,"error");
  assert.equal(options.headers["Idempotency-Key"],"sbo/sample");
  const content=JSON.parse(options.body);
  assert.deepEqual(content.to,["buyer@example.org"]);
  assert.equal(content.reply_to,"support@example.org");
  return Response.json({id:"synthetic-receipt"});
};
const env=process.env;
Object.assign(env,{VERCEL_ENV:"production",SBO_APP_ORIGIN:"https://orders.superstart.it",
  SBO_SUPABASE_URL:"https://cnwoqciqawlxfaakckfs.supabase.co",SBO_MAIL_MODE:"manual",
  SBO_MAIL_ENABLED:"true",SBO_AUTH_MAIL_ENABLED:"true",SBO_MAIL_AUTOMATIC_ENABLED:"false",
  SBO_RESEND_API_KEY:"fake",SBO_MAIL_FROM:"SuPeR <sender@example.org>",SBO_MAIL_REPLY_TO:"support@example.org"});
const send=(to="buyer@example.org",demo=false,subject="Demo")=>deliver(demo,"sbo/sample",to,{subject,text:"Test"});
assert.ok(manualDelivery(false)&&authDelivery());
for(const [k,v] of Object.entries({VERCEL_ENV:"preview",SBO_MAIL_MODE:"off",SBO_APP_ORIGIN:"https://example.org",SBO_MAIL_AUTOMATIC_ENABLED:"true",SBO_SUPABASE_URL:"http://127.0.0.1:58421"})){
  const prev=env[k]; env[k]=v;
  assert.ok(!manualDelivery(false)&&!authDelivery());await assert.rejects(send());env[k]=prev;
}
for(const k of ["SBO_MAIL_ENABLED","SBO_MAIL_AUTOMATIC_ENABLED","SBO_MAIL_FROM","SBO_MAIL_REPLY_TO","SBO_RESEND_API_KEY"]){
  const prev=env[k]; delete env[k];await assert.rejects(send());env[k]=prev;
}
for(const to of ["a@b.org,c@d.org","a@b.org\r\nBcc: other@example.org","name <test@example.org>",""]){
 assert.equal(mailbox(to),false);await assert.rejects(send(to));
}
await assert.rejects(send("fake@example.invalid"));
await assert.rejects(send(undefined,true));
await assert.rejects(send(undefined,false,"x\r\nBcc: other@example.org"));
assert.equal(called,0);
assert.notEqual(fingerprint(["one","x"]),fingerprint(["two","x"]));
assert.equal(await send(),"synthetic-receipt");assert.equal(called,1);
globalThis.fetch=async()=>Response.json({},{status:429});
await assert.rejects(send());
globalThis.fetch=async()=>Response.json({});
await assert.rejects(send());
console.log("Isolated mail flags, recipients, demo block, idempotency header and provider responses passed");
