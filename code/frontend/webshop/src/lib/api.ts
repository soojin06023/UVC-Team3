// Small fetch wrapper for webshop-service. The login token is kept in localStorage.

export const API_URL = (import.meta.env.VITE_WEBSHOP_API_URL as string | undefined) ?? 'http://localhost:4003';
const TOKEN_KEY = 'gifts4u-token';

export class ApiError extends Error {
	constructor(
		public readonly status: number,
		message: string
	) {
		super(message);
	}
}

export const tokenStore = {
	get: () => (typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY)),
	set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
	clear: () => localStorage.removeItem(TOKEN_KEY)
};

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
	const headers: Record<string, string> = {};
	if (body !== undefined) headers['Content-Type'] = 'application/json';
	const token = tokenStore.get();
	if (token) headers.Authorization = `Bearer ${token}`;

	let res: Response;
	try {
		res = await fetch(`${API_URL}${path}`, {
			method,
			headers,
			body: body === undefined ? undefined : JSON.stringify(body)
		});
	} catch {
		throw new ApiError(0, `The webshop service can't be reached at ${API_URL}. Is it running?`);
	}
	const data = await res.json().catch(() => null);
	if (!res.ok) throw new ApiError(res.status, data?.error ?? `Something went wrong (${res.status})`);
	return data as T;
}
