import test from 'node:test';
import assert from 'node:assert/strict';
import { mayReadMemory, filterMemoryForRequester, validateMemoryScope } from '../src/memory-scope.js';

const original = { scope:'pair', owner_user_id:'u1', owner_agent_id:'a1' };
const owner = { user_id:'u1', agent_id:'a1' };
const peer = { user_id:'u1', agent_id:'a2' };
const other = { user_id:'u2', agent_id:'a1' };
const outsider = { user_id:'u2', agent_id:'a2' };
test('owner pair is readable but never cross-agent even when approved', () => {
  assert.equal(mayReadMemory(original, owner), true);
  for (const recipient of [peer, other, outsider])
    assert.equal(mayReadMemory({...original, share_approved:true}, recipient), false);
});
test('user scope requires opt-in and same user', () => {
  const rec={...original, scope:'user'};
  assert.equal(mayReadMemory(rec, peer), false);
  assert.equal(mayReadMemory({...rec, share_approved:true}, peer), true);
  assert.equal(mayReadMemory({...rec, share_approved:true}, other), false);
});
test('agent scope does not leak to different agent', () => {
  const rec={...original, scope:'agent', share_approved:true};
  assert.equal(mayReadMemory(rec, other), true);
  assert.equal(mayReadMemory(rec, peer), false);
});
test('global requires opt-in and retraction takes precedence', () => {
  const rec={...original, scope:'global'};
  assert.equal(mayReadMemory(rec, outsider), false);
  assert.equal(mayReadMemory({...rec, share_approved:true}, outsider), true);
  assert.equal(mayReadMemory({...rec, share_approved:true, retracted:true}, owner), false);
});
test('missing identity and malformed scope fail closed', () => {
  assert.equal(mayReadMemory(original, {}), false);
  assert.equal(mayReadMemory(original, {...owner, agent_id:''}), false);
  assert.throws(() => validateMemoryScope({...original, scope:'everyone'}));
  assert.throws(() => validateMemoryScope({...original, share_approved:'yes'}));
  assert.throws(() => validateMemoryScope({...original, owner_user_id:undefined}));
});
test('mixed results exclude disallowed records', () => {
  const records=[original, {...original, scope:'user', share_approved:true}, {...original, scope:'global'}];
  assert.deepEqual(filterMemoryForRequester(records, peer), [records[1]]);
});
