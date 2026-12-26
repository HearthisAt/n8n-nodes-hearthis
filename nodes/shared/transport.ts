import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
	JsonObject,
	RequestPath,
	WithRequestTarget,
} from 'n8n-workflow';
import { NodeApiError, requestUrl } from 'n8n-workflow';

export type HearthisContext = IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions;

export interface RequestExtras {
	/** Query parameters; undefined ones are left out. */
	qs?: IDataObject;
	/** Sent as application/x-www-form-urlencoded. */
	form?: Record<string, string>;
	/** Sent as it is, with its content type. */
	raw?: { body: Buffer; contentType: string };
	/** The upload host takes files, everything else goes to the API host. */
	host?: 'api' | 'upload';
	itemIndex?: number;
}

/** One request with the API key. Answers that carry an error in a 200 body are errors here as well. */
export async function hearthisRequest<T>(
	this: HearthisContext,
	method: IHttpRequestMethods,
	path: RequestPath,
	{ qs, form, raw, host = 'api', itemIndex }: RequestExtras = {},
): Promise<T> {
	const options: WithRequestTarget<IHttpRequestOptions> = {
		method,
		url:
			host === 'upload'
				? requestUrl`https://xhr.hearthis.at${path}`
				: requestUrl`https://api-v2.hearthis.at${path}`,
		headers: { Accept: 'application/json', 'User-Agent': 'n8n-nodes-hearthis' },
		json: true,
	};
	if (qs) {
		options.qs = Object.fromEntries(Object.entries(qs).filter(([, value]) => value !== undefined));
	}
	if (form) {
		options.body = new URLSearchParams(form);
		options.headers!['Content-Type'] = 'application/x-www-form-urlencoded';
	}
	if (raw) {
		options.body = raw.body;
		options.headers!['Content-Type'] = raw.contentType;
	}

	let response: unknown;
	try {
		response = await this.helpers.httpRequestWithAuthentication.call(this, 'hearthisApi', options);
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, describe(error, itemIndex));
	}

	// A path the API does not know ends on a web page
	if (typeof response === 'string' && response.trimStart().startsWith('<')) {
		throw new NodeApiError(
			this.getNode(),
			{},
			{
				message: 'hearthis.at answered with a web page instead of data',
				description: 'The sound, set or profile probably does not exist.',
				itemIndex,
			},
		);
	}
	const body = (response ?? {}) as {
		success?: unknown;
		error?: unknown;
		message?: unknown;
		status?: unknown;
	};
	if (
		!Array.isArray(response) &&
		(body.success === false || body.status === 'error' || typeof body.error === 'string')
	) {
		const reason =
			typeof body.message === 'string'
				? body.message
				: typeof body.error === 'string'
					? body.error
					: '';
		throw new NodeApiError(
			this.getNode(),
			{},
			{
				message: reason === '' ? 'hearthis.at refused the request' : `hearthis.at: ${reason}`,
				itemIndex,
			},
		);
	}
	return response as T;
}

/** What a failed request means, for the codes the API uses. */
function describe(
	error: unknown,
	itemIndex?: number,
): { message?: string; description?: string; itemIndex?: number } {
	const failure = error as {
		httpCode?: unknown;
		response?: { status?: unknown; data?: unknown };
		context?: { data?: unknown };
	};
	const status = Number(failure.httpCode ?? failure.response?.status);
	const data = (failure.response?.data ?? failure.context?.data ?? {}) as Record<string, unknown>;
	const reason = [data.message, data.error_description, data.error].find(
		(text) => typeof text === 'string',
	) as string | undefined;

	if (status === 401) {
		return {
			message: 'hearthis.at did not accept the API key',
			description:
				'It is unknown, expired or was revoked. Create a new key in the hearthis.at Studio.',
			itemIndex,
		};
	}
	if (data.code === 'premium_required') {
		return {
			message: 'This needs a Premium account on hearthis.at',
			description: reason,
			itemIndex,
		};
	}
	if (data.error === 'insufficient_scope') {
		return {
			message: 'The API key may not do this',
			description: `Create a key with the right "${String(data.scope ?? 'write')}" in the hearthis.at Studio.`,
			itemIndex,
		};
	}
	if (status === 429) {
		return {
			message: 'Too many requests to hearthis.at',
			description: 'Wait a minute and try again.',
			itemIndex,
		};
	}
	return { ...(reason ? { message: `hearthis.at: ${reason}` } : {}), itemIndex };
}
