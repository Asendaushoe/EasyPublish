import { invoke } from '@tauri-apps/api/core';

export async function create(id: string, ua: string) {
	await invoke('plugin:android-webview|create', {
		id,
		ua,
	});
}

export async function show(id: string, width: number, height: number, x: number, y: number) {
	await invoke('plugin:android-webview|show', {
		id,
		width,
		height,
		x,
		y,
	});
}

export async function hide(id: string) {
	await invoke('plugin:android-webview|hide', {
		id,
	});
}

export async function destroy(id: string) {
	await invoke('plugin:android-webview|destroy', {
		id,
	});
}

export async function loadurl(id: string, url: string) {
	await invoke('plugin:android-webview|loadurl', {
		id,
		url,
	});
}

export async function inject(id: string, code: string): Promise<InjectResponse> {
	return await invoke<InjectResponse>('plugin:android-webview|inject', {
		id,
		code,
	});
}

export async function setCookies(url: string, cookies: string) {
	await invoke('plugin:android-webview|set_cookies', {
		url,
		cookies,
	});
}

export async function getCookies(url: string): Promise<GetCookiesResponse> {
	return await invoke<GetCookiesResponse>('plugin:android-webview|get_cookies', {
		url,
	});
}

export async function removeCookies() {
	await invoke('plugin:android-webview|remove_cookies');
}
interface GetCookiesResponse {
	result: string;
}
interface InjectResponse {
	result: string;
}
