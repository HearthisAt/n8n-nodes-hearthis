import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError, requestPath } from 'n8n-workflow';

import { parseProfile, simplifyTrack } from '../shared/helpers';
import type { TriggerState } from '../shared/newTracks';
import { newTracks } from '../shared/newTracks';
import { hearthisRequest } from '../shared/transport';

const PAGE_SIZE = 50;

export class HearthisTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'hearthis.at Trigger',
		name: 'hearthisTrigger',
		icon: { light: 'file:../../icons/hearthis.svg', dark: 'file:../../icons/hearthis.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle:
			'={{$parameter["watch"] === "own" ? "new sound of yours" : "new sound: " + $parameter["profile"]}}',
		description: 'Starts the workflow when a new sound comes out on hearthis.at',
		defaults: { name: 'hearthis.at Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'hearthisApi', required: true }],
		properties: [
			{
				displayName: 'Watch',
				name: 'watch',
				required: true,
				type: 'options',
				options: [
					{
						name: 'Another Profile',
						value: 'other',
						description: 'New public sounds of any profile',
					},
					{
						name: 'My Profile',
						value: 'own',
						description: 'New public sounds of the account the API key belongs to',
					},
				],
				default: 'own',
				description: 'Whose new sounds start the workflow',
			},
			{
				displayName: 'Profile',
				name: 'profile',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. shawne',
				displayOptions: { show: { watch: ['other'] } },
				description: 'Name or link of the profile',
			},
			{
				displayName: 'Simplify',
				name: 'simplify',
				type: 'boolean',
				default: true,
				description:
					'Whether to return a simplified version of the response instead of the raw data',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		let profile: string | undefined;
		if (this.getNodeParameter('watch') === 'own') {
			profile = String(
				((await hearthisRequest.call(this, 'GET', requestPath`/oauth/userinfo/`)) as IDataObject)
					.username,
			);
		} else {
			profile = parseProfile(this.getNodeParameter('profile') as string);
		}
		if (!profile) {
			throw new NodeOperationError(
				this.getNode(),
				'Enter the name or the link of a profile on hearthis.at',
			);
		}

		const answer = (await hearthisRequest.call(this, 'GET', requestPath`/${profile}/`, {
			qs: { type: 'tracks', page: 1, count: PAGE_SIZE },
		})) as IDataObject[] | IDataObject;
		const tracks = Array.isArray(answer) ? answer : [];
		const output = (list: IDataObject[]) => [
			this.helpers.returnJsonArray(
				(this.getNodeParameter('simplify') as boolean) ? list.map(simplifyTrack) : list,
			),
		];

		if (this.getMode() === 'manual') {
			// A test run shows what the workflow will get, and changes nothing about what counts as new
			const example = tracks.filter((track) => String(track.private ?? '0') !== '1').slice(0, 1);
			return example.length > 0 ? output(example) : null;
		}

		// Another profile starts from the beginning: its older sounds are not new
		const staticData = this.getWorkflowStaticData('node') as TriggerState & { profile?: string };
		const source = this.getNodeParameter('watch') === 'own' ? 'own' : profile;
		const { fresh, state } = newTracks(
			tracks,
			staticData.profile === source ? staticData : {},
			PAGE_SIZE,
		);
		Object.assign(staticData, state, { profile: source });
		// Oldest first, in the order the sounds came out
		return fresh.length > 0 ? output(fresh.reverse()) : null;
	}
}
