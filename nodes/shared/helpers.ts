import type { IDataObject, INode, RequestPath } from 'n8n-workflow';
import { NodeOperationError, requestPath } from 'n8n-workflow';

export interface TrackAddress {
	author: string;
	track: string;
}

const NAME = /^[0-9A-Za-z][0-9A-Za-z._-]*$/;

/** The path segments of a hearthis.at link - undefined for any other address. */
function linkSegments(value: string): string[] | undefined {
	const match = /^(?:https?:\/\/)?(?:www\.|m\.)?hearthis\.at\/([^?#]*)/i.exec(value.trim());
	return match ? match[1].split('/').filter((part) => part !== '') : undefined;
}

/** "author/track" (the value of the list) or the link of a sound. */
export function parseTrack(value: string): TrackAddress | undefined {
	const parts =
		linkSegments(value) ??
		value
			.trim()
			.split('/')
			.filter((part) => part !== '');
	const [author, track] = parts;
	// /author/set/name/ and the like are no sounds
	if (!author || !track || track === 'set' || !NAME.test(author) || !NAME.test(track)) {
		return undefined;
	}
	return { author, track };
}

/** The profile name from a name, @name or a profile link. */
export function parseProfile(value: string): string | undefined {
	const parts = linkSegments(value) ?? [value.trim().replace(/^@/, '').replace(/\/$/, '')];
	return parts[0] && NAME.test(parts[0]) ? parts[0] : undefined;
}

/** The last part of a set link: hearthis.at/set/<name>/ or hearthis.at/<author>/set/<name>/. */
export function parseSet(value: string): string | undefined {
	const parts = linkSegments(value);
	const name = parts ? parts[parts.indexOf('set') + 1] : value.trim();
	return (!parts || parts.includes('set')) && name && NAME.test(name) ? name : undefined;
}

export function trackPath(
	{ author, track }: TrackAddress,
	part?: 'edit' | 'image' | 'sets',
): RequestPath {
	return part ? requestPath`/${author}/${track}/${part}/` : requestPath`/${author}/${track}/`;
}

/**
 * Seconds since 1970 of a date field. The date picker of n8n gives a local time without an offset: it is read in the
 * time zone of the workflow. Everything with an offset (expressions, ISO dates) keeps it.
 */
export function toUnixSeconds(
	value: unknown,
	timeZone: string,
	node: INode,
	itemIndex: number,
): string {
	const text = value instanceof Date ? value.toISOString() : String(value).trim();
	const withOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text);
	const time = Date.parse(
		withOffset ? text : `${text.replace(' ', 'T')}${text.includes(':') ? '' : 'T00:00:00'}Z`,
	);
	if (Number.isNaN(time)) {
		throw new NodeOperationError(node, `"${text}" is no date`, { itemIndex });
	}
	if (withOffset) {
		return String(Math.floor(time / 1000));
	}
	// Twice: the offset at the guess can differ from the one at the result around a clock change
	let result = time - offsetAt(time, timeZone);
	result = time - offsetAt(result, timeZone);
	return String(Math.floor(result / 1000));
}

/** Milliseconds the zone is ahead of UTC at that moment. */
function offsetAt(time: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		hour: 'numeric',
		minute: 'numeric',
		second: 'numeric',
	}).formatToParts(time);
	const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);
	return (
		Date.UTC(
			part('year'),
			part('month') - 1,
			part('day'),
			part('hour'),
			part('minute'),
			part('second'),
		) -
		Math.floor(time / 1000) * 1000
	);
}

export interface FilePart {
	name: string;
	fileName: string;
	mimeType: string;
	data: Buffer;
}

/** A multipart/form-data body. The API takes metadata, sound and cover in one request only this way. */
export function multipart(
	fields: Record<string, string>,
	files: FilePart[],
	boundary: string,
): { body: Buffer; contentType: string } {
	const quote = (text: string) =>
		text.replace(/"/g, '%22').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
	const chunks: Buffer[] = [];
	for (const [name, value] of Object.entries(fields)) {
		chunks.push(
			Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"\r\n\r\n${value}\r\n`,
			),
		);
	}
	for (const file of files) {
		const mimeType = /^[\w.+-]+\/[\w.+-]+$/.test(file.mimeType)
			? file.mimeType
			: 'application/octet-stream';
		chunks.push(
			Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${quote(file.name)}"; filename="${quote(file.fileName)}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
			),
			file.data,
			Buffer.from('\r\n'),
		);
	}
	chunks.push(Buffer.from(`--${boundary}--\r\n`));
	return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

/** Text of a value for a form: booleans as 1 and 0, lists comma-separated. */
export function formValue(value: unknown): string {
	if (typeof value === 'boolean') {
		return value ? '1' : '0';
	}
	return Array.isArray(value) ? value.join(',') : String(value ?? '');
}

const count = (value: unknown) => Number(value ?? 0) || 0;

/** At most ten fields of a sound, the most used ones first. */
export function simplifyTrack(track: IDataObject): IDataObject {
	const user = (track.user ?? {}) as IDataObject;
	return {
		id: track.id,
		title: track.title,
		url: track.permalink_url,
		artist: user.username,
		artistUrl: user.permalink_url,
		genre: track.genre,
		duration: count(track.duration),
		releasedAt:
			count(track.release_timestamp) > 0
				? new Date(count(track.release_timestamp) * 1000).toISOString()
				: null,
		plays: count(track.playback_count),
		coverUrl: track.artwork_url,
	};
}

export function simplifySet(set: IDataObject): IDataObject {
	const user = (set.user ?? {}) as IDataObject;
	return {
		id: set.id,
		title: set.title,
		url: set.permalink_url,
		description: set.description,
		private: set.privat === '1' || set.privat === 1,
		trackCount: count(set.track_count),
		owner: user.username,
		coverUrl: set.artwork_url,
	};
}

export function simplifyUser(user: IDataObject): IDataObject {
	return {
		id: user.id,
		name: user.username,
		profile: user.permalink,
		url: user.permalink_url,
		caption: user.caption,
		description: user.description,
		location: user.geo,
		followers: count(user.followers_count),
		tracks: count(user.track_count),
		imageUrl: user.avatar_url,
	};
}
