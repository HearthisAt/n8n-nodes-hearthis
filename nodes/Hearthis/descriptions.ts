import type { INodeProperties } from 'n8n-workflow';

const show = (resource: string, operation: string[]) => ({
	show: { resource: [resource], operation },
});

const VERSION_TYPES = [
	'Bootleg',
	'Cover',
	'DJ-Set',
	'Live',
	'Mix',
	'Original',
	'Personal',
	'Podcast',
	'Remastered',
	'Remix',
	'Unplugged',
	'WIP',
];

const trackOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['track'] } },
	options: [
		{
			name: 'Delete',
			value: 'delete',
			description: 'Delete a sound of your account',
			action: 'Delete a sound',
		},
		{ name: 'Get', value: 'get', description: 'Retrieve one sound', action: 'Get a sound' },
		{
			name: 'Get Many',
			value: 'getAll',
			description: 'Search sounds, or list the newest, the popular or those of a profile',
			action: 'Get many sounds',
		},
		{
			name: 'Set Cover',
			value: 'setCover',
			description: 'Set or replace the cover of a sound of your account',
			action: 'Set the cover of a sound',
		},
		{
			name: 'Update',
			value: 'update',
			description: 'Change a sound of your account',
			action: 'Update a sound',
		},
		{
			name: 'Upload',
			value: 'upload',
			description: 'Upload an audio file as a new sound',
			action: 'Upload a sound',
		},
	],
	default: 'upload',
};

const setOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['set'] } },
	options: [
		{
			name: 'Add Sound',
			value: 'addTrack',
			description: 'Add a sound to a set',
			action: 'Add a sound to a set',
		},
		{
			name: 'Create',
			value: 'create',
			description: 'Create a set in your account',
			action: 'Create a set',
		},
		{
			name: 'Get Many',
			value: 'getAll',
			description: 'List the sets of a profile',
			action: 'Get many sets',
		},
		{
			name: 'Get Sounds',
			value: 'getTracks',
			description: 'List the sounds of a set',
			action: 'Get the sounds of a set',
		},
		{
			name: 'Remove Sound',
			value: 'removeTrack',
			description: 'Take a sound out of a set, the sound itself stays',
			action: 'Remove a sound from a set',
		},
	],
	default: 'addTrack',
};

const accountOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['account'] } },
	options: [
		{
			name: 'Get',
			value: 'get',
			description: 'Retrieve the account the API key belongs to',
			action: 'Get your account',
		},
		{
			name: 'Get Statistics',
			value: 'getStats',
			description: 'Retrieve plays, downloads, likes and followers of your account',
			action: 'Get the statistics of your account',
		},
	],
	default: 'getStats',
};

const userOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['user'] } },
	options: [
		{ name: 'Get', value: 'get', description: 'Retrieve a profile', action: 'Get a profile' },
	],
	default: 'get',
};

const track: INodeProperties = {
	displayName: 'Sound',
	name: 'track',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The sound to work with',
	displayOptions: {
		show: {
			resource: ['track', 'set'],
			operation: ['delete', 'get', 'setCover', 'update', 'addTrack', 'removeTrack'],
		},
	},
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Choose one of your sounds...',
			typeOptions: { searchListMethod: 'searchTracks', searchable: true },
		},
		{
			displayName: 'By URL',
			name: 'url',
			type: 'string',
			placeholder: 'e.g. https://hearthis.at/shawne/summer-mix/',
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 14822804',
			validation: [
				{
					type: 'regex',
					properties: { regex: '^[0-9]+$', errorMessage: 'The ID of a sound is a number' },
				},
			],
		},
	],
};

const set: INodeProperties = {
	displayName: 'Set',
	name: 'set',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The set to change',
	displayOptions: show('set', ['addTrack', 'removeTrack']),
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Choose one of your sets...',
			typeOptions: { searchListMethod: 'searchSets', searchable: true },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 91236',
			validation: [
				{
					type: 'regex',
					properties: { regex: '^[0-9]+$', errorMessage: 'The ID of a set is a number' },
				},
			],
		},
	],
};

