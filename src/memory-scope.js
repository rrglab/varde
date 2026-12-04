/** Explicit cross-agent memory release boundary. Pure, fail-closed; not an authority grant. */
const scopes = new Set(['pair', 'user', 'agent', 'global']);
const identifier = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256 && !/\s/.test(value);

export function validateMemoryScope(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw Error('Invalid memory record');
  const { scope, owner_user_id, owner_agent_id } = record;
  if (!scopes.has(scope)) throw Error('Unknown memory scope');
  if (!identifier(owner_user_id) || !identifier(owner_agent_id)) throw Error('Memory owner missing');
  if (record.share_approved !== undefined && typeof record.share_approved !== 'boolean') throw Error('Invalid share approval');
  if (record.retracted !== undefined && typeof record.retracted !== 'boolean') throw Error('Invalid retraction');
  // Sharing is opt-in; merely classifying a record as user/agent/global never releases it.
  return record;
}

export function mayReadMemory(record, requester) {
  validateMemoryScope(record);
  if (!requester || typeof requester !== 'object' || Array.isArray(requester) ||
      !identifier(requester.user_id) || !identifier(requester.agent_id)) return false;
  if (record.retracted === true) return false;
  const sameUser = requester.user_id === record.owner_user_id;
  const sameAgent = requester.agent_id === record.owner_agent_id;
  if (sameUser && sameAgent) return true;
  if (record.share_approved !== true) return false;
  switch (record.scope) {
    case 'pair': return false;
    case 'user': return sameUser;
    case 'agent': return sameAgent;
    case 'global': return true;
    default: return false;
  }
}

export function filterMemoryForRequester(records, requester) {
  if (!Array.isArray(records)) throw Error('Invalid memory collection');
  return records.filter(record => mayReadMemory(record, requester));
}
