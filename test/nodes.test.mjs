import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import hearthis from '../dist/nodes/Hearthis/Hearthis.node.js';
import trigger from '../dist/nodes/HearthisTrigger/HearthisTrigger.node.js';

const { nodeNameToToolName, NodeHelpers } = createRequire(import.meta.url)('n8n-workflow');
const node = { name: 'hearthis.at', type: 'n8n-nodes-hearthis.hearthis', typeVersion: 1, position: [0, 0], parameters: {}, id: '1' };

/** Runs the node with the API played by reply(method, url, options); every request is kept. */
async function run(parameters, reply, { items = 1, binary = {}, continueOnFail = false } = {}) {
	const requests = [];
	const context = {
		getNode: () => node,
		getInputData: () => Array.from({ length: items }, () => ({ json: {} })),
		getTimezone: () => 'Europe/Berlin',
		continueOnFail: () => continueOnFail,
		getNodeParameter(name, index, fallback, options) {
			const value = parameters[name] === undefined ? fallback : parameters[name];
			return options?.extractValue && value && typeof value === 'object' ? value.value : value;
		},
		helpers: {
			assertBinaryData: (index, name) => {
				if (!binary[name]) throw new Error(`no binary field ${name}`);
				return binary[name];
			},
			getBinaryDataBuffer: async (index, name) => binary[name].buffer,
			async httpRequestWithAuthentication(type, options) {
				assert.equal(type, 'hearthisApi');
				const url = String(options.url);
				requests.push({ method: options.method, url, qs: options.qs, body: options.body, headers: options.headers });
				return reply(options.method, url, options);
			},
		},
	};
	const [output] = await new hearthis.Hearthis().execute.call(context);
	return { output: output.map((item) => item.json), requests };
}

const sound = (id, more = {}) => ({ id: String(id), title: `Sound ${id}`, permalink_url: `https://hearthis.at/me/sound-${id}/`, user: { username: 'Me' }, ...more });
const link = (value) => ({ mode: 'url', value });
const form = (request) => Object.fromEntries(request.body);

