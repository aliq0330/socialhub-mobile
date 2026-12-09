// Part 2 of live_chat.mjs: groups, realtime, files, communities, notifications, limits.
export async function run(ctx) {
  const { A, B, C, D, sleep, until, uuid, track, code, created, files, DM } = ctx;
  let pass = 0, fail = 0;
  const check = (n, c, i = '') => { if (c) { pass++; console.log('  PASS', n); } else { fail++; console.log('  FAIL', n, JSON.stringify(i).slice(0, 300)); } };
  globalThis.__p2 = { get pass() { return pass; }, get fail() { return fail; } };
  let r;

  console.log('== group chat');
  r = await A.chat.createGroup({ title: 'Live test group', description: 'x', memberIds: [B.id, C.id] }); check('A creates a group with B and C', r.ok, r); const G = r.value; track(G);
  r = await A.chat.getConversation(G); check('A is owner, 3 members', r.ok && r.value.myRole === 'owner' && r.value.members.length === 3, r);
  r = await B.chat.getConversation(G); check('B is a member', r.ok && r.value.myRole === 'member', r);
  r = await A.chat.listMessages(G); check('group starts with the system message group_created', r.ok && r.value.items.some((m) => m.type === 'system' && m.system?.event === 'group_created'), r);
  r = await D.chat.getConversation(G); check('outsider D cannot open the group', !r.ok, r);
  r = await B.chat.addMembers(G, [D.id]); check('a plain member cannot add people', !r.ok, r);
  r = await A.chat.addMembers(G, [D.id]); console.log('  info: owner adding a non-friend D:', code(r));
  r = await A.chat.setRole(G, B.id, 'admin'); check('owner makes B admin', r.ok, r);
  r = await B.chat.setRole(G, C.id, 'admin'); check('admin cannot make admins (only the owner)', !r.ok, r);
  r = await B.chat.setRole(G, A.id, 'member'); check('admin cannot demote the owner', !r.ok, r);
  r = await C.chat.updateGroup(G, { title: 'renamed by C' }); check('a plain member cannot rename the group', !r.ok, r);
  r = await B.chat.updateGroup(G, { title: 'Renamed by B' }); check('an admin can rename it', r.ok, r);
  r = await B.chat.createInvite(G, 24, 1); check('admin creates a one-use invite (token returned once)', r.ok && typeof r.value === 'string' && r.value.length >= 20, r); const tok = r.value;
  r = await B.chat.listInvites(G); check('invite list never exposes the token', r.ok && r.value.length === 1 && !JSON.stringify(r.value).includes(tok), r);
  r = await D.chat.joinByInvite(tok); check('D (stranger) joins through the invite', r.ok, r);
  r = await D.chat.joinByInvite(tok); console.log('  info: same invite used again by D (already member):', code(r));
  r = await C.chat.joinByInvite('definitely-not-a-token'); check('an unknown token is refused', !r.ok, r);
  r = await A.chat.muteMember(G, D.id, 60); check('owner mutes D for 60 minutes', r.ok, r);
  r = await D.chat.send({ conversationId: G, type: 'text', content: 'muted?', clientId: uuid() }); check('a muted member cannot post', !r.ok, r);
  r = await A.chat.muteMember(G, D.id, 0); r = await D.chat.send({ conversationId: G, type: 'text', content: 'unmuted', clientId: uuid() }); check('after lifting the mute D can post', r.ok, r);
  r = await B.chat.removeMember(G, D.id); check('admin removes D', r.ok, r);
  r = await D.chat.send({ conversationId: G, type: 'text', content: 'still here?', clientId: uuid() }); check('removed D cannot post any more', !r.ok, r);
  r = await D.chat.listMessages(G); check('removed D can no longer read the group', !r.ok || r.value.items.length === 0, r);
  r = await C.chat.leaveGroup(G); check('C leaves', r.ok, r);
  r = await A.chat.leaveGroup(G); check('owner cannot just leave (must transfer first)', !r.ok, r);
  r = await A.chat.addMembers(G, [C.id]); check('owner re-adds C', r.ok, r);

  console.log('== realtime (real private Broadcast, 3 independent connections)');
  const evB = { created: [], updated: [], reaction: [], receipt: [], typing: [], status: [] };
  const evC = { created: [], updated: [], reaction: [], receipt: [], typing: [], status: [] };
  const handlers = (ev) => ({
    onMessageCreated: (m) => ev.created.push(m), onMessageUpdated: (m) => ev.updated?.push(m), onReaction: (e) => ev.reaction?.push(e),
    onReceipt: (e) => ev.receipt?.push(e), onMembership: () => {}, onTyping: (e) => ev.typing.push(e), onStatus: (s) => ev.status.push(s),
  });
  const subB = B.rt.subscribeConversation(G, B.id, handlers(evB));
  const subC = C.rt.subscribeConversation(G, C.id, handlers(evC));
  check('B subscribes to chat:<group>', await until(() => evB.status.includes('connected'), 12000), evB.status);
  check('C subscribes to chat:<group>', await until(() => evC.status.includes('connected'), 12000), evC.status);
  const evD = { created: [], typing: [], status: [] };
  const subD = D.rt.subscribeConversation(G, D.id, handlers(evD));
  await sleep(6000);
  check('D (not a member) never gets connected to the private topic', !evD.status.includes('connected'), evD.status);
  const t0 = Date.now(); const live1 = uuid();
  r = await A.chat.send({ conversationId: G, type: 'text', content: 'live hello', clientId: live1 }); check('A sends to the group', r.ok, r);
  check('B receives message_created in realtime', await until(() => evB.created.some((m) => m.id === live1)), evB.created.length);
  check('C receives message_created in realtime', await until(() => evC.created.some((m) => m.id === live1)), evC.created.length);
  console.log(`  info: send-to-receive about ${Date.now() - t0} ms (includes this sandbox proxy; not a real-world latency)`);
  check('D received nothing', evD.created.length === 0, evD.created);
  r = await B.chat.toggleReaction(live1, '🔥'); check('B reacts', r.ok, r);
  check('C gets the reaction event with the right emoji and user', await until(() => evC.reaction.some((e) => e.messageId === live1 && e.userId === B.id && e.emoji === '🔥' && e.added === true)), evC.reaction);
  subB.sendTyping(true);
  check('C sees B typing', await until(() => evC.typing.some((t) => t.userId === B.id && t.typing === true)), evC.typing);
  subB.sendTyping(false);
  check('C sees B stop typing', await until(() => evC.typing.some((t) => t.userId === B.id && t.typing === false)), evC.typing);
  r = await C.chat.markRead(G, 1000000); console.log('  info: marking read beyond the top:', code(r));
  const lastSeq = Math.max(0, ...((await C.chat.listMessages(G)).value?.items ?? []).map((m) => m.seq));
  await C.chat.markRead(G, lastSeq);
  check('B receives the receipt event', await until(() => evB.receipt.some((e) => e.userId === C.id)), evB.receipt);

  console.log('== reconnect catch-up');
  subB.close(); await sleep(800);
  const missed = [uuid(), uuid(), uuid()];
  for (const id of missed) await A.chat.send({ conversationId: G, type: 'text', content: 'while B was away ' + id.slice(0, 4), clientId: id });
  r = await B.chat.listMessages(G, { afterSeq: lastSeq }); check('after_seq returns exactly the 3 missed messages, oldest first', r.ok && r.value.items.length === 3 && r.value.items.every((m, i, a) => i === 0 || m.seq > a[i - 1].seq), r.ok ? { lastSeq, seqs: r.value.items.map((m) => [m.seq, m.type, (m.content ?? '').slice(0, 20)]) } : r);
  r = await B.chat.listMessages(G, { limit: 2 }); check('pagination: limit 2 has more', r.ok && r.value.items.length === 2 && r.value.hasMore === true, r);
  const first = r.value.items[0].seq;
  r = await B.chat.listMessages(G, { beforeSeq: first, limit: 50 }); check('pagination: older page ends before the cursor', r.ok && r.value.items.every((m) => m.seq < first), r);

  console.log('== removed member vs open subscription (known residual risk, measured)');
  await B.chat.removeMember(G, C.id);
  await sleep(500);
  await A.chat.send({ conversationId: G, type: 'text', content: 'after C was removed', clientId: uuid() });
  await sleep(3000);
  const leaked = evC.created.some((m) => m.content === 'after C was removed');
  console.log(`  info: removed member's still-open subscription received the next message: ${leaked} (documented residual risk until reconnect)`);
  subC.close(); subD.close();
  const evC2 = { created: [], updated: [], reaction: [], receipt: [], typing: [], status: [] };
  const subC2 = C.rt.subscribeConversation(G, C.id, handlers(evC2)); await sleep(6000);
  check('a fresh subscription by the removed member is refused', !evC2.status.includes('connected'), evC2.status);
  subC2.close(); subB.close();

  console.log('== files (real private buckets, real signed URLs)');
  const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082', 'hex');
  files.set('mem://a.png', PNG);
  r = await A.att.upload({ conversationId: DM, userId: A.id, file: { uri: 'mem://a.png', name: 'a.png', mime: 'image/png', size: PNG.length, width: 1, height: 1 } }); check('A uploads an image into the DM folder', r.ok, r);
  const up = r.ok ? r.value : null; if (up) created.files.push(up);
  r = await A.chat.send({ conversationId: DM, type: 'image', content: null, clientId: uuid(), files: [{ uri: 'mem://a.png', name: 'a.png', mime: 'image/png', size: PNG.length, width: 1, height: 1 }] });
  console.log('  info: send image through the service (uploads again):', code(r)); if (r.ok) { r.value.attachments.forEach((x) => created.files.push({ bucket: x.bucket, path: x.path })); check('image message carries one attachment', r.value.attachments.length === 1, r.value); }
  const urls = up ? await B.att.signedUrls([{ bucket: up.bucket, path: up.path }]) : {};
  check('B (member) gets a signed URL', Object.keys(urls).length === 1, urls);
  if (Object.keys(urls).length) { const res = await fetch(Object.values(urls)[0]); check('the signed URL serves the exact bytes', res.status === 200 && Buffer.from(await res.arrayBuffer()).equals(PNG), res.status); }
  const urlsD = up ? await D.att.signedUrls([{ bucket: up.bucket, path: up.path }]) : {};
  check('D (outsider) gets NO signed URL', Object.keys(urlsD).length === 0, urlsD);
  const direct = up ? await fetch(`https://pdpbrxwvgbejshnalryq.supabase.co/storage/v1/object/public/${up.bucket}/${up.path}`) : { status: 0 };
  check('the bucket is private: the public URL does not serve the file', direct.status !== 200, direct.status);
  r = await D.att.upload({ conversationId: DM, userId: D.id, file: { uri: 'mem://a.png', name: 'a.png', mime: 'image/png', size: PNG.length } }); check('D cannot upload into the DM folder', !r.ok, r);
  r = await A.att.upload({ conversationId: DM, userId: B.id, file: { uri: 'mem://a.png', name: 'a.png', mime: 'image/png', size: PNG.length } }); check("A cannot upload into B's sub-folder", !r.ok, r);
  r = await A.att.upload({ conversationId: DM, userId: A.id, file: { uri: 'mem://x.exe', name: 'x.exe', mime: 'application/x-msdownload', size: 10 } }); check('a disallowed type is refused before upload', !r.ok, r);
  r = await A.att.upload({ conversationId: DM, userId: A.id, file: { uri: 'mem://big', name: 'big.png', mime: 'image/png', size: 16 * 1024 * 1024 } }); check('an image over 15 MB is refused before upload', !r.ok, r);

  await communities(ctx, check);
  console.log('== notifications inbox');
  r = await B.chat.listNotifications(false); check('B has chat notifications', r.ok && r.value.length > 0, r);
  const n0 = r.ok ? r.value.length : 0;
  r = await B.chat.markNotificationsRead(null); check('B marks all read', r.ok, r);
  r = await B.chat.listNotifications(true); check('no unread left', r.ok && r.value.length === 0, r);
  r = await D.chat.listNotifications(false); check("D's inbox is separate", r.ok && !r.value.some((n) => n.conversationId === DM), r);
  r = await A.chat.registerPushToken('ExponentPushToken[live-test-token]', 'ios'); check('A registers a push token (stored only; nothing is sent)', r.ok, r);
  r = await D.client.from('push_tokens').select('*').eq('user_id', A.id); check("D cannot read A's push token (no SELECT grant at all)", !!r.error || r.data.length === 0, r);

  console.log('== rate limit');
  let limited = false; const burst = uuid();
  for (let i = 0; i < 40 && !limited; i++) { const x = await A.chat.send({ conversationId: DM, type: 'text', content: `burst ${i}`, clientId: uuid() }); if (!x.ok) limited = x.error.code; }
  check('a burst of messages eventually hits the rate limit with a stable code', !!limited, limited);
  console.log('  info: rate limit code:', limited);
}

