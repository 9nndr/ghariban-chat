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

  const noAdult = await post('/api/join', {});
  assert(noAdult.error === 'adult_required', '18+ gate');

  console.log('ALL TESTS PASSED');
  server.close();
  process.exit(0);
}
main().catch(e => { console.error('TEST FAILED', e); process.exit(1); });
