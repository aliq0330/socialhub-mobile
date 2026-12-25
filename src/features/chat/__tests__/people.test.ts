import assert from 'node:assert/strict';
import { it } from 'node:test';

import { withSenders } from '../domain/people.ts';
import type { ChatMessage, ConversationMember } from '../types/index.ts';

const member = (id: string): ConversationMember => ({ userId: id, role: 'admin', username: id, displayName: null, avatarUrl: null, mutedUntil: null });
const from = (id: string | null) => ({ sender: id ? { id, username: id, displayName: id.toUpperCase(), avatarUrl: null } : null }) as ChatMessage;

it('whoever wrote has a name, each once, and the members stay as they were', () => {
  const members = [member('a')];
  assert.equal(withSenders(members, [from('a'), from(null)]), members);
  assert.deepEqual(withSenders(members, [from('b'), from('a'), from('b')]).map((m) => [m.userId, m.role]), [['a', 'admin'], ['b', 'member']]);
});
