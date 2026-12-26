import assert from 'node:assert/strict';
import { test } from 'node:test';
import helpers from '../dist/nodes/shared/helpers.js';
import state from '../dist/nodes/shared/newTracks.js';

const { parseTrack, parseProfile, parseSet, toUnixSeconds, multipart, simplifyTrack, formValue } = helpers;
const { newTracks } = state;
const node = { name: 'x', type: 'x', typeVersion: 1, position: [0, 0], parameters: {}, id: '1' };

test('a sound from a link or the value of the list', () => {
	assert.deepEqual(parseTrack('https://hearthis.at/shawne/summer-mix/?t=20'), { author: 'shawne', track: 'summer-mix' });
	assert.deepEqual(parseTrack('hearthis.at/shawne/summer-mix'), { author: 'shawne', track: 'summer-mix' });
	assert.deepEqual(parseTrack('shawne/summer-mix'), { author: 'shawne', track: 'summer-mix' });
	for (const wrong of ['', 'shawne', 'https://hearthis.at/shawne/', 'https://example.com/a/b/', 'https://hearthis.at/shawne/set/x/', '../../etc', 'a/b c']) {
		assert.equal(parseTrack(wrong), undefined, wrong);
	}
});

test('a profile from a name, @name or link', () => {
	for (const value of ['shawne', '@shawne', 'https://hearthis.at/shawne/', ' shawne ']) assert.equal(parseProfile(value), 'shawne', value);
	for (const wrong of ['', 'a b', '../x', 'https://example.com/shawne/']) assert.equal(parseProfile(wrong), undefined, wrong);
});

test('a set from both kinds of links', () => {
	assert.equal(parseSet('https://hearthis.at/set/91236-9020082/'), '91236-9020082');
	assert.equal(parseSet('https://hearthis.at/shawne/set/summer/'), 'summer');
	assert.equal(parseSet('91236-9020082'), '91236-9020082');
	assert.equal(parseSet('https://hearthis.at/shawne/mix/'), undefined);
	assert.equal(parseSet('https://example.com/set/x/'), undefined);
});

test('dates without an offset are read in the time zone of the workflow', () => {
	const at = (value, zone) => new Date(Number(toUnixSeconds(value, zone, node, 0)) * 1000).toISOString();
	assert.equal(at('2027-01-10T20:00:00', 'Europe/Berlin'), '2027-01-10T19:00:00.000Z');
	assert.equal(at('2027-07-10T20:00:00', 'Europe/Berlin'), '2027-07-10T18:00:00.000Z');
	assert.equal(at('2027-07-10 20:00:00', 'America/New_York'), '2027-07-11T00:00:00.000Z');
	assert.equal(at('2027-07-10', 'UTC'), '2027-07-10T00:00:00.000Z');
	assert.equal(at('2027-07-10T20:00:00+05:30', 'Europe/Berlin'), '2027-07-10T14:30:00.000Z');
	assert.equal(at('2027-07-10T20:00:00Z', 'Europe/Berlin'), '2027-07-10T20:00:00.000Z');
	// the hours around the change to summer time
	assert.equal(at('2027-03-28T01:30:00', 'Europe/Berlin'), '2027-03-28T00:30:00.000Z');
	assert.equal(at('2027-03-28T03:30:00', 'Europe/Berlin'), '2027-03-28T01:30:00.000Z');
	assert.throws(() => toUnixSeconds('soon', 'UTC', node, 0), /is no date/);
});

test('a multipart body a server reads back unchanged', async () => {
	const { body, contentType } = multipart(
		{ title: 'Größe "x"\r\nX: y', private: '1' },
		[{ name: 'file', fileName: 'a"b\r\nc.mp3', mimeType: 'audio/mpeg\r\nX: 1', data: Buffer.from([0, 13, 10, 255]) }],
		'bound',
	);
	const form = await new Response(body, { headers: { 'content-type': contentType } }).formData();
	assert.equal(form.get('title'), 'Größe "x"\r\nX: y');
	assert.equal(form.get('private'), '1');
	assert.deepEqual([...new Uint8Array(await form.get('file').arrayBuffer())], [0, 13, 10, 255]);
	assert.equal(form.get('file').type, 'application/octet-stream');
	assert.equal([...form.keys()].length, 3);
});

test('form values and the simplified sound', () => {
	assert.deepEqual([true, false, ['a', 'b'], 5, undefined].map(formValue), ['1', '0', 'a,b', '5', '']);
	const track = simplifyTrack({ id: '1', title: 'T', duration: '60', release_timestamp: 1798250594, playback_count: '3', user: { username: 'U' } });
	assert.equal(track.releasedAt, '2026-12-26T02:03:14.000Z');
	assert.equal(track.duration, 60);
	assert.ok(Object.keys(track).length <= 10);
	assert.equal(simplifyTrack({ id: '1' }).releasedAt, null);
});

const list = (...ids) => ids.map((id) => ({ id: String(id), private: '0' }));
const idsOf = (result) => result.fresh.map((track) => track.id);

test('the first look reports nothing, a new sound is reported once', () => {
	const first = newTracks(list(3, 2, 1), {}, 50);
	assert.deepEqual(idsOf(first), []);
	const second = newTracks(list(5, 4, 3, 2, 1), first.state, 50);
	assert.deepEqual(idsOf(second), ['5', '4']);
	assert.deepEqual(idsOf(newTracks(list(5, 4, 3, 2, 1), second.state, 50)), []);
});

test('an empty profile reports its first sound', () => {
	assert.deepEqual(idsOf(newTracks(list(1), newTracks([], {}, 50).state, 50)), ['1']);
});

test('a deleted sound does not make an older one new', () => {
	const first = newTracks(list(5, 4, 3), {}, 3);
	const second = newTracks(list(5, 3, 2), first.state, 3);
	assert.deepEqual(idsOf(second), []);
	assert.deepEqual(idsOf(newTracks(list(6, 5, 3), second.state, 3)), ['6']);
});

test('an empty answer in between reports nothing afterwards', () => {
	const first = newTracks(list(5, 4, 3), {}, 3);
	const gap = newTracks([], first.state, 3);
	assert.deepEqual(idsOf(gap), []);
	assert.deepEqual(idsOf(newTracks(list(5, 4, 3), gap.state, 3)), []);
	assert.deepEqual(idsOf(newTracks(list(5, 3, 2), gap.state, 3)), []);
});

test('a private sound counts when it is published', () => {
	const hidden = { id: '9', private: '1' };
	const first = newTracks([hidden, ...list(1)], {}, 50);
	assert.deepEqual(idsOf(newTracks([hidden, ...list(1)], first.state, 50)), []);
	assert.deepEqual(idsOf(newTracks(list(9, 1), first.state, 50)), ['9']);
});
