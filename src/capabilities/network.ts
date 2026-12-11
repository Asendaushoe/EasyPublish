//网络请求处理

import { invoke } from '@tauri-apps/api/core';
import { error, debug } from '@tauri-apps/plugin-log';
import { format } from './adaptor';

//rust返回的响应
interface InvokeResponse {
	status: number;
	headers: Record<string, string>;
	body: Uint8Array; //运行时实际上是数组类型，仍需显示转换为u8a
}

//返回给调用者的响应
export interface Response {
	status: number;
	headers?: Record<string, string>;
	response?: string | any | Blob;
}

export enum ResponseType {
	Text,
	Json,
	Blob,
}

type FormPart =
	| { type: 'text'; name: string; value: string }
	| { type: 'file'; name: string; data: Uint8Array; filename?: string; mime?: string };

interface HttpOptions {
	headers?: Record<string, string>;
	ua?: string;
	proxy?: string;
	username?: string;
	password?: string;
}

export class Client {
	constructor(
		private baseUrl: string,
		private clientID: string,
	) {}

	//创建client
	static async create(baseUrl: string, cookie = '[]', options: HttpOptions = {}) {
		try {
			const { headers, ua, proxy, password, username } = options;
			await debug(`Creating client for "${baseUrl}".`);
			const id = crypto.randomUUID();
			await invoke('create_client', {
				id,
				ua: ua ?? networkConfig.ua,
				proxy: proxy ?? networkConfig.proxy,
				password,
				username,
				headers,
				cookiesStr: cookie,
			});
			await debug(`Client for "${baseUrl}" created.`);
			return new Client(baseUrl, id);
		} catch {
			await error(`Failed to create client for "${baseUrl}".`);
		}
	}

	//销毁后端连接池中的客户端
	public async dispose() {
		try {
			await debug(`Destroying client for "${this.baseUrl}".`);
			await invoke('destroy_client', { id: this.clientID });
			await debug(`Client for "${this.baseUrl}" destroyed.`);
		} catch {
			await error(`Failed to destroy client for "${this.baseUrl}"`);
		}
	}

	//将指定的cookie写入client
	public async setCookies(cookie: string) {
		try {
			await debug('Setting client cookie.');
			await invoke('import_cookies', { id: this.clientID, cookiesStr: cookie });
			await debug('Client cookie set.');
		} catch {
			await error('Failed to set client cookie.');
		}
	}

	//读出client中的cookie
	public async getCookies() {
		try {
			await debug('Getting client cookie.');
			const cookiesStr = await invoke<string>('export_cookies', { id: this.clientID });
			await debug('Client cookie retrieved.');
			return cookiesStr;
		} catch {
			await error('Failed to get client cookie.');
			return '';
		}
	}

	//get请求
	public async get(url: string, responseType = ResponseType.Text): Promise<Response> {
		const fullUrl = new URL(url, this.baseUrl).toString();
		try {
			await debug(`Sending GET request to "${fullUrl}".`);
			const response = await invoke<InvokeResponse>('http_get', {
				id: this.clientID,
				url: fullUrl,
			});
			await debug(`Response received from ${fullUrl}.`);
			const body = new Uint8Array(response.body);
			let content;
			try {
				if (responseType === ResponseType.Blob) content = new Blob([body]);
				else if (responseType === ResponseType.Json)
					try {
						content = JSON.parse(new TextDecoder('utf-8').decode(body));
					} catch {}
				else content = new TextDecoder('utf-8').decode(body);
			} catch {
				content = new TextDecoder('utf-8').decode(body);
			}
			return { status: response.status, response: content, headers: response.headers };
		} catch (err) {
			await debug(format(err));
			await error(`GET request to "${fullUrl}" failed.`);
			return { status: 0, response: undefined };
		}
	}

	//post请求
	public async post(
		url: string,
		options: {
			formData?: FormData;
			jsonObject?: any;
		},
		responseType = ResponseType.Text,
	): Promise<Response> {
		const fullUrl = new URL(url, this.baseUrl).toString();
		try {
			const { formData, jsonObject } = options;
			await debug(`Sending POST request to "${fullUrl}".`);
			const form: FormPart[] = [];
			if (formData)
				for (const [key, value] of formData) {
					if (value instanceof File)
						form.push({
							type: 'file',
							name: key,
							data: new Uint8Array(await value.arrayBuffer()),
							filename: value.name,
							mime: value.type,
						});
					else if (typeof value === 'string') form.push({ type: 'text', name: key, value });
				}
			const response = await invoke<InvokeResponse>('http_post', {
				id: this.clientID,
				url: fullUrl,
				json: jsonObject,
				form,
			});
			await debug(`Response received from ${fullUrl}.`);
			const body = new Uint8Array(response.body);
			let content;
			if (responseType === ResponseType.Blob) content = new Blob([body]);
			else if (responseType === ResponseType.Json) {
				try {
					content = JSON.parse(new TextDecoder('utf-8').decode(body));
				} catch {}
			} else content = new TextDecoder('utf-8').decode(body);
			return { status: response.status, response: content, headers: response.headers };
		} catch (err) {
			await debug(format(err));
			await error(`POST request to "${fullUrl}" failed.`);
			return { status: 0, response: undefined };
		}
	}

	//patch请求，主站api会用到
	public async patch(
		url: string,
		jsonObject: any,
		responseType = ResponseType.Text,
		headers?: Record<string, string>,
	): Promise<Response> {
		const fullUrl = new URL(url, this.baseUrl).toString();
		try {
			await debug(`Sending PATCH request to "${fullUrl}".`);
			const response = await invoke<InvokeResponse>('http_post', {
				id: this.baseUrl,
				url: fullUrl,
				json: jsonObject,
				patch: true,
				customHeaders: headers,
			});
			await debug(`Response received from ${fullUrl}.`);
			const body = new Uint8Array(response.body);
			let content;
			if (responseType === ResponseType.Blob) content = new Blob([body]);
			else if (responseType === ResponseType.Json)
				try {
					content = JSON.parse(new TextDecoder('utf-8').decode(body));
				} catch {}
			else content = new TextDecoder('utf-8').decode(body);
			return { status: response.status, response: content, headers: response.headers };
		} catch (err) {
			await debug(format(err));
			await error(`PATCH request to "${fullUrl}" failed.`);
			return { status: 0, response: undefined };
		}
	}
}

interface NetworkConfig {
	ua: string;
	proxy?: string;
	cookie: Record<string, string>;
}

export const networkConfig: NetworkConfig = {
	ua: '',
	cookie: {},
};
