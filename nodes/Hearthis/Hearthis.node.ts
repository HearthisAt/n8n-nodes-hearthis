import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeListSearchResult,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, requestPath } from 'n8n-workflow';

import { hearthisRequest } from '../shared/transport';
import { runAccount, runSet, runTrack, runUser } from './actions';
import { properties } from './descriptions';

const PAGE_SIZE = 50;

/** One page of the own sounds or sets for a list, narrowed by what was typed. */
async function ownList(
	this: ILoadOptionsFunctions,
	type: 'tracks' | 'playlists',
	filter?: string,
	paginationToken?: string,
) {
	const account = (await hearthisRequest.call(
		this,
		'GET',
		requestPath`/oauth/userinfo/`,
	)) as IDataObject;
	const page = Number(paginationToken ?? 1);
	const entries = (await hearthisRequest.call(
		this,
		'GET',
		requestPath`/${String(account.username)}/`,
		{ qs: { type, page, count: PAGE_SIZE } },
	)) as IDataObject[] | IDataObject;
	const list = Array.isArray(entries) ? entries : [];
	const term = (filter ?? '').trim().toLowerCase();
	return {
		account: String(account.username),
		entries:
			term === '' ? list : list.filter((entry) => String(entry.title).toLowerCase().includes(term)),
		paginationToken: list.length > 0 && page < 20 ? String(page + 1) : undefined,
	};
}

export class Hearthis implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'hearthis.at',
		name: 'hearthis',
		icon: { light: 'file:../../icons/hearthis.svg', dark: 'file:../../icons/hearthis.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Upload, edit and find sounds on hearthis.at',
		defaults: { name: 'hearthis.at' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'hearthisApi', required: true }],
		properties,
	};

	methods = {
		listSearch: {
			async searchTracks(
				this: ILoadOptionsFunctions,
				filter?: string,
				paginationToken?: string,
			): Promise<INodeListSearchResult> {
				const {
					account,
					entries,
					paginationToken: next,
				} = await ownList.call(this, 'tracks', filter, paginationToken);
				return {
					results: entries.map((entry) => ({
						name: String(entry.title),
						value: `${account}/${String(entry.permalink)}`,
						url: String(entry.permalink_url),
					})),
					paginationToken: next,
				};
			},
			async searchSets(
				this: ILoadOptionsFunctions,
				filter?: string,
				paginationToken?: string,
			): Promise<INodeListSearchResult> {
				const { entries, paginationToken: next } = await ownList.call(
					this,
					'playlists',
					filter,
					paginationToken,
				);
				return {
					results: entries.map((entry) => ({
						name: String(entry.title),
						value: String(entry.id),
						url: String(entry.permalink_url),
					})),
					paginationToken: next,
				};
			},
		},
		loadOptions: {
			async getGenres(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const genres = (await hearthisRequest.call(
					this,
					'GET',
					requestPath`/categories/`,
				)) as IDataObject[];
				return genres
					.filter((genre) => genre.id !== 'livestreams')
					.map((genre) => ({ name: String(genre.name), value: String(genre.id) }));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let results: IDataObject[];
				if (resource === 'track') {
					results = await runTrack.call(this, operation, i);
				} else if (resource === 'set') {
					results = await runSet.call(this, operation, i);
				} else if (resource === 'user') {
					results = await runUser.call(this, i);
				} else {
					results = await runAccount.call(this, operation, i);
				}
				returnData.push(...results.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (!this.continueOnFail()) {
					// Both keep an error of their own kind as it is
					if (error instanceof NodeApiError) {
						throw new NodeApiError(this.getNode(), error as unknown as JsonObject, {
							itemIndex: i,
						});
					}
					throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
				}
				returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}
		return [returnData];
	}
}
