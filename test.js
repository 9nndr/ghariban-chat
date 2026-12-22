'use strict';
// Two-client smoke test: join, match, message both ways, masking, game, skip.
const { server } = require('./server');
const assert = require('assert');

async function main() {
  await new Promise(r => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = async (p, b) => (await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();

  const a = await post('/api/join', { adult: true });
  const b = await post('/api/join', { adult: true });
  assert(a.id && b.id && a.id !== b.id, 'ids');
  const pa = await post('/api/poll', { id: a.id });
  const pb = await post('/api/poll', { id: b.id });
  assert(pa.matched && pb.matched, 'both matched');
  assert(pa.events.some(e => e.type === 'matched'), 'a matched event');

  await post('/api/action', { id: a.id, type: 'message', text: 'سلام يا غريب' });
  const pb2 = await post('/api/poll', { id: b.id });
  assert(pb2.events.some(e => e.type === 'message' && e.text.includes('سلام')), 'b got message');

  const masked = await post('/api/action', { id: b.id, type: 'message', text: 'كلمني 01001234567 أو https://example.com' });
  assert(masked.masked && !masked.text.includes('0100') && !masked.text.includes('example.com'), 'masking');

  await post('/api/action', { id: a.id, type: 'game_start', game: 'ttt' });
  await post('/api/poll', { id: a.id }); await post('/api/poll', { id: b.id });
  // role x is the second joiner (b) per server convention; try b first, fall back to a
  let mv = await post('/api/action', { id: b.id, type: 'ttt_move', cell: 4 });
  if (mv.error) mv = await post('/api/action', { id: a.id, type: 'ttt_move', cell: 4 });
  assert(mv.ok, 'ttt move');

  await post('/api/action', { id: a.id, type: 'skip' });
  const pb3 = await post('/api/poll', { id: b.id });
  assert(pb3.events.some(e => e.type === 'partner_left'), 'b notified of skip');

  // ---- reply, reactions, receipts, contact exchange, friend requests ----
  await post('/api/action', { id: a.id, type: 'end' });
  await post('/api/action', { id: b.id, type: 'end' });
  const a2 = await post('/api/join', { adult: true, me: 'meaaa111' });
  const b2 = await post('/api/join', { adult: true, me: 'mebbb222' });
  await post('/api/poll', { id: a2.id }); await post('/api/poll', { id: b2.id });
  const sent = await post('/api/action', { id: a2.id, type: 'message', text: 'الرسالة الأصلية' });
  assert(sent.ok && sent.id, 'message carries an id');
  const pb4 = await post('/api/poll', { id: b2.id });
  const got = pb4.events.find(e => e.type === 'message');
  assert(got && got.id === sent.id, 'the other side gets the same id');
  await post('/api/action', { id: b2.id, type: 'message', text: 'رد عليك', reply: { id: got.id, text: 'الرسالة الأصلية', who: 'in' } });
  const pa4 = await post('/api/poll', { id: a2.id });
  const repEv = pa4.events.find(e => e.type === 'message' && e.reply);
  assert(repEv && repEv.reply.id === sent.id && repEv.reply.who === 'out', 'reply reference relayed and flipped');
  await post('/api/action', { id: b2.id, type: 'react', msg_id: sent.id, emoji: '❤️' });
  const pa5 = await post('/api/poll', { id: a2.id });
  assert(pa5.events.some(e => e.type === 'reaction' && e.msg_id === sent.id && e.emoji === '❤️'), 'reaction relayed');
  await post('/api/action', { id: b2.id, type: 'receipt', ids: [sent.id], status: 'read' });
  const pa6 = await post('/api/poll', { id: a2.id });
  assert(pa6.events.some(e => e.type === 'receipt' && e.ids.includes(sent.id) && e.status === 'read'), 'read receipt relayed');
  const off = await post('/api/action', { id: a2.id, type: 'offer', platform: 'telegram', handle: '@secret_handle' });
  assert(off.ok && off.offer_id, 'offer created');
  const pb5 = await post('/api/poll', { id: b2.id });
  const offEv = pb5.events.find(e => e.type === 'offer');
  assert(offEv && !JSON.stringify(offEv).includes('secret_handle'), 'handle stays hidden in the offer event');
  const acc = await post('/api/action', { id: b2.id, type: 'offer_answer', offer_id: offEv.offer_id, accept: true });
  assert(acc.ok && acc.handle === '@secret_handle', 'handle revealed only on accept');
  const fr = await post('/api/friend', { me: 'meaaa111', action: 'request', to: 'mebbb222', name: 'غريب ١٢٣' });
  assert(fr.ok && fr.req_id, 'friend request stored');
  const listB = await post('/api/friends', { me: 'mebbb222' });
  assert(listB.incoming.length === 1 && listB.incoming[0].id === fr.req_id, 'request listed for the other side');

  const noAdult = await post('/api/join', {});
  assert(noAdult.error === 'adult_required', '18+ gate');

  console.log('ALL TESTS PASSED');
  server.close();
  process.exit(0);
}
main().catch(e => { console.error('TEST FAILED', e); process.exit(1); });
