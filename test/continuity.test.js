import test from "node:test";
import assert from "node:assert/strict";
import { sessionIndexSnapshot, continuityCapsule, continuityAudit, recoverContext } from "../src/continuity.js";
const capsule=()=>continuityCapsule({task_id:"vt123",session_ids:["claude-1","chatgpt-2"],created_at:"2026-10-29T07:00:00Z",objective:"Trust wiring",current_status:"draft",decisions:["No merge without signature"],blockers:["Missing verifier"],source_event_ids:["decision-1","blocker-2"]});
test("session snapshot preserves time, keywords and source IDs",()=>{const s=sessionIndexSnapshot({session_id:"s1",source:"claude",snapshot_at:"2026-10-29T07:00:00Z",sequence_no:2,keywords:["Dyade","Dyade"],event_ids:["evt1"]});assert.deepEqual(s.keywords,["Dyade"]);assert.match(s.content_digest,/^[a-f0-9]{64}$/);});
test("snapshots reject missing event anchors and invalid time",()=>{assert.throws(()=>sessionIndexSnapshot({session_id:"s",source:"chatgpt",snapshot_at:"bad",sequence_no:0,event_ids:["a"]}));assert.throws(()=>sessionIndexSnapshot({session_id:"s",source:"chatgpt",snapshot_at:"2026-10-29T07:00:00Z",sequence_no:0,event_ids:[]}));});
test("capsules require sessions and evidence",()=>{assert.throws(()=>continuityCapsule({task_id:"x",session_ids:[],created_at:"2026-10-29T07:00:00Z",objective:"x",current_status:"x",source_event_ids:["a"]}));assert.equal(capsule().session_ids.length,2);});
test("compacted critical blocker yields BLOCKED",()=>{const a=continuityAudit({capsule:capsule(),available_event_ids:["decision-1"],coverage:"COMPLETE"});assert.deepEqual(a.missing_event_ids,["blocker-2"]);assert.equal(a.readiness,"BLOCKED");assert.equal(a.execution_authorized,false);});
test("complete and partial coverage are distinct",()=>{const c=capsule();assert.equal(continuityAudit({capsule:c,available_event_ids:c.source_event_ids,coverage:"COMPLETE"}).readiness,"READY");assert.equal(continuityAudit({capsule:c,available_event_ids:c.source_event_ids}).readiness,"PARTIAL");});
test("recover missing blocker by anchored event ID",async()=>{const x=await recoverContext({capsule:capsule(),available_event_ids:["decision-1"],fetchEvent:async id=>({event_id:id,source_ref:{source:"dyade",session:"s1",event_id:id},kind:"message",occurred_at:"2026-10-29T07:00:00Z",payload:{text:"blocker"}})});assert.deepEqual(x.recovered.map(e=>e.event_id),["blocker-2"]);assert.equal(x.audit.readiness,"PARTIAL");});
test("reject mismatched recovered evidence",async()=>{const x=await recoverContext({capsule:capsule(),available_event_ids:["decision-1"],fetchEvent:async()=>({event_id:"wrong"})});assert.equal(x.audit.readiness,"BLOCKED");});
test("bounded recovery marks truncation",async()=>{const x=await recoverContext({capsule:capsule(),available_event_ids:[],maxEvents:1,fetchEvent:async id=>({event_id:id,source_ref:{source:"dyade",session:"s1",event_id:id},kind:"message",occurred_at:"2026-10-29T07:00:00Z",payload:{}})});assert.equal(x.truncated,true);assert.equal(x.audit.readiness,"BLOCKED");});
test("recovery rejects a source reference that does not repeat the requested ID",async()=>{const x=await recoverContext({capsule:capsule(),available_event_ids:["decision-1"],fetchEvent:async id=>({event_id:id,source_ref:{source:"dyade",session:"s1",event_id:"different"},kind:"message",occurred_at:"2026-10-29T07:00:00Z",payload:{}})});assert.equal(x.audit.readiness,"BLOCKED");});

test("reject tampered, missing or extended capsule digests before READY", async () => {
  const c = capsule();
  for (const invalid of [{ ...c, objective: "Changed" }, { ...c, content_digest: undefined }, { ...c, extra: "unanchored" }]) {
    assert.throws(() => continuityAudit({ capsule: invalid, available_event_ids: c.source_event_ids, coverage: "COMPLETE" }), /digest/);
    await assert.rejects(recoverContext({ capsule: invalid, available_event_ids: [], fetchEvent: async () => { throw Error("must not fetch"); } }), /digest/);
  }
});
