import {
	Adaptor,
	CreateClientException,
	AccountConstants,
	LoginResponse,
	Client,
	ResponseType,
	TaskConstants,
	AdaptorConstants,
	createValidationWebview,
} from '../../adaptor';
import { info, error, debug } from '@tauri-apps/plugin-log';
import Nyaa from './Nyaa.vue';
import { format, poll } from '../../../utils/universal.ts';

const { AccountStatus } = AccountConstants;

export interface AdaptorConfig {
	information: string;
	category: string | null;
	anonymous: boolean;
	hidden: boolean;
	remake: boolean;
	complete: boolean;
}

@Adaptor
export default class NyaaAdaptor {
	static readonly key = 'nyaa';
	static readonly baseUrl = 'https://nyaa.si/';
	static readonly loginUrl = 'https://nyaa.si/login';
	static readonly format = 'markdown';
	static readonly component = Nyaa;
	static readonly defaultConfig: AdaptorConfig = {
		information: '',
		anonymous: false,
		hidden: false,
		remake: false,
		complete: false,
		category: null,
	};

	constructor(
		private client: Client,
		private secret: AccountConstants.AccountSecret,
	) {}

	static async create(
		_adaptorConfig: AdaptorConfig,
		cookies: string,
		secret: AccountConstants.AccountSecret,
	) {
		const client = await Client.create(this.baseUrl, cookies);
		if (client) return new NyaaAdaptor(client, secret);
		else throw new CreateClientException();
	}

	public async dispose() {
		this.client.dispose();
	}

	public async checkLoginStatus() {
		await info('Checking login status for Nyaa.');
		const url = 'profile';
		const { status, response } = await this.client.get(url, ResponseType.Text);
		let code = AccountStatus.Inaccessible;
		if (status === 0) {
			await error('Login status for Nyaa: Inaccessible.');
			code = AccountStatus.Inaccessible;
		} else if (status === 302) {
			await info('Login status for Nyaa: Unavailable.');
			code = AccountStatus.Unavailable;
		} else if (status === 200) {
			await info('Login status for Nyaa: Available.');
			code = AccountStatus.Available;
		} else {
			await error('Login status for Nyaa: Inaccessible.');
			await debug(format(response));
		}
		return code;
	}
	public async login() {
		await debug('Logging in to Nyaa.');
		return new Promise<LoginResponse>(async (resolve, _reject) => {
			let webview = await createValidationWebview(
				304,
				480,
				'https://nyaa.si/login',
				'nyaa_validation',
				'Nyaa',
			);
			let timeout = setTimeout(async () => {
				await debug('Nyaa validation timeout.');
				resolve({ status: AccountStatus.Unavailable });
				await webview.destroy();
			}, 30000);
			try {
				await poll(async () => {
					let ready = await webview.run(`document.getElementsByClassName("g-recaptcha")[0]`);
					return ready !== 'null';
				});
			} catch {
				await error('Failed to log in to Nyaa: Inaccessible.');
				resolve({ status: AccountStatus.Inaccessible });
				clearTimeout(timeout);
				await webview.destroy();
			}
			await webview.run(`document.documentElement.style.overflow="hidden";
					const overlay = document.createElement("div");
					overlay.style.cssText = "position: fixed; inset: 0; z-index: 9999; background: #888888;";
					document.body.appendChild(overlay);
					document.getElementsByClassName("g-recaptcha")[0].style.cssText="position: fixed; left: 1px; top: 200px; z-index: 10000";`);
			webview.setCallback(
				async () => {
					const url = 'login';
					const captcha = await webview.run(
						`let f = document.getElementsByTagName("form")[2]; 
						new FormData(f).get("g-recaptcha-response")`,
					);
					const form = new FormData();
					form.append('username', this.secret.username);
					form.append('password', this.secret.password);
					form.append('g-recaptcha-response', captcha.slice(1, -1));
					let { status, response } = await this.client.post(
						url,
						{ formData: form },
						ResponseType.Text,
					);
					if (status === 302) {
						await info('Logged in to Nyaa.');
						const cookie = await this.client.getCookies();
						resolve({ status: AccountStatus.Available, cookie });
					} else if ((response as string).includes('Incorrect username or password')) {
						await info('Failed to log in to Nyaa: Incorrect username or password.');
						resolve({ status: AccountStatus.Incorrect });
					} else {
						await error('Failed to log in to Nyaa: Inaccessible.');
						await debug(format(response));
						resolve({ status: AccountStatus.Inaccessible });
					}
					clearTimeout(timeout);
				},
				async () => {
					resolve({ status: AccountStatus.Unavailable });
					clearTimeout(timeout);
				},
			);
		});
	}

