import type { IDataObject, IExecuteFunctions, RequestPath } from 'n8n-workflow';
import { NodeOperationError, requestPath } from 'n8n-workflow';

import type { FilePart, TrackAddress } from '../shared/helpers';
import {
	formValue,
	multipart,
	parseProfile,
	parseSet,
	parseTrack,
	simplifySet,
	simplifyTrack,
	simplifyUser,
	toUnixSeconds,
	trackPath,
} from '../shared/helpers';
import { hearthisRequest } from '../shared/transport';

const PAGE_SIZE = 50;
/** The API lists at most 1,000 sounds of a profile or a set. */
const MAX_PAGES = 40;
const DATE_FIELDS = ['release_at', 'unpublish_at'];

/** The profile address of the API key's account. */
export async function ownProfile(this: IExecuteFunctions, itemIndex: number): Promise<string> {
	const account = await hearthisRequest.call<
		IExecuteFunctions,
		['GET', RequestPath, { itemIndex: number }],
		Promise<IDataObject>
	>(this, 'GET', requestPath`/oauth/userinfo/`, { itemIndex });
	return String(account.username);
}

async function profileOrOwn(this: IExecuteFunctions, itemIndex: number): Promise<string> {
	const value = (this.getNodeParameter('profile', itemIndex, '') as string).trim();
	if (value === '') {
		return ownProfile.call(this, itemIndex);
	}
	const profile = parseProfile(value);
	if (!profile) {
		throw new NodeOperationError(this.getNode(), `"${value}" is no profile of hearthis.at`, {
			itemIndex,
		});
	}
	return profile;
}

async function selectedTrack(this: IExecuteFunctions, itemIndex: number): Promise<TrackAddress> {
	const { mode, value } = this.getNodeParameter('track', itemIndex) as {
		mode: string;
		value: string | number;
	};
	const text = String(value ?? '').trim();
	if (mode === 'id' || /^\d+$/.test(text)) {
		if (!/^\d+$/.test(text)) {
			throw new NodeOperationError(this.getNode(), 'The ID of a sound is a number', { itemIndex });
		}
		const found = (await hearthisRequest.call(this, 'GET', requestPath`/tracks/${text}/`, {
			itemIndex,
		})) as IDataObject | [];
		const address = Array.isArray(found)
			? undefined
			: parseTrack(String(found.permalink_url ?? ''));
		if (!address) {
			throw new NodeOperationError(
				this.getNode(),
				`There is no sound with the ID ${text}, or it is private`,
				{ itemIndex },
			);
		}
		return address;
	}
	const address = parseTrack(text);
	if (!address) {
		throw new NodeOperationError(
			this.getNode(),
			text === '' ? 'Choose a sound' : `"${text}" is no link of a sound on hearthis.at`,
			{ itemIndex },
		);
	}
	return address;
}

/** Reads page after page until the limit, an empty page or the end the API sets. */
async function listAll(
	this: IExecuteFunctions,
	path: RequestPath,
	qs: IDataObject,
	limit: number,
	itemIndex: number,
	sizeName: 'count' | 'per_page' = 'count',
): Promise<IDataObject[]> {
	const found = new Map<string, IDataObject>();
	for (let page = 1; page <= MAX_PAGES && found.size < limit; page++) {
		const entries = (await hearthisRequest.call(this, 'GET', path, {
			qs: { ...qs, page, [sizeName]: PAGE_SIZE },
			itemIndex,
		})) as IDataObject[] | IDataObject;
		if (!Array.isArray(entries) || entries.length === 0) {
			break;
		}
		const before = found.size;
		for (const entry of entries) {
			found.set(String(entry.id), entry);
		}
		if (found.size === before) {
			break;
		}
	}
	return [...found.values()].slice(0, limit);
}

/** The fields of a form, with dates as Unix seconds in the time zone of the workflow. */
function formFields(
	this: IExecuteFunctions,
	fields: IDataObject,
	itemIndex: number,
): Record<string, string> {
	return Object.fromEntries(
		Object.entries(fields).map(([name, value]) => [
			name,
			// empty clears a date
			DATE_FIELDS.includes(name) && value
				? toUnixSeconds(value, this.getTimezone(), this.getNode(), itemIndex)
				: formValue(value),
		]),
	);
}

