import {
	Adaptor,
	format,
	CreateClientException,
	AccountConstants,
	Client,
	ResponseType,
	TaskConstants,
	AdaptorConstants,
} from '../../adaptor';
import Acgrip from './Acgrip.vue';
import { info, error, debug } from '@tauri-apps/plugin-log';

const { AccountStatus, ApiStatus } = AccountConstants;

export interface AdaptorConfig {
	postAsTeam: boolean;
	category: string;
	series: string;
	followBangumi: boolean;
}

@Adaptor
export default class AcgripAdaptor {
	static readonly key = 'acgrip';
	static readonly baseUrl = 'https://acg.rip/';
	static readonly loginUrl = 'https://acg.rip/users/cp';
	static readonly format = 'bbcode';
	static readonly component = Acgrip;
	static readonly defaultConfig: AdaptorConfig = {
		postAsTeam: false,
		category: '1',
		series: '0',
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
		if (client) return new AcgripAdaptor(client, secret);
		else throw new CreateClientException();
	}

	public async dispose() {
		this.client.dispose();
	}

	public async checkLoginStatus() {
		await info('Checking login status for Acgrip.');
		const url = 'cp';
		const { status, response } = await this.client.get(url, ResponseType.Text);
		let code = AccountStatus.Inaccessible;
		if (status === 0) {
			await error('Login status for Acgrip: Inaccessible.');
			code = AccountStatus.Inaccessible;
		} else if (status === 302) {
			await info('Login status for Acgrip: Unavailable.');
			code = AccountStatus.Unavailable;
		} else if (status === 200) {
			await info('Login status for Acgrip: Available.');
			code = AccountStatus.Available;
		} else {
			await error('Login status for Acgrip: Inaccessible.');
			await debug(format(response));
		}
		return code;
	}
	public async login() {
		await debug('Logging in to Acgrip.');
		const url = 'users/sign_in';
		let { status, response } = await this.client.get(url, ResponseType.Text);
		if (status === 0) {
			await info('Failed to log in to Acgrip: Inaccessible.');
			return { status: AccountStatus.Inaccessible };
		}
		const token = new DOMParser()
			.parseFromString(response, 'text/html')
			.querySelector('meta[name="csrf-token"]')!
			.getAttribute('content')!;
		const formData = new FormData();
		formData.append('authenticity_token', token);
		formData.append('user[email]', this.secret.username);
		formData.append('user[password]', this.secret.password);
		formData.append('user[remember_me]', '1');
		formData.append('commit', '登录');
		({ status, response } = await this.client.post(url, { formData }, ResponseType.Text));
		if (status === 0) {
			await error('Failed to log in to Acgrip: Inaccessible.');
			return { status: AccountStatus.Inaccessible };
		} else if (status === 302) {
			await info('Logged in to Acgrip.');
			const cookie = await this.client.getCookies();
			return { status: AccountStatus.Available, cookie };
		} else if ((response as string).includes('邮箱或密码错误')) {
			await info('Failed to log in to Acgrip: Incorrect username or password.');
			return { status: AccountStatus.Incorrect };
		} else {
			await error('Failed to log in to Acgrip: Inaccessible.');
			await debug(format(response));
			return { status: AccountStatus.Inaccessible };
		}
	}
	public async checkApiStatus() {
		await debug('Validating API token for Acgrip.');
		const url = 'api/post';
		const formData = new FormData();
		formData.append('token', this.secret.token);
		const { status, response } = await this.client.post(url, { formData }, ResponseType.Json);
		if (status === 0) {
			await error('Acgrip API is unavailable.');
			await debug(format(response));
			return ApiStatus.Unavailable;
		} else if (response.error === 'INVALID_TOKEN') {
			await info('API token for Acgrip is invalid.');
			return ApiStatus.Unauthorized;
		} else if (response.error === 'param is missing or the value is empty: post') {
			await info('API token for Acgrip is valid.');
			return ApiStatus.Available;
		} else {
			await error('Acgrip API is unavailable.');
			await debug(format(response));
			return ApiStatus.Unavailable;
		}
	}
	public async publish(config: TaskConstants.TaskConfig, torrent: File) {
		let url = 'cp/posts/upload';
		const loginStatus = await this.checkLoginStatus();
		if (loginStatus === AccountStatus.Inaccessible) {
			await error('Acgrip is inaccessible.');
			return { status: AdaptorConstants.TaskStatus.Error };
		} else if (loginStatus !== AccountStatus.Available) {
			await info('Acgrip: Abnormal account status.');
			return { status: AdaptorConstants.TaskStatus.Unauthorized };
		}
		let { status, response } = await this.client.get(url, ResponseType.Text);
		if (status !== 200) {
			await error(`Acgrip publish error with status code ${status}.`);
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
		const token = new DOMParser()
			.parseFromString(response, 'text/html')
			.querySelector('meta[name="csrf-token"]')!
			.getAttribute('content')!;
		const formData = new FormData();
		formData.append('authenticity_token', token);
		formData.append('post[torrent]', torrent);
		formData.append('post[title]', config.title);
		formData.append('post[content]', config.bbcode);
		formData.append('post[category_id]', config.adaptorConfigs.acgrip.category);
		formData.append('post[series_id]', config.adaptorConfigs.acgrip.series);
		formData.append('post[post_as_team]', config.adaptorConfigs.acgrip.postAsTeam ? '1' : '0');
		formData.append('commit', '发布');
		url = '/cp/posts';
		({ status, response } = await this.client.post(url, { formData }, ResponseType.Text));
		if (status === 302) {
			const link = await this.retrieveLink(config.title);
			await info('Acgrip: Success.');
			if (link) return { status: AdaptorConstants.TaskStatus.Complete, url: link };
			else return { status: AdaptorConstants.TaskStatus.LackURL };
		} else if (status === 200) {
			if ((response as string).includes('已存在相同的种子')) {
				const link = await this.retrieveLink(config.title);
				await info('Acgrip: Torrent already exists.');
				return { status: AdaptorConstants.TaskStatus.Exist, url: link };
			} else {
				await error('Acgrip publish error.');
				await error(format(response));
				return { status: AdaptorConstants.TaskStatus.Error };
			}
		} else {
			await error(`Acgrip publish error with status code ${status}.`);
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
	}
	public async publishWithAPI(config: TaskConstants.TaskConfig, torrent: File) {
		const url = 'api/post';
		const apiStatus = await this.checkApiStatus();
		if (apiStatus === AccountConstants.ApiStatus.Unavailable) {
			await error('Acgrip API is inaccessible.');
			return { status: AdaptorConstants.TaskStatus.Error };
		} else if (apiStatus === AccountConstants.ApiStatus.Unauthorized) {
			await info('Acgrip: Abnormal API status.');
			return { status: AdaptorConstants.TaskStatus.Unauthorized };
		}
		const formData = new FormData();
		formData.append('token', this.secret.token);
		formData.append('post[torrent]', torrent);
		formData.append('post[title]', config.title);
		formData.append('post[content]', config.bbcode);
		formData.append('post[category_id]', config.adaptorConfigs.acgrip.category);
		formData.append('post[series_id]', config.adaptorConfigs.acgrip.series);
		formData.append('post[post_as_team]', config.adaptorConfigs.acgrip.postAsTeam ? '1' : '0');
		const { status, response } = await this.client.post(url, { formData }, ResponseType.Json);
		if (status === 201) {
			const link = `https://acg.rip/t/${response.id}`;
			return { status: AdaptorConstants.TaskStatus.Complete, url: link };
		}
		if (status === 200) {
			if (response.error && response.error === 'DUPLICATE_TORRENT') {
				return { status: AdaptorConstants.TaskStatus.Exist };
			} else {
				await error(`Acgrip publish error: ${response.error}:${response.message}`);
				return { status: AdaptorConstants.TaskStatus.Error };
			}
		} else {
			await error(`Acgrip publish error with status code ${status}.`);
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
	}
	public async retrieveLink(title: string) {
		try {
			const list = await this.retrieveList();
			const torrentItem = list.find(item => item.title === title);
			if (torrentItem) return torrentItem.link;
		} catch (err) {
			return undefined;
		}
	}
	public async retrieveList(page = 1) {
		const url = `cp/posts?page=${page}`;
		const { status, response } = await this.client.get(url, ResponseType.Text);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const items = doc.querySelectorAll<HTMLDivElement>('div.list-group-item');
			const result: AdaptorConstants.TorrentListItem[] = [];
			for (const item of items) {
				const titleA = item.querySelector<HTMLAnchorElement>('div.list-group-item-heading a');
				if (!titleA) continue;
				result.push({
					title: titleA.textContent?.trim() ?? '',
					link: `https://acg.rip${titleA.getAttribute('href')}`,
					id: titleA.getAttribute('href')!.match(/\/t\/(\d+)/)![1],
				});
			}
			return result;
		} else {
			await error(`Retrieving torrent list from Acgrip error with status code ${status}.`);
			await error(format(response));
			return [];
		}
	}
	public async retrieveContent(id: string) {
		const { status, response } = await this.client.get(`cp/posts/${id}/edit`, ResponseType.Text);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const textarea = doc.querySelector<HTMLTextAreaElement>('#post_content');
			return textarea?.textContent;
		} else {
			await error(`Retrieving torrent (id=${id}) from Acgrip error with status code ${status}.`);
			await error(format(response));
		}
	}
	public async updateContent(id: string, title: string, content: string) {
		const { status, response } = await this.client.get(`cp/posts/${id}/edit`, ResponseType.Text);
		if (status === 200) {
			const doc = new DOMParser().parseFromString(response, 'text/html');
			const selectCategory = doc.querySelector<HTMLSelectElement>('#post_category_id');
			const selectedCategory = selectCategory?.querySelector<HTMLOptionElement>('option[selected]');
			const selectSeries = doc.querySelector<HTMLSelectElement>('#post_series_id');
			const selectedSeries = selectSeries?.querySelector<HTMLOptionElement>('option[selected]');
			const teamPost =
				doc.querySelector<HTMLInputElement>('#post_post_as_team')?.hasAttribute('checked') ?? false;
			const token = doc.querySelector('meta[name="csrf-token"]')!.getAttribute('content')!;
			const formData = new FormData();
			formData.append('_method', 'patch');
			formData.append('authenticity_token', token);
			formData.append('post[title]', title);
			formData.append('post[content]', content);
			formData.append('post[category_id]', selectedCategory?.value!);
			formData.append('post[series_id]', selectedSeries?.value!);
			formData.append('post[post_as_team]', teamPost ? '1' : '0');
			const { status } = await this.client.post(`cp/posts/${id}`, { formData }, ResponseType.Text);
			if (status === 302) {
				await info(`Successfully update torrent (id=${id}) for Acgrip.`);
				return AdaptorConstants.UpdateResult.Success;
			} else {
				await error(`Error updating torrent for Acgrip with status code ${status}.`);
				await error(format(response));
				return AdaptorConstants.UpdateResult.Error;
			}
		} else {
			await error(`Retrieving torrent (id=${id}) from Acgrip error with status code ${status}.`);
			await error(format(response));
			return AdaptorConstants.UpdateResult.Error;
		}
	}
}
