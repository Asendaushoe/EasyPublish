import { h, ref } from 'vue';
import i18n from '../../../locales/locales.ts';
import {
	Adaptor,
	format,
	CreateClientException,
	AccountConstants,
	Client,
	ResponseType,
	TaskConstants,
	AdaptorConstants,
	LoginResponse,
} from '../../adaptor';
import { globalModal } from '../../validation.ts';
import Dmhy from './Dmhy.vue';
import { info, error, debug } from '@tauri-apps/plugin-log';
import { NFlex, NInput } from 'naive-ui';

const { AccountStatus } = AccountConstants;

export interface AdaptorConfig {
	team: string;
	poster: string;
	tracker: string;
	disableDownloadSeedFile: boolean;
	ed2k: string;
	synckey: string;
	category: string;
	followBangumi: boolean;
}

@Adaptor
export default class DmhyAdaptor {
	static readonly key = 'dmhy';
	static readonly baseUrl = 'https://www.dmhy.org/';
	static readonly loginUrl = 'https://www.dmhy.org/user';
	static readonly format = 'html';
	static readonly component = Dmhy;
	static readonly defaultConfig: AdaptorConfig = {
		team: '0',
		poster: '',
		tracker: '',
		disableDownloadSeedFile: false,
		ed2k: '',
		synckey: '',
		category: '2',
		followBangumi: true,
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
		if (client) return new DmhyAdaptor(client, secret);
		else throw new CreateClientException();
	}

	public async dispose() {
		this.client.dispose();
	}

