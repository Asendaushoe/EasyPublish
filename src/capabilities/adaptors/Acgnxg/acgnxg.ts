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
} from '../../adaptor.ts';
import { info, error, debug } from '@tauri-apps/plugin-log';
import Acgnxg from './Acgnxg.vue';
import { format, poll } from '../../../utils/universal.ts';

const { AccountStatus, ApiStatus } = AccountConstants;

export interface AdaptorConfig {
	ed2k: string;
	synckey: string;
	discuss: string;
	category: string;
	anonymous: boolean;
	team: boolean;
	followNyaa: boolean;
}

@Adaptor
export default class AcgnxgAdaptor {
	static readonly key = 'acgnxg';
	static readonly baseUrl = 'https://www.acgnx.se/';
	static readonly loginUrl = 'https://www.acgnx.se/user.php';
	static readonly format = 'html';
	static readonly component = Acgnxg;
	static readonly defaultConfig: AdaptorConfig = {
		ed2k: '',
		synckey: '',
		discuss: '',
		category: '',
		anonymous: false,
		team: false,
		followNyaa: true,
	};

	constructor(
		private client: Client,
		private secret: AccountConstants.AccountSecret,
		private cookies: string,
	) {}

	static async create(
		_adaptorConfig: AdaptorConfig,
		cookies: string,
		secret: AccountConstants.AccountSecret,
	) {
		const client = await Client.create(this.baseUrl, cookies);
		if (client) return new AcgnxgAdaptor(client, secret, cookies);
		else throw new CreateClientException();
	}

	public async dispose() {
		this.client.dispose();
	}