async function filePart(
	this: IExecuteFunctions,
	name: string,
	property: string,
	fallback: string,
	itemIndex: number,
): Promise<FilePart> {
	const file = this.helpers.assertBinaryData(itemIndex, property);
	return {
		name,
		fileName: file.fileName ?? `${fallback}.${file.fileExtension ?? ''}`,
		mimeType: file.mimeType,
		data: await this.helpers.getBinaryDataBuffer(itemIndex, property),
	};
}

const boundary = () =>
	`n8nhearthis${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

export async function runTrack(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject[]> {
	const simple = () => this.getNodeParameter('simplify', itemIndex, true) as boolean;

	if (operation === 'getAll') {
		const source = this.getNodeParameter('source', itemIndex) as string;
		const all =
			source === 'profile' && (this.getNodeParameter('returnAll', itemIndex, false) as boolean);
		const limit = all ? Infinity : (this.getNodeParameter('limit', itemIndex, 50) as number);
		let tracks: IDataObject[];
		if (source === 'profile') {
			const profile = await profileOrOwn.call(this, itemIndex);
			tracks = await listAll.call(
				this,
				requestPath`/${profile}/`,
				{ type: 'tracks' },
				limit,
				itemIndex,
			);
		} else if (source === 'search') {
			tracks = await listAll.call(
				this,
				requestPath`/search/`,
				{ type: 'tracks', t: this.getNodeParameter('query', itemIndex) as string },
				limit,
				itemIndex,
			);
		} else {
			tracks = await listAll.call(
				this,
				requestPath`/feed/`,
				source === 'popular' ? { type: 'popular' } : {},
				limit,
				itemIndex,
			);
		}
		return simple() ? tracks.map(simplifyTrack) : tracks;
	}

	if (operation === 'upload') {
		const extra = this.getNodeParameter('additionalFields', itemIndex, {}) as IDataObject;
		const { coverBinaryPropertyName, ...fields } = extra;
		const audio = await filePart.call(
			this,
			'file',
			this.getNodeParameter('binaryPropertyName', itemIndex) as string,
			'sound',
			itemIndex,
		);
		const title =
			(this.getNodeParameter('title', itemIndex, '') as string).trim() ||
			audio.fileName.replace(/\.[^.]*$/, '');
		const files = [audio];
		if (coverBinaryPropertyName) {
			files.push(
				await filePart.call(this, 'image', coverBinaryPropertyName as string, 'cover', itemIndex),
			);
		}
		const answer = (await hearthisRequest.call(this, 'POST', requestPath`/upload/`, {
			host: 'upload',
			raw: multipart(
				{
					title,
					private: formValue(this.getNodeParameter('private', itemIndex, true)),
					...formFields.call(this, fields, itemIndex),
				},
				files,
				boundary(),
			),
			itemIndex,
		})) as { files?: Array<IDataObject & { full?: IDataObject }> };
		// A refused file comes back with status 200 and the reason
		const [result] = answer.files ?? [];
		if (!result || result.error || !result.id) {
			throw new NodeOperationError(
				this.getNode(),
				`hearthis.at did not take the file: ${String(result?.error ?? 'no answer')}`,
				{ itemIndex },
			);
		}
		const { full, ...rest } = result;
		return [
			{
				id: rest.id,
				title,
				url: full?.permalink_url,
				private: this.getNodeParameter('private', itemIndex, true) as boolean,
				...(rest.meta_error ? { warning: rest.meta_error } : {}),
			},
		];
	}

	const address = await selectedTrack.call(this, itemIndex);

	if (operation === 'get') {
		const track = (await hearthisRequest.call(this, 'GET', trackPath(address), { itemIndex })) as
			| IDataObject
			| [];
		if (Array.isArray(track)) {
			throw new NodeOperationError(this.getNode(), 'The sound does not exist or is private', {
				itemIndex,
			});
		}
		return [simple() ? simplifyTrack(track) : track];
	}
	if (operation === 'delete') {
		await hearthisRequest.call(this, 'DELETE', trackPath(address), { itemIndex });
		return [{ deleted: true }];
	}
	if (operation === 'setCover') {
		const image = await filePart.call(
			this,
			'image',
			this.getNodeParameter('coverPropertyName', itemIndex) as string,
			'cover',
			itemIndex,
		);
		return [
			(await hearthisRequest.call(this, 'POST', trackPath(address, 'image'), {
				host: 'upload',
				raw: multipart({}, [image], boundary()),
				itemIndex,
			})) as IDataObject,
		];
	}

	const fields = this.getNodeParameter('updateFields', itemIndex, {}) as IDataObject;
	if (Object.keys(fields).length === 0) {
		throw new NodeOperationError(this.getNode(), 'Add at least one field to change', { itemIndex });
	}
	const answer = (await hearthisRequest.call(this, 'POST', trackPath(address, 'edit'), {
		form: formFields.call(this, fields, itemIndex),
		itemIndex,
	})) as IDataObject;
	return [
		{
			success: true,
			id: answer.id,
			// The title matched a protected name: the sound waits until hearthis.at has looked at it
			waitingForApproval: answer.waiting === true,
			...(answer.track ? { sound: simplifyTrack(answer.track as IDataObject) } : {}),
		},
	];
}

export async function runSet(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject[]> {
	if (operation === 'create') {
		const created = (await hearthisRequest.call(this, 'POST', requestPath`/sets/`, {
			form: {
				new_set: this.getNodeParameter('name', itemIndex) as string,
				privat: formValue(this.getNodeParameter('private', itemIndex, true)),
			},
			itemIndex,
		})) as IDataObject;
		return [simplifySet(created)];
	}
	if (operation === 'addTrack' || operation === 'removeTrack') {
		const address = await selectedTrack.call(this, itemIndex);
		const set = String(
			this.getNodeParameter('set', itemIndex, '', { extractValue: true }) ?? '',
		).trim();
		if (!/^\d+$/.test(set)) {
			throw new NodeOperationError(this.getNode(), 'Choose a set', { itemIndex });
		}
		return [
			(await hearthisRequest.call(this, 'POST', trackPath(address, 'sets'), {
				form: { set, on: operation === 'addTrack' ? '1' : '0' },
				itemIndex,
			})) as IDataObject,
		];
	}

	const simple = this.getNodeParameter('simplify', itemIndex, true) as boolean;
	const limit = (this.getNodeParameter('returnAll', itemIndex, false) as boolean)
		? Infinity
		: (this.getNodeParameter('limit', itemIndex, 50) as number);
	if (operation === 'getTracks') {
		const link = this.getNodeParameter('setLink', itemIndex) as string;
		const permalink = parseSet(link);
		if (!permalink) {
			throw new NodeOperationError(this.getNode(), `"${link}" is no link of a set on hearthis.at`, {
				itemIndex,
			});
		}
		const tracks = await listAll.call(
			this,
			requestPath`/set/${permalink}/`,
			{},
			limit,
			itemIndex,
			'per_page',
		);
		return simple ? tracks.map(simplifyTrack) : tracks;
	}
	const profile = await profileOrOwn.call(this, itemIndex);
	const sets = await listAll.call(
		this,
		requestPath`/${profile}/`,
		{ type: 'playlists' },
		limit,
		itemIndex,
	);
	return simple ? sets.map(simplifySet) : sets;
}

export async function runAccount(
	this: IExecuteFunctions,
	operation: string,
	itemIndex: number,
): Promise<IDataObject[]> {
	return [
		(operation === 'getStats'
			? await hearthisRequest.call(this, 'GET', requestPath`/my/stats/`, {
					qs: { days: this.getNodeParameter('days', itemIndex) as number },
					itemIndex,
				})
			: await hearthisRequest.call(this, 'GET', requestPath`/oauth/userinfo/`, {
					itemIndex,
				})) as IDataObject,
	];
}

export async function runUser(this: IExecuteFunctions, itemIndex: number): Promise<IDataObject[]> {
	const user = (await hearthisRequest.call(
		this,
		'GET',
		requestPath`/${await profileOrOwn.call(this, itemIndex)}/`,
		{ itemIndex },
	)) as IDataObject;
	return [
		(this.getNodeParameter('simplify', itemIndex, true) as boolean) ? simplifyUser(user) : user,
	];
}