	public async publish(config: TaskConstants.TaskConfig, torrent: File) {
		const url = 'upload';
		const loginStatus = await this.checkLoginStatus();
		if (loginStatus === AccountStatus.Inaccessible) {
			await error('Nyaa is inaccessible.');
			return { status: AdaptorConstants.TaskStatus.Error };
		} else if (loginStatus !== AccountStatus.Available) {
			await info('Nyaa: Abnormal account status.');
			return { status: AdaptorConstants.TaskStatus.Unauthorized };
		}
		const formData = new FormData();
		formData.append('torrent_file', torrent);
		formData.append('display_name', config.title);
		formData.append('category', config.adaptorConfigs.nyaa.category);
		formData.append('information', config.adaptorConfigs.nyaa.information);
		formData.append('description', config.markdown);
		if (config.adaptorConfigs.nyaa.complete) formData.append('is_complete', 'y');
		if (config.adaptorConfigs.nyaa.remake) formData.append('is_remake', 'y');
		if (config.adaptorConfigs.nyaa.anonymous) formData.append('is_anonymous', 'y');
		if (config.adaptorConfigs.nyaa.hidden) formData.append('is_hidden', 'y');
		const { status, response, headers } = await this.client.post(
			url,
			{ formData },
			ResponseType.Text,
		);
		if (status === 302) {
			const link = headers!['location'];
			await info('Nyaa: Success.');
			return { status: AdaptorConstants.TaskStatus.Complete, url: link };
		} else if (status === 400) {
			if ((response as string).includes('This torrent already exists')) {
				const id = (response as string).match(/This torrent already exists \(#(\d+)\)/)![1];
				const link = 'https://nyaa.si/view/' + id;
				await info('Nyaa: Torrent already exists.');
				return { status: AdaptorConstants.TaskStatus.Exist, url: link };
			} else {
				await error('Nyaa publish error.');
				await error(format(response));
				return { status: AdaptorConstants.TaskStatus.Error };
			}
		} else {
			await error(`Nyaa publish error with status code ${status}.`);
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
	}

	public async retrieveList(page = 1) {
		const { status, response } = await this.client.get('profile', ResponseType.Text);
		if (status === 200) {
			const name = (response as string).match(/Logged in as ([^<]+)</)?.[1]?.trim()!;
			const { status, response: result } = await this.client.get(
				`user/${name}?p=${page}`,
				ResponseType.Text,
			);
			if (status === 200) {
				const doc = new DOMParser().parseFromString(result, 'text/html');
				const items = doc.querySelectorAll<HTMLAnchorElement>(
					'tr td[colspan="2"] > a[href^="/view/"]:not(.comments)',
				);
				const list: AdaptorConstants.TorrentListItem[] = [];
				for (const item of items) {
					list.push({
						title: item.title,
						link: `https://nyaa.si${item.getAttribute('href')}`,
						id: item.getAttribute('href')!.match(/\/view\/(\d+)/)![1],
					});
				}
				return list;
			} else {
				await error(`Retrieving torrent list from Nyaa error with status code ${status}.`);
				await error(format(result));
				return [];
			}
		} else {
			await error(`Retrieving torrent list from Nyaa error with status code ${status}.`);
			await error(format(response));
			return [];
		}
	}

	public async retrieveContent(id: string) {
		const { status, response } = await this.client.get(`view/${id}/edit`, ResponseType.Text);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const textarea = doc.querySelector<HTMLTextAreaElement>('#description');
			return textarea?.textContent;
		} else {
			await error(`Retrieving torrent (id=${id}) from Nyaa error with status code ${status}.`);
			await error(format(response));
		}
	}

	public async updateContent(id: string, title: string, content: string) {
		const url = `view/${id}/edit`;
		const { status, response } = await this.client.get(url, ResponseType.Text);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const selectCategory = doc.querySelector<HTMLSelectElement>('#category');
			const selectedCategory = selectCategory?.querySelector<HTMLOptionElement>('option[selected]');
			const information = doc.querySelector<HTMLInputElement>('#information')?.value;
			const anonymous = doc.querySelector<HTMLInputElement>('#is_anonymous[checked]');
			const hidden = doc.querySelector<HTMLInputElement>('#is_hidden[checked]');
			const complete = doc.querySelector<HTMLInputElement>('#is_complete[checked]');
			const remake = doc.querySelector<HTMLInputElement>('#is_remake[checked]');
			const formData = new FormData();
			formData.append('display_name', title);
			formData.append('description', content);
			formData.append('information', information ?? '');
			formData.append('category', selectedCategory!.value);
			formData.append('submit', 'Save Changes');
			if (anonymous) formData.append('is_anonymous', 'y');
			if (hidden) formData.append('is_hidden', 'y');
			if (complete) formData.append('is_complete', 'y');
			if (remake) formData.append('is_remake', 'y');
			const { status } = await this.client.post(url, { formData }, ResponseType.Text);
			if (status === 302) {
				await info(`Successfully update torrent (id=${id}) for Nyaa.`);
				return AdaptorConstants.UpdateResult.Success;
			} else {
				await error(`Error updating torrent for Nyaa with status code ${status}.`);
				await error(format(response));
				return AdaptorConstants.UpdateResult.Error;
			}
		} else {
			await error(`Retrieving torrent (id=${id}) from Nyaa error with status code ${status}.`);
			await error(format(response));
			return AdaptorConstants.UpdateResult.Error;
		}
	}
}