const genre: INodeProperties = {
	displayName: 'Genre Name or ID',
	name: 'genre',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getGenres' },
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
};

const description: INodeProperties = {
	displayName: 'Description',
	name: 'description',
	type: 'string',
	typeOptions: { rows: 4 },
	default: '',
	description: 'Text below the sound, Markdown works',
};

const tags: INodeProperties = {
	displayName: 'Tags',
	name: 'tags',
	type: 'string',
	default: '',
	placeholder: 'e.g. vinyl,sunset,live',
	description: 'Separated by commas',
};

const tracklist: INodeProperties = {
	displayName: 'Tracklist',
	name: 'tracklist',
	type: 'string',
	typeOptions: { rows: 4 },
	default: '',
	placeholder: 'e.g. 00:03:20 Artist - Title',
	description: 'One line for each song: time, artist and title',
};

const allowComments: INodeProperties = {
	displayName: 'Allow Comments',
	name: 'comments',
	type: 'boolean',
	default: true,
	description: 'Whether listeners can comment on the sound',
};

const allowDownload: INodeProperties = {
	displayName: 'Allow Download',
	name: 'downloadable',
	type: 'boolean',
	default: false,
	description: 'Whether listeners can download the sound',
};

const releaseAt: INodeProperties = {
	displayName: 'Release At',
	name: 'release_at',
	type: 'dateTime',
	default: '',
	description: 'When a private sound goes public by itself',
};

const unpublishAt: INodeProperties = {
	displayName: 'Unpublish At',
	name: 'unpublish_at',
	type: 'dateTime',
	default: '',
	description: 'When a public sound goes private by itself',
};

const upload: INodeProperties[] = [
	{
		displayName: 'Input Audio Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		required: true,
		displayOptions: show('track', ['upload']),
		hint: 'The name of the input field containing the audio file',
		description: 'MP3, WAV, FLAC, AAC, M4A, OGG, AIFF, WMA or Opus',
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		default: '',
		displayOptions: show('track', ['upload']),
		placeholder: 'e.g. Summer Mix',
		description: 'Name of the sound, left empty the name of the file',
	},
	{
		displayName: 'Private',
		name: 'private',
		type: 'boolean',
		default: true,
		displayOptions: show('track', ['upload']),
		description:
			'Whether only you can see the sound. Switched off it is public at once and your followers are told.',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('track', ['upload']),
		options: [
			allowComments,
			allowDownload,
			description,
			genre,
			{
				displayName: 'Input Cover Field',
				name: 'coverBinaryPropertyName',
				type: 'string',
				default: 'cover',
				hint: 'The name of the input field containing the cover',
				description: 'JPG or PNG, up to 10 MB',
			},
			releaseAt,
			tags,
			tracklist,
			unpublishAt,
		],
	},
];

const update: INodeProperties[] = [
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('track', ['update']),
		options: [
			allowComments,
			allowDownload,
			{
				displayName: 'BPM',
				name: 'bpm',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 999 },
				default: 120,
				description: 'Tempo in beats per minute',
			},
			{
				displayName: 'Buy Link',
				name: 'buy_link',
				type: 'string',
				default: '',
				placeholder: 'e.g. https://example.com/album',
				description: 'Where the sound can be bought',
			},
			{
				displayName: 'Control Tags',
				name: 'control_tags',
				type: 'string',
				default: '',
				placeholder: 'e.g. +radio,+promo',
				description:
					'Replaces the control tags that start workflows on hearthis.at, separated by commas. Only you see them.',
			},
			description,
			genre,
			{
				displayName: 'Musical Key',
				name: 'musical_key',
				type: 'string',
				default: '',
				placeholder: 'e.g. Abm',
				description: 'Key the sound is in',
			},
			{
				displayName: 'Private',
				name: 'private',
				type: 'boolean',
				default: true,
				description:
					'Whether only you can see the sound. Switched off it goes public and your followers are told.',
			},
			releaseAt,
			{
				...tags,
				description: 'Replaces all tags of the sound, separated by commas',
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				description: 'New name, the link of the sound stays',
			},
			tracklist,
			unpublishAt,
			{
				displayName: 'Version Type',
				name: 'version_type',
				type: 'options',
				options: VERSION_TYPES.map((name) => ({ name, value: name })),
				default: 'Original',
				description: 'What kind of recording it is',
			},
		],
	},
];

