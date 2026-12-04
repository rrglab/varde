import {continuityCapsule,continuityAudit} from '../src/continuity.js';
const capsule=continuityCapsule({task_id:'demo',session_ids:['s1'],created_at:new Date().toISOString(),objective:'Test recovery',current_status:'open',source_event_ids:['e1']});
console.log(continuityAudit({capsule,available_event_ids:['e1'],coverage:'COMPLETE'}));