test('upload sends sound, cover and fields in one private request', async () => {
	const { output, requests } = await run(
		{ resource: 'track', operation: 'upload', binaryPropertyName: 'data', title: '', private: true, additionalFields: { genre: 'techno', comments: false, release_at: '2027-01-10T20:00:00', coverBinaryPropertyName: 'cover' } },
		() => ({ files: [{ id: '7', full: sound(7) }] }),
		{ binary: { data: { fileName: 'Summer Mix.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('AUDIO') }, cover: { mimeType: 'image/png', fileExtension: 'png', buffer: Buffer.from('PNG') } } },
	);
	assert.equal(requests.length, 1);
	assert.equal(requests[0].url, 'https://xhr.hearthis.at/upload/');
	const sent = await new Response(requests[0].body, { headers: { 'content-type': requests[0].headers['Content-Type'] } }).formData();
	assert.equal(sent.get('private'), '1');
	assert.equal(sent.get('title'), 'Summer Mix');
	assert.equal(sent.get('comments'), '0');
	assert.equal(sent.get('release_at'), String(Date.parse('2027-01-10T19:00:00Z') / 1000));
	assert.equal(await sent.get('file').text(), 'AUDIO');
	assert.equal(sent.get('image').name, 'cover.png');
	assert.equal(sent.has('coverBinaryPropertyName'), false);
	assert.deepEqual(output, [{ id: '7', title: 'Summer Mix', url: 'https://hearthis.at/me/sound-7/', private: true }]);
});

test('a refused file is an error although the answer has status 200', async () => {
	await assert.rejects(
		run({ resource: 'track', operation: 'upload', binaryPropertyName: 'data' }, () => ({ files: [{ error: 'Duplicate content' }] }), { binary: { data: { fileName: 'a.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('x') } } }),
		/did not take the file: Duplicate content/,
	);
});

test('update sends only the given fields', async () => {
	const { output, requests } = await run(
		{ resource: 'track', operation: 'update', track: link('https://hearthis.at/me/mix/'), updateFields: { title: 'New', private: false, unpublish_at: '' } },
		() => ({ success: true, id: '7', waiting: true, track: sound(7) }),
	);
	assert.equal(`${requests[0].method} ${requests[0].url}`, 'POST https://api-v2.hearthis.at/me/mix/edit/');
	assert.deepEqual(form(requests[0]), { title: 'New', private: '0', unpublish_at: '' });
	assert.equal(output[0].waitingForApproval, true);
	await assert.rejects(run({ resource: 'track', operation: 'update', track: link('me/mix'), updateFields: {} }, () => ({})), /at least one field/);
});

test('an ID is resolved to the address of the sound', async () => {
	const reply = (method) => (method === 'GET' ? sound(7) : { success: true });
	const { output, requests } = await run({ resource: 'track', operation: 'delete', track: { mode: 'id', value: '7' } }, reply);
	assert.deepEqual(requests.map((request) => `${request.method} ${request.url}`), ['GET https://api-v2.hearthis.at/tracks/7/', 'DELETE https://api-v2.hearthis.at/me/sound-7/']);
	assert.deepEqual(output, [{ deleted: true }]);
	await assert.rejects(run({ resource: 'track', operation: 'delete', track: { mode: 'id', value: '7' } }, () => []), /no sound with the ID 7/);
});

test('nothing is sent for an address that is no sound', async () => {
	let called = false;
	await assert.rejects(run({ resource: 'track', operation: 'delete', track: link('https://example.com/a/b/') }, () => { called = true; }), /no link of a sound/);
	await assert.rejects(run({ resource: 'track', operation: 'delete', track: { mode: 'list', value: '' } }, () => { called = true; }), /Choose a sound/);
	assert.equal(called, false);
});

test('cover, sets and account reach their paths', async () => {
	const ok = () => ({ success: true });
	const calls = [
		[{ resource: 'track', operation: 'setCover', track: link('me/mix'), coverPropertyName: 'data' }, 'POST https://xhr.hearthis.at/me/mix/image/'],
		[{ resource: 'set', operation: 'addTrack', track: link('me/mix'), set: { mode: 'id', value: '5' } }, 'POST https://api-v2.hearthis.at/me/mix/sets/', { set: '5', on: '1' }],
		[{ resource: 'set', operation: 'removeTrack', track: link('me/mix'), set: { mode: 'list', value: '5' } }, 'POST https://api-v2.hearthis.at/me/mix/sets/', { set: '5', on: '0' }],
		[{ resource: 'set', operation: 'create', name: 'Summer' }, 'POST https://api-v2.hearthis.at/sets/', { new_set: 'Summer', privat: '1' }],
		[{ resource: 'account', operation: 'getStats', days: 7 }, 'GET https://api-v2.hearthis.at/my/stats/'],
		[{ resource: 'user', operation: 'get', profile: '@shawne' }, 'GET https://api-v2.hearthis.at/shawne/'],
	];
	for (const [parameters, expected, body] of calls) {
		const { requests } = await run(parameters, ok, { binary: { data: { mimeType: 'image/png', fileName: 'c.png', buffer: Buffer.from('x') } } });
		assert.equal(`${requests[0].method} ${requests[0].url}`, expected);
		if (body) assert.deepEqual(form(requests[0]), body);
	}
});

test('lists read pages, drop repeats and stop at the limit', async () => {
	const pages = (size) => (method, url, options) => (url.includes('userinfo') ? { username: 'me' } : options.qs.page <= 3 ? Array.from({ length: size }, (_, index) => sound(options.qs.page * 100 + index)) : []);
	const all = await run({ resource: 'track', operation: 'getAll', source: 'profile', returnAll: true }, pages(50));
	assert.equal(all.output.length, 150);
	assert.equal(all.requests[1].url, 'https://api-v2.hearthis.at/me/');
	const some = await run({ resource: 'track', operation: 'getAll', source: 'search', query: 'a&b', limit: 60 }, pages(50));
	assert.equal(some.output.length, 60);
	assert.equal(some.requests.length, 2);
	assert.equal(some.requests[0].qs.t, 'a&b');
	const same = await run({ resource: 'set', operation: 'getTracks', setLink: 'https://hearthis.at/set/5-1/', returnAll: true }, () => [sound(1)]);
	assert.equal(same.output.length, 1);
	assert.equal(same.requests[0].qs.per_page, 50);
});

test('errors speak plainly and carry no key', async () => {
	const failing = (status, data) => () => { throw Object.assign(new Error(`Request failed with status code ${status}`), { httpCode: String(status), response: { status, data } }); };
	const get = { resource: 'track', operation: 'get', track: link('me/mix') };
	await assert.rejects(run(get, failing(401, { error: 'invalid_token' })), /did not accept the API key/);
	await assert.rejects(run(get, failing(403, { code: 'premium_required', message: 'x' })), /needs a Premium account/);
	await assert.rejects(run(get, failing(403, { error: 'insufficient_scope', scope: 'write' })), /API key may not do this/);
	await assert.rejects(run(get, failing(429, {})), /Too many requests/);
	await assert.rejects(run(get, () => '<!DOCTYPE html>'), /web page instead of data/);
	await assert.rejects(run(get, () => ({ success: false, message: 'Not yours' })), /Not yours/);
	await assert.rejects(run(get, () => []), /does not exist or is private/);
	const { output } = await run(get, failing(429, {}), { items: 2, continueOnFail: true });
	assert.deepEqual(output, [{ error: 'Too many requests to hearthis.at' }, { error: 'Too many requests to hearthis.at' }]);
});

async function poll(parameters, staticData, tracks, mode = 'trigger') {
	const result = await new trigger.HearthisTrigger().poll.call({
		getNode: () => node,
		getMode: () => mode,
		getNodeParameter: (name) => parameters[name],
		getWorkflowStaticData: () => staticData,
		helpers: {
			returnJsonArray: (list) => list.map((json) => ({ json })),
			httpRequestWithAuthentication: async (type, options) => (String(options.url).includes('userinfo') ? { username: 'me' } : tracks),
		},
	});
	return result && result[0].map((item) => item.json.id);
}

test('the trigger reports new sounds oldest first and starts over for another profile', async () => {
	const staticData = {};
	const own = { watch: 'own', simplify: true };
	assert.equal(await poll(own, staticData, [sound(1)]), null);
	assert.deepEqual(await poll(own, staticData, [sound(1)], 'manual'), ['1']);
	assert.deepEqual(await poll(own, staticData, [sound(3), sound(2), sound(1)]), ['2', '3']);
	assert.equal(await poll(own, staticData, [sound(3), sound(2), sound(1)]), null);
	const other = { watch: 'other', profile: 'https://hearthis.at/shawne/', simplify: false };
	assert.equal(await poll(other, staticData, [sound(9), sound(8)]), null);
	assert.deepEqual(await poll(other, staticData, [sound(10), sound(9), sound(8)]), ['10']);
	await assert.rejects(poll({ watch: 'other', profile: '' }, {}, []), /Enter the name or the link/);
});

test('the automatic name of every tool survives the tool test of n8n', () => {
	// n8n names the tool with nodeNameToToolName(), its test dialog only replaces spaces: any other character finds no tool.
	const description = { ...new hearthis.Hearthis().description, name: 'hearthisTool', outputs: ['ai_tool'] };
	const names = [];
	for (const property of description.properties.filter((entry) => entry.name === 'operation')) {
		for (const resource of property.displayOptions.show.resource) {
			for (const { value } of property.options) names.push(NodeHelpers.makeNodeName({ resource, operation: value }, description));
		}
	}
	assert.ok(names.length >= 10, String(names.length));
	assert.ok(names.includes('Get many sounds in hearthis'), names.join(', '));
	for (const name of names) assert.equal(name.replaceAll(' ', '_'), nodeNameToToolName(name));
});
