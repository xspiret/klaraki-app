import test from 'node:test';
import assert from 'node:assert/strict';
import { termOf } from '../src/lib/term.ts';
import { parseTable, checkRows } from '../src/lib/csv.ts';
const T = { adopted_on: '2026-11-20', term_ends_on: '2029-12-31' };
test('days together and days left', () => {
  const x = termOf(T, new Date(2026, 11, 31, 23, 50)); assert.equal(x.together, 41); assert.equal(x.left, 1096); assert.equal(x.state, 'active');
  assert.equal(x.together + x.left, x.total);
});
test('last day, day after, no end date', () => {
  assert.deepEqual([termOf(T, new Date(2029, 11, 31)).left, termOf(T, new Date(2029, 11, 31)).state], [0, 'ending']);
  assert.equal(termOf(T, new Date(2030, 0, 1)).state, 'ended'); assert.equal(termOf({ ...T, term_ends_on: null }).left, null);
});
test('spreadsheet paste', () => {
  const r = parseTable('Number;buyer_email;gift_note;term_ends_on\r\n5;a@b.gr;"one; ""two""\nthree";2029-12-31\n'); assert.equal(r[0].gift_note, 'one; "two"\nthree'); assert.deepEqual(checkRows(r), []);
  assert.equal(checkRows(parseTable('number\tterm_ends_on\nx\t2029-02-31')).length, 3);
});