	public async checkLoginStatus() {
		await info('Checking login status for Acgnxg.');
		let url = 'user.php?o=login';
		let { status, response } = await this.client.get(url, ResponseType.Text);
		url = '/user.php';
		({ status, response } = await this.client.get(url, ResponseType.Text));
		let code = AccountStatus.Inaccessible;
		if (status === 0) {
			await error('Login status for Acgnxg: Inaccessible.');
			code = AccountStatus.Inaccessible;
		} else if (status === 302) {
			await info('Login status for Acgnxg: Unavailable.');
			code = AccountStatus.Unavailable;
		} else if (status === 200) {
			if (
				(response as string).includes(
					'Your request has been blocked, Please complete the captcha to access.',
				)
			) {
				await info('Login status for Acgnxg: Forbidden.');
				code = AccountStatus.Forbidden;
			} else {
				await info('Login status for Acgnxg: Available.');
				code = AccountStatus.Available;
			}
		} else if (status === 403) {
			await info('Login status for Acgnxg: Forbidden.');
			code = AccountStatus.Forbidden;
		} else {
			await error('Login status for Acgnxg: Inaccessible.');
			await debug(format(response));
		}
		return code;
	}
	public async login() {
		await debug('Logging in to Acgnxg.');
		return new Promise<LoginResponse>(async (resolve, _reject) => {
			let webview = await createValidationWebview(
				300,
				65,
				'https://www.acgnx.se/user.php?o=login',
				'Acgnxg_validation',
				'Acgnxg',
				this.cookies,
			);
			let timeout = setTimeout(async () => {
				await debug('Acgnxg validation timeout.');
				resolve({ status: AccountStatus.Unavailable });
				await webview.destroy();
			}, 30000);
			try {
				await poll(async () => {
					let ready = await webview.run(`document.getElementsByClassName("cf-turnstile")[0]`);
					return ready !== 'null';
				});
			} catch {
				await error('Failed to log in to Acgnxg: Inaccessible.');
				resolve({ status: AccountStatus.Inaccessible });
				clearTimeout(timeout);
				await webview.destroy();
			}
			await webview.run(`document.documentElement.style.overflow="hidden";
                    const overlay = document.createElement("div");
                    overlay.style.cssText = "position: fixed; inset: 0; z-index: 9999; background: #888888;";
                    document.body.appendChild(overlay);
                    document.getElementsByClassName("cf-turnstile")[0].style.cssText="position: fixed; left: 0px; top: 0px; z-index: 10000";`);
			webview.setCallback(
				async () => {
					const url = 'user.php?o=login';
					const captcha = await webview.run(
						`let f = document.getElementsByTagName("form")[0]; 
                        new FormData(f).get("cf-turnstile-response")`,
					);
					const form = new FormData();
					form.append('op', 'login');
					form.append('url', 'http%3A%2F%2Fwww.acgnx.se');
					form.append('emailaddress', this.secret.username);
					form.append('password', this.secret.password);
					form.append('cookietime', '315360000');
					form.append('cf-turnstile-response', captcha.slice(1, -1));
					let { status, response } = await this.client.post(
						url,
						{ formData: form },
						ResponseType.Text,
					);
					if (status === 302) {
						await info('Logged in to Acgnxg.');
						const cookie = await this.client.getCookies();
						resolve({ status: AccountStatus.Available, cookie });
					} else if ((response as string).includes('login password is incorrect')) {
						await info('Failed to log in to Acgnxg: Incorrect password.');
						resolve({ status: AccountStatus.Incorrect });
					} else if ((response as string).includes('Email address does not exist')) {
						await info('Failed to log in to Acgnxg: Incorrect username.');
						resolve({ status: AccountStatus.Incorrect });
					} else if ((response as string).includes('Not a valid email address')) {
						await info('Failed to log in to Acgnxg: Invalid username.');
						resolve({ status: AccountStatus.Incorrect });
					} else {
						await error('Failed to log in to Acgnxg: Inaccessible.');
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
	public async checkApiStatus() {
		await debug('Validating API token for Acgnxg.');
		const url = 'user.php?o=api&op=upload';
		const formData = new FormData();
		formData.append('mod', 'upload');
		formData.append('uid', this.secret.uid);
		formData.append('api_token', this.secret.token);
		const { status, response } = await this.client.post(url, { formData }, ResponseType.Json);
		if (status === 0) {
			await error('Acgnxg API is unavailable.');
			await debug(format(response));
			return ApiStatus.Unavailable;
		} else if ((response.code as string).slice(0, 1) === '1') {
			await info('API token for Acgnxg is invalid.');
			return ApiStatus.Unauthorized;
		} else if ((response.code as string).slice(0, 1) === '3') {
			await info('API token for Acgnxg is valid.');
			return ApiStatus.Available;
		} else {
			await error('Acgnxg API is unavailable.');
			await debug(format(response));
			return ApiStatus.Unavailable;
		}
	}
	public async publish(config: TaskConstants.TaskConfig, torrent: File) {
		const url = 'user.php?o=api&op=upload';
		const loginStatus = await this.checkLoginStatus();
		if (loginStatus === AccountStatus.Inaccessible) {
			await error('Acgnxg is inaccessible.');
			return { status: AdaptorConstants.TaskStatus.Error };
		} else if (loginStatus !== AccountStatus.Available) {
			await info('Acgnxg: Abnormal account status.');
			return { status: AdaptorConstants.TaskStatus.Unauthorized };
		}
		const formData = new FormData();
		formData.append('bt_file', torrent);
		formData.append('title', config.title);
		formData.append('intro', config.html);
		formData.append('Anonymous_Post', config.adaptorConfigs.acgnxg.anonymous ? '1' : '0');
		formData.append('Team_Post', config.adaptorConfigs.acgnxg.team ? '1' : '0');
		formData.append('sort_id', config.adaptorConfigs.acgnxg.category);
		formData.append('emule_resource', config.adaptorConfigs.acgnxg.ed2k);
		formData.append('synckey', config.adaptorConfigs.acgnxg.synckey);
		formData.append('discuss_url', config.adaptorConfigs.acgnxg.discuss);
		formData.append('op', 'upload');
		const { status, response } = await this.client.post(url, { formData }, ResponseType.Text);
		if (status === 200) {
			if ((response as string).includes('Congratulations, upload success')) {
				const link =
					'https://www.acgnx.se/' +
					(response as string).match(/href="([\S]*?)">View This Torrent/)![1];
				await info('Acgnxg: Success.');
				return { status: AdaptorConstants.TaskStatus.Complete, url: link };
			} else if (
				(response as string).includes('The Torrent file you are going to upload is already there')
			) {
				const link =
					'https://www.acgnx.se/' +
					(response as string).match(/View original torrent details：<a href="([\S]*?)">/)![1];
				await info('Acgnxg: Torrent already exists.');
				return { status: AdaptorConstants.TaskStatus.Exist, url: link };
			} else {
				await error('Acgnxg publish error.');
				await error(format(response));
				return { status: AdaptorConstants.TaskStatus.Error };
			}
		} else {
			await error(`Acgnxg publish error with status code ${status}.`);
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
	}
	public async publishWithAPI(config: TaskConstants.TaskConfig, torrent: File) {
		const url = 'user.php?o=api&op=upload';
		const apiStatus = await this.checkApiStatus();
		if (apiStatus === AccountConstants.ApiStatus.Unavailable) {
			await error('Acgnxg API is inaccessible.');
			return { status: AdaptorConstants.TaskStatus.Error };
		} else if (apiStatus === AccountConstants.ApiStatus.Unauthorized) {
			await info('Acgnxg: Abnormal API status.');
			return { status: AdaptorConstants.TaskStatus.Unauthorized };
		}
		const formData = new FormData();
		formData.append('bt_file', torrent);
		formData.append('title', config.title);
		formData.append('intro', config.html);
		formData.append('Anonymous_Post', config.adaptorConfigs.acgnxg.anonymous ? '1' : '0');
		formData.append('Team_Post', config.adaptorConfigs.acgnxg.team ? '1' : '0');
		formData.append('sort_id', config.adaptorConfigs.acgnxg.category);
		formData.append('emule_resource', config.adaptorConfigs.acgnxg.ed2k);
		formData.append('synckey', config.adaptorConfigs.acgnxg.synckey);
		formData.append('discuss_url', config.adaptorConfigs.acgnxg.discuss);
		formData.append('uid', this.secret.uid);
		formData.append('api_token', this.secret.token);
		formData.append('mod', 'upload');
		const { status, response } = await this.client.post(url, { formData }, ResponseType.Json);
		if (status === 200) {
			const link = `https://www.acgnx.se/show-${response.infohash}.html`;
			return { status: AdaptorConstants.TaskStatus.Complete, url: link };
		} else if (status === 302) {
			const link = `https://www.acgnx.se/show-${response.infohash}.html`;
			return { status: AdaptorConstants.TaskStatus.Exist, url: link };
		} else {
			await error(`Acgnxg publish error via API with status code ${status}.`);
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
	}
	public async retrieveList(page = 1) {
		const { status, response } = await this.client.get(
			`user.php?o=data&page=${page}`,
			ResponseType.Text,
		);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const inputs = doc.querySelectorAll<HTMLInputElement>('input[name="data_id[]"]');
			const list: AdaptorConstants.TorrentListItem[] = [];
			for (const input of inputs) {
				const tr = input.closest('tr');
				const titleA = tr?.querySelector<HTMLAnchorElement>('a[href^="show-"][href$=".html"]');
				list.push({
					title: titleA!.textContent,
					link: `https://www.acgnx.se/${titleA!.getAttribute('href')}`,
					id: input.value,
				});
			}
			return list;
		} else {
			await error(`Retrieving torrent list from Acgnxg error with status code ${status}.`);
			await error(format(response));
			return [];
		}
	}
	public async retrieveContent(id: string) {
		const { status, response } = await this.client.get(
			`user.php?o=data&act=edit&id=${id}`,
			ResponseType.Text,
		);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const textarea = doc.querySelector<HTMLTextAreaElement>('#intro');
			return textarea?.textContent;
		} else {
			await error(`Retrieving torrent (id=${id}) from Acgnxg error with status code ${status}.`);
			await error(format(response));
		}
	}
	public async updateContent(id: string, title: string, content: string) {
		const { status, response } = await this.client.get(
			`user.php?o=data&act=edit&id=${id}`,
			ResponseType.Text,
		);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const selectCategory = doc.querySelector<HTMLSelectElement>('#sort_id');
			const selectedCategory = selectCategory?.querySelector<HTMLOptionElement>('option[selected]');
			const ed2k = doc.querySelector<HTMLTextAreaElement>('#emule_resource')?.textContent;
			const synckey = doc.querySelector<HTMLInputElement>('#synckey')?.value;
			const discuss = doc.querySelector<HTMLInputElement>('#discuss_url')?.value;
			const team = doc.querySelector<HTMLInputElement>('input[name=Team_Post][checked]');
			const formData = new FormData();
			formData.append('op', 'edit');
			formData.append('id', id);
			formData.append('title', title);
			formData.append('intro', content);
			formData.append('sort_id', selectedCategory!.value);
			formData.append('emule_resource', ed2k ?? '');
			formData.append('synckey', synckey ?? '');
			formData.append('discuss_url', discuss ?? '');
			formData.append('Team_Post', team ? '1' : '0');
			const { status, response: result } = await this.client.post(
				'user.php?o=data',
				{ formData },
				ResponseType.Text,
			);
			if (status === 200) {
				if ((result as string).includes('Successful!')) {
					await info(`Successfully update torrent (id=${id}) for Acgnxg.`);
					return AdaptorConstants.UpdateResult.Success;
				} else {
					await error(`Error updating torrent for Acgnxg.`);
					await error(format(response));
					return AdaptorConstants.UpdateResult.Error;
				}
			} else {
				await error(`Error updating torrent for Acgnxg with status code ${status}.`);
				await error(format(response));
				return AdaptorConstants.UpdateResult.Error;
			}
		} else {
			await error(`Retrieving torrent (id=${id}) from Acgnxg error with status code ${status}.`);
			await error(format(response));
			return AdaptorConstants.UpdateResult.Error;
		}
	}
}
