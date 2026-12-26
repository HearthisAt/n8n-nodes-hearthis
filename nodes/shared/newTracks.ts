import type { IDataObject } from 'n8n-workflow';

export interface TriggerState {
	/** Ids of the sounds already reported or there at the start, newest first. */
	seen?: string[];
	/** The last list filled a whole page: older sounds wait behind it. */
	full?: boolean;
}

/** Enough for twenty pages - the list only ever grows by new sounds. */
const MAX_SEEN = 1000;

/**
 * The sounds of a list (newest first) that came out since the last look, and the state for the next one.
 *
 * Compared by id: a sound uploaded weeks ago and published today comes out today. When a sound is deleted, an older one
 * moves up into the page - it stands behind every known sound and is not new.
 */
export function newTracks(
	tracks: IDataObject[],
	state: TriggerState,
	pageSize: number,
): { fresh: IDataObject[]; state: TriggerState } {
	const visible = tracks.filter((track) => String(track.private ?? '0') !== '1');
	const ids = visible.map((track) => String(track.id));
	const next = (known: string[]): TriggerState => ({
		seen: [...new Set([...ids, ...known])].slice(0, MAX_SEEN),
		// An empty answer says nothing about the list
		full: tracks.length === 0 ? state.full : tracks.length >= pageSize,
	});
	if (!state.seen) {
		return { fresh: [], state: { seen: ids, full: tracks.length >= pageSize } };
	}
	const known = new Set(state.seen);
	const lastKnown = ids.reduce((last, id, index) => (known.has(id) ? index : last), -1);
	const fresh = visible.filter(
		(_, index) => !known.has(ids[index]) && (!state.full || lastKnown === -1 || index < lastKnown),
	);
	return { fresh, state: next(state.seen) };
}