async function communities(ctx, check) {
  const { A, B, C, D, sleep, until, uuid, code, created } = ctx;
  let r;
  console.log('== communities');
  r = await A.com.create({ name: 'Live Pixel ' + uuid().slice(0, 4), description: 'live test', category: 'gaming', visibility: 'public', rules: 'be kind' }); check('A creates a public community and gets the full card back', r.ok && r.value.myRole === 'owner' && r.value.name.startsWith('Live Pixel') && r.value.full === true, r);
  const P = r.value.id; created.communities.push(P);
  r = await A.com.listChannels(P); check('it starts with a default channel', r.ok && r.value.length >= 1, r); const general = r.value[0];
  r = await D.com.discover({ search: 'Live Pixel' }); check('a stranger finds the public community in Discover', r.ok && r.value.some((c) => c.id === P), r);
  r = await B.com.join(P); check('B joins the public community', r.ok, r);
  r = await B.com.join(P); console.log('  info: joining twice:', code(r));
  r = await B.com.listChannels(P); check('B sees the channel and may post', r.ok && r.value.some((c) => c.id === general.id && c.canPost), r);
  r = await B.chat.send({ conversationId: general.conversationId, type: 'text', content: 'hello channel', clientId: uuid() }); check('B posts in the channel through the shared message core', r.ok, r);
  r = await A.chat.listMessages(general.conversationId); check('A reads it in the channel', r.ok && r.value.items.some((m) => m.content === 'hello channel'), r);
  r = await B.com.createChannel(P, { name: 'sneaky', type: 'text' }); check('a member cannot create channels', !r.ok, r);
  r = await A.com.createChannel(P, { name: 'news', type: 'announcement' }); check('owner creates an announcement channel', r.ok, r); const newsId = r.value;
  r = await B.com.listChannels(P); const news = r.value.find((c) => c.id === newsId); check('B sees the announcement channel but cannot post', !!news && news.canPost === false, news);
  r = await B.chat.send({ conversationId: news.conversationId, type: 'text', content: 'spam', clientId: uuid() }); check('the server refuses a member posting into announcements', !r.ok, r);
  r = await A.chat.send({ conversationId: news.conversationId, type: 'text', content: 'welcome!', clientId: uuid() }); check('the owner can post announcements', r.ok, r);
  r = await A.com.createChannel(P, { name: 'staff', type: 'text', access: 'admins' }); const staffId = r.value;
  r = await B.com.listChannels(P); check('an admins-only channel is hidden from members', r.ok && !r.value.some((c) => c.id === staffId), r);
  r = await A.com.createChannel(P, { name: 'voice-lounge', type: 'voice' }); check('a voice channel can be created (infrastructure only)', r.ok, r);
  r = await A.com.setRole(P, B.id, 'moderator'); check('owner makes B a moderator', r.ok, r);
  r = await B.com.setRole(P, C.id, 'admin'); check('a moderator cannot assign roles', !r.ok, r);
  r = await B.com.kick(P, A.id); check('a moderator cannot kick the owner', !r.ok, r);
  r = await D.com.join(P); check('D joins', r.ok, r);
  r = await B.com.ban(P, D.id); console.log('  info: moderator banning a member:', code(r));
  r = await A.com.ban(P, D.id); check('owner bans D', r.ok, r);
  r = await D.com.join(P); check('a banned user cannot re-join', !r.ok, r);
  r = await D.chat.send({ conversationId: general.conversationId, type: 'text', content: 'banned post', clientId: uuid() }); check('a banned user cannot post', !r.ok, r);
  r = await A.com.unban(P, D.id); check('owner lifts the ban', r.ok, r);

  r = await A.com.create({ name: 'Live Private ' + uuid().slice(0, 4), category: 'tech', visibility: 'private' }); check('A creates a private community', r.ok, r);
  const Q = r.value.id; created.communities.push(Q);
  r = await D.com.get(Q); check('a stranger gets only the minimal card (full=false)', r.ok && r.value.full === false && !r.value.rules, r);
  r = await D.com.listChannels(Q); check('a stranger cannot list the private community channels', !r.ok || r.value.length === 0, r);
  r = await D.com.listMembers(Q); check('a stranger cannot list its members', !r.ok || r.value.length === 0, r);
  r = await D.com.join(Q); check('a private community cannot be joined directly', !r.ok, r);
  r = await D.com.requestJoin(Q, 'please'); check('D asks to join', r.ok, r);
  r = await A.com.listRequests(Q); check('owner sees the request', r.ok && r.value.length === 1, r); const reqId = r.value[0].id;
  r = await B.com.reviewRequest(reqId, true); check('a non-member cannot approve requests', !r.ok, r);
  r = await A.com.reviewRequest(reqId, true); check('owner approves', r.ok, r);
  r = await D.com.get(Q); check('D is now a member with the full card', r.ok && r.value.full === true && r.value.myStatus === 'active', r);
  r = await A.com.createInvite(Q, 24, 1); check('owner creates a community invite', r.ok && r.value.length >= 20, r); const itok = r.value;
  r = await C.com.previewInvite(itok); check('C previews the invite', r.ok, r);
  r = await C.com.joinByInvite(itok); check('C joins through the invite', r.ok, r);
  r = await B.com.joinByInvite(itok); check('the one-use invite is spent', !r.ok, r);
  r = await D.com.leave(Q); check('D leaves', r.ok, r);
  r = await A.com.leave(Q); check('the owner cannot leave without transferring', !r.ok, r);
  r = await A.com.transferOwnership(Q, C.id); check('owner transfers ownership to C', r.ok, r);
  r = await A.com.close(Q); check('the former owner can no longer close it', !r.ok, r);
  r = await C.com.close(Q); check('the new owner closes the community', r.ok, r);
  r = await D.client.from('communities').select('id').eq('id', P); check('direct table SELECT shows a public community card only through the policy', !r.error, r);
  r = await D.client.from('community_members').insert({ community_id: P, user_id: D.id, role: 'admin' }); check('nobody can insert themselves as admin through the table', !!r.error, r);
  r = await D.client.from('community_channels').update({ name: 'x' }).eq('id', general.id).select(); check('no direct UPDATE of channels', !!r.error || r.data.length === 0, r);
}