const cover: INodeProperties = {
	displayName: 'Input Image Field',
	name: 'coverPropertyName',
	type: 'string',
	default: 'data',
	required: true,
	displayOptions: show('track', ['setCover']),
	hint: 'The name of the input field containing the image',
	description: 'JPG or PNG, up to 10 MB',
};

const listing: INodeProperties[] = [
	{
		displayName: 'List',
		name: 'source',
		type: 'options',
		options: [
			{ name: 'Newest', value: 'newest', description: 'The latest sounds on hearthis.at' },
			{ name: 'Popular', value: 'popular', description: 'The most popular sounds on hearthis.at' },
			{ name: 'Profile', value: 'profile', description: 'The sounds of one profile' },
			{ name: 'Search', value: 'search', description: 'Sounds that match a search term' },
		],
		default: 'profile',
		displayOptions: show('track', ['getAll']),
		description: 'Where the sounds come from',
	},
	{
		displayName: 'Search Term',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. deep house',
		displayOptions: { show: { resource: ['track'], operation: ['getAll'], source: ['search'] } },
		description: 'What to look for in titles, artists and tags',
	},
	{
		displayName: 'Profile',
		name: 'profile',
		type: 'string',
		default: '',
		placeholder: 'e.g. shawne',
		displayOptions: { show: { resource: ['track'], operation: ['getAll'], source: ['profile'] } },
		description: 'Name or link of the profile, left empty your own',
	},
	{
		displayName: 'Profile',
		name: 'profile',
		type: 'string',
		default: '',
		placeholder: 'e.g. shawne',
		displayOptions: show('set', ['getAll']),
		description: 'Name or link of the profile, left empty your own',
	},
	{
		displayName: 'Profile',
		name: 'profile',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. shawne',
		displayOptions: show('user', ['get']),
		description: 'Name or link of the profile',
	},
	{
		displayName: 'Set Link',
		name: 'setLink',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://hearthis.at/set/91236-9020082/',
		displayOptions: show('set', ['getTracks']),
		description: 'Link of the set as the browser shows it',
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: show('set', ['getAll', 'getTracks']),
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: { show: { resource: ['track'], operation: ['getAll'], source: ['profile'] } },
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: {
			show: { resource: ['track', 'set'], operation: ['getAll', 'getTracks'] },
			hide: { returnAll: [true] },
		},
		description: 'Max number of results to return',
	},
];

const createSet: INodeProperties[] = [
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Summer 2027',
		displayOptions: show('set', ['create']),
		description: 'Name of the new set',
	},
	{
		displayName: 'Private',
		name: 'private',
		type: 'boolean',
		default: true,
		displayOptions: show('set', ['create']),
		description: 'Whether only you can see the set',
	},
];

const days: INodeProperties = {
	displayName: 'Period',
	name: 'days',
	type: 'options',
	options: [
		{ name: 'Last 28 Days', value: 28 },
		{ name: 'Last 365 Days', value: 365 },
		{ name: 'Last 7 Days', value: 7 },
		{ name: 'Last 90 Days', value: 90 },
	],
	default: 28,
	displayOptions: show('account', ['getStats']),
	description: 'Time the numbers cover',
};

const simplify: INodeProperties = {
	displayName: 'Simplify',
	name: 'simplify',
	type: 'boolean',
	default: true,
	displayOptions: {
		show: { resource: ['track', 'set', 'user'], operation: ['get', 'getAll', 'getTracks'] },
	},
	description: 'Whether to return a simplified version of the response instead of the raw data',
};

export const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Account', value: 'account' },
			{ name: 'Profile', value: 'user' },
			{ name: 'Set', value: 'set' },
			{ name: 'Sound', value: 'track' },
		],
		default: 'track',
	},
	trackOperations,
	setOperations,
	accountOperations,
	userOperations,
	track,
	set,
	...upload,
	...update,
	cover,
	...listing,
	...createSet,
	days,
	simplify,
];
