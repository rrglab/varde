import { createHash, randomUUID } from "node:crypto";
const hash = x => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const unique = x => [...new Set(x)];
function verifyCapsule(capsule) {
  if (!capsule || typeof capsule !== "object" || Array.isArray(capsule)) throw Error("Invalid capsule");
  const { content_digest, ...record } = capsule;
  if (typeof content_digest !== "string" || !/^[0-9a-f]{64}$/.test(content_digest) ||
      hash(record) !== content_digest) throw Error("Invalid capsule content digest");
}
function list(x, name) { if (!Array.isArray(x) || x.some(v => typeof v !== "string" || !v.trim())) throw Error("Invalid " + name); return unique(x); }
function time(x) { if (typeof x !== "string" || !/Z|[+-]\d\d:\d\d$/.test(x) || !Number.isFinite(Date.parse(x))) throw Error("Invalid timestamp"); return new Date(x).toISOString(); }
export function sessionIndexSnapshot({session_id, source, snapshot_at, sequence_no, keywords=[], topics=[], entities=[], decisions=[], open_tasks=[], event_ids=[]}) {
  if (!session_id || !source || !Number.isSafeInteger(sequence_no) || sequence_no < 0) throw Error("Invalid session identity/sequence");
  if (!list(event_ids,"event_ids").length) throw Error("Source event anchors required");
  const record={schema:"varde.session-index.v1",snapshot_id:randomUUID(),session_id,source,snapshot_at:time(snapshot_at),sequence_no,keywords:list(keywords,"keywords").slice(0,30),topics:list(topics,"topics"),entities:list(entities,"entities"),decisions:list(decisions,"decisions"),open_tasks:list(open_tasks,"open_tasks"),event_ids:list(event_ids,"event_ids")};
  return {...record,content_digest:hash(record)};
}
export function continuityCapsule({task_id,session_ids,created_at,objective,current_status,decisions=[],blockers=[],open_tasks=[],next_action=null,working_state=null,source_event_ids=[],sequence_no=null}) {
  if (!task_id || !objective || !current_status || !list(session_ids,"session_ids").length || !list(source_event_ids,"source_event_ids").length) throw Error("Missing capsule identity/evidence");
  if(sequence_no!==null && (!Number.isSafeInteger(sequence_no) || sequence_no<0)) throw Error("Invalid capsule sequence");
  const record={schema:"varde.continuity-capsule.v1",capsule_id:randomUUID(),task_id,session_ids:list(session_ids,"session_ids"),created_at:time(created_at),objective,current_status,decisions:list(decisions,"decisions"),blockers:list(blockers,"blockers"),open_tasks:list(open_tasks,"open_tasks"),next_action,working_state,source_event_ids:list(source_event_ids,"source_event_ids"),...(sequence_no===null?{}:{sequence_no})};
  return {...record,content_digest:hash(record)};
}
export function continuityAudit({capsule,available_event_ids,critical_event_ids=capsule.source_event_ids,coverage="PARTIAL"}) {
  verifyCapsule(capsule);
  if (capsule.schema!=="varde.continuity-capsule.v1" || !["COMPLETE","PARTIAL","UNKNOWN"].includes(coverage)) throw Error("Invalid audit");
  const available=new Set(list(available_event_ids,"available_event_ids"));
  const critical=list(critical_event_ids,"critical_event_ids");
  if (critical.some(x=>!capsule.source_event_ids.includes(x))) throw Error("Unanchored critical event");
  const missing_event_ids=critical.filter(x=>!available.has(x));
  return {schema:"varde.continuity-audit.v1",capsule_id:capsule.capsule_id,coverage,missing_event_ids,readiness:missing_event_ids.length?"BLOCKED":coverage==="COMPLETE"?"READY":"PARTIAL",execution_authorized:false};
}
export async function recoverContext({capsule,available_event_ids,fetchEvent,maxEvents=50}) {
  if (typeof fetchEvent!=="function" || !Number.isSafeInteger(maxEvents) || maxEvents<1) throw Error("Invalid recovery");
  verifyCapsule(capsule);
  if (capsule.schema!=="varde.continuity-capsule.v1" || !Array.isArray(capsule.source_event_ids)) throw Error("Invalid capsule");
  const present=new Set(list(available_event_ids,"available_event_ids"));
  const missing=capsule.source_event_ids.filter(x=>!present.has(x));
  const recovered=[];
  for (const id of missing.slice(0,maxEvents)) {
    const event=await fetchEvent(id);
    const ref=event?.source_ref;
    if (event?.event_id===id && ref && typeof ref==="object" && ref.event_id===id &&
      typeof ref.source==="string" && typeof ref.session==="string" &&
      typeof event.kind==="string" && typeof event.occurred_at==="string" &&
      event.payload && typeof event.payload==="object" && !Array.isArray(event.payload)) recovered.push(event);
  }
  const audit=continuityAudit({capsule,available_event_ids:[...present,...recovered.map(x=>x.event_id)]});
  return {recovered,audit,unresolved_event_ids:audit.missing_event_ids,truncated:missing.length>maxEvents};
}

/** Prefer verified monotonic task progress over timestamps that can collide within one millisecond. */
export function selectLatestContinuityCapsule(evidence) {
  if (!Array.isArray(evidence)) throw Error("Invalid capsule evidence");
  const valid = [];
  for (const item of evidence) {
    const capsule = item?.payload;
    if (capsule?.schema !== "varde.continuity-capsule.v1") continue;
    try { verifyCapsule(capsule); } catch { continue; }
    valid.push(capsule);
  }
  valid.sort((a,b) => {
    if (a.task_id !== b.task_id) throw Error("Mixed task identities");
    if (a.sequence_no !== undefined && b.sequence_no !== undefined && a.sequence_no !== b.sequence_no)
      return b.sequence_no-a.sequence_no;
    if (a.source_event_ids.length !== b.source_event_ids.length)
      return b.source_event_ids.length-a.source_event_ids.length;
    return String(b.created_at).localeCompare(String(a.created_at));
  });
  return valid[0] || null;
}