	public async checkLoginStatus() {
		await info('Checking login status for Dmhy.');
		const url = 'user';
		const { status, response } = await this.client.get(url, ResponseType.Text);
		let code = AccountStatus.Inaccessible;
		if (status === 0) {
			await error('Login status for Dmhy: Inaccessible.');
			code = AccountStatus.Inaccessible;
		} else if (status === 302) {
			await info('Login status for Dmhy: Unavailable.');
			code = AccountStatus.Unavailable;
		} else if (status === 200) {
			await info('Login status for Dmhy: Available.');
			code = AccountStatus.Available;
		} else {
			await error('Login status for Dmhy: Inaccessible.');
			await debug(format(response));
		}
		return code;
	}
	public async login() {
		await debug('Logging in to Dmhy.');
		return new Promise<LoginResponse>(async (resolve, reject) => {
			const url = `common/generate-captcha?code=${Date.now()}`;
			const { status, response } = await this.client.get(url, ResponseType.Blob);
			if (status === 0) {
				await info('Failed to log in to Dmhy: Inaccessible.');
				resolve({ status: AccountStatus.Inaccessible });
			}
			const t = i18n.global.t;
			const captcha = ref('');
			const modal = globalModal?.create({
				title: 'Dmhy',
				preset: 'dialog',
				positiveText: t('accounts.confirm'),
				negativeText: t('accounts.cancel'),
				showIcon: false,
				bordered: true,
				content: () =>
					h(
						NFlex,
						{ wrap: false, justify: 'center' },
						{
							default: () => [
								h('img', { src: URL.createObjectURL(response as Blob), style: { width: '80px' } }),
								h(NInput, {
									value: captcha.value,
									onUpdateValue: val => {
										captcha.value = val;
									},
									style: { width: '200px' },
								}),
							],
						},
					),
			});
			if (!modal) {
				reject('Failed to create modal.');
				return;
			}
			let timeout = setTimeout(async () => {
				await debug('Dmhy validation timeout.');
				modal.destroy();
			}, 30000);
			modal.onBeforeLeave = () => {
				resolve({ status: AccountStatus.Unavailable });
				clearTimeout(timeout);
			};
			modal.onPositiveClick = async () => {
				let code = captcha.value;
				const url = 'user/login';
				const formData = new FormData();
				formData.append('goto', 'https://www.dmhy.org/');
				formData.append('email', this.secret.username);
				formData.append('password', this.secret.password);
				formData.append('login_node', '0');
				formData.append('cookietime', '315360000');
				formData.append('captcha_code', code);
				const { status, response } = await this.client.post(url, { formData }, ResponseType.Text);
				if (status === 0) {
					resolve({ status: AccountStatus.Inaccessible });
				} else if ((response as string).includes('登入成功')) {
					await info('Logged in to Dmhy.');
					const cookie = await this.client.getCookies();
					resolve({ status: AccountStatus.Available, cookie });
				} else if ((response as string).includes('帐户密码错误')) {
					await info('Failed to log in to Dmhy: Incorrect username or password.');
					resolve({ status: AccountStatus.Incorrect });
				} else if ((response as string).includes('验证码错误')) {
					await info('Failed to log in to Dmhy: Incorrect captcha.');
					resolve({ status: AccountStatus.Incorrect });
				} else {
					await error('Failed to log in to Dmhy: Inaccessible.');
					await debug(format(response));
					resolve({ status: AccountStatus.Inaccessible });
				}
				modal.destroy();
			};
		});
	}
	public async publish(config: TaskConstants.TaskConfig, torrent: File) {
		const url = 'topics/add';
		const loginStatus = await this.checkLoginStatus();
		if (loginStatus === AccountStatus.Inaccessible) {
			await error('Dmhy is inaccessible.');
			return { status: AdaptorConstants.TaskStatus.Error };
		} else if (loginStatus !== AccountStatus.Available) {
			await info('Dmhy: Abnormal account status.');
			return { status: AdaptorConstants.TaskStatus.Unauthorized };
		}
		const formData = new FormData();
		formData.append('bt_file', torrent);
		formData.append('bt_data_title', config.title);
		formData.append('bt_data_intro', config.html);
		formData.append('MAX_FILE_SIZE', '2097152');
		formData.append('submit', '提交');
		formData.append('tracker', config.adaptorConfigs.dmhy.tracker);
		formData.append('poster_url', config.adaptorConfigs.dmhy.poster);
		formData.append('team_id', config.adaptorConfigs.dmhy.team);
		formData.append('sort_id', config.adaptorConfigs.dmhy.category);
		formData.append('emule_resource', config.adaptorConfigs.dmhy.ed2k);
		formData.append('synckey', config.adaptorConfigs.dmhy.synckey);
		formData.append(
			'disable_download_seed_file',
			config.adaptorConfigs.dmhy.disableDownloadSeedFile ? '1' : '0',
		);
		const { status, response } = await this.client.post(url, { formData }, ResponseType.Text);
		if (status === 200) {
			if ((response as string).includes('上傳成功')) {
				const link = await this.retrieveLink(config.title);
				await info('Dmhy: Success.');
				if (link) return { status: AdaptorConstants.TaskStatus.Complete, url: link };
				else return { status: AdaptorConstants.TaskStatus.LackURL };
			} else if ((response as string).includes('種子已存在，請不要重複上傳')) {
				const link = await this.retrieveLink(config.title);
				await info('Dmhy: Torrent already exists.');
				return { status: AdaptorConstants.TaskStatus.Exist, url: link };
			} else {
				await error('Dmhy publish error.');
				await error(format(response));
				return { status: AdaptorConstants.TaskStatus.Error };
			}
		} else {
			await error(`Dmhy publish error with status code ${status}.`);
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
	}
	public async retrieveLink(title: string) {
		try {
			const list = await this.retrieveList();
			const torrentItem = list.find(item => item.title === title);
			if (torrentItem) return torrentItem.link;
			else return undefined;
		} catch (err) {
			return undefined;
		}
	}
	public async retrieveList(page = 1) {
		const url = `topics/mlist/page/${page}`;
		const { status, response } = await this.client.get(url, ResponseType.Text);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const rows = doc.querySelectorAll('tr');
			const result: AdaptorConstants.TorrentListItem[] = [];
			for (const tr of rows) {
				const titleA = tr.querySelector<HTMLAnchorElement>('td.title a[href^="/topics/view/"]');
				const editA = tr.querySelector<HTMLAnchorElement>('a[href^="/topics/edit/id/"]');
				if (!titleA || !editA) continue;
				result.push({
					title: titleA.textContent?.trim() ?? '',
					link: `https://www.dmhy.org${titleA.getAttribute('href')}`,
					id: editA.getAttribute('href')!.match(/\/id\/(\d+)/)![1],
				});
			}
			return result;
		} else {
			await error(`Retrieving torrernt list from Dmhy error with status code ${status}.`);
			await error(format(response));
			return [];
		}
	}
	public async retrieveContent(id: string) {
		const { status, response } = await this.client.get(`topics/edit/id/${id}`, ResponseType.Text);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const input = doc.querySelector<HTMLInputElement>('#bt_data_intro');
			return input?.value;
		} else {
			await error(`Retrieving torrent (id=${id}) from Dmhy error with status code ${status}.`);
			await error(format(response));
		}
	}
	public async updateContent(id: string, title: string, content: string) {
		const url = `topics/edit/id/${id}`;
		const { status, response } = await this.client.get(url, ResponseType.Text);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const selectCategory = doc.querySelector<HTMLSelectElement>('#sort_id');
			const selectedCategory = selectCategory?.querySelector<HTMLOptionElement>('option[selected]');
			const poster = doc.querySelector<HTMLInputElement>('#poster_url')?.value;
			const synckey = doc.querySelector<HTMLInputElement>('#synckey')?.value;
			const formData = new FormData();
			formData.append('bt_data_title', title);
			formData.append('bt_data_intro', content);
			formData.append('bt_data_id', id);
			formData.append('sort_id', selectedCategory!.value);
			formData.append('poster_url', poster ?? '');
			formData.append('synckey', synckey ?? '');
			formData.append('submit', '提交');
			const { status, response: result } = await this.client.post(
				url,
				{ formData },
				ResponseType.Text,
			);
			if (status === 200) {
				if ((result as string).includes('修改成功')) {
					await info(`Successfully update torrent (id=${id}) for Dmhy.`);
					return AdaptorConstants.UpdateResult.Success;
				} else {
					await error(`Error updating torrent for Dmhy.`);
					await error(format(response));
					return AdaptorConstants.UpdateResult.Error;
				}
			} else {
				await error(`Error updating torrent for Dmhy with status code ${status}.`);
				await error(format(response));
				return AdaptorConstants.UpdateResult.Error;
			}
		} else {
			await error(`Retrieving torrent (id=${id}) from Dmhy error with status code ${status}.`);
			await error(format(response));
			return AdaptorConstants.UpdateResult.Error;
		}
	}
}
