import {
	Adaptor,
	CreateClientException,
	AccountConstants,
	Client,
	ResponseType,
	TaskConstants,
	AdaptorConstants,
	format,
} from '../../adaptor';
import { info, error, debug } from '@tauri-apps/plugin-log';
import Bangumi from './Bangumi.vue';
import { MD5 } from 'crypto-js';

const { AccountStatus } = AccountConstants;

export interface AdaptorConfig {
	sync: boolean;
	btskey: string;
	category: string;
	team: string | null;
}

@Adaptor
export default class BangumiAdaptor {
	static readonly key = 'bangumi';
	static readonly baseUrl = 'https://bangumi.moe/api/';
	static readonly loginUrl = 'https://bangumi.moe';
	static readonly format = 'html';
	static readonly component = Bangumi;
	static readonly defaultConfig: AdaptorConfig = {
		sync: false,
		btskey: '',
		category: '549ef207fe682f7549f1ea90',
		team: null,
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
		if (client) return new BangumiAdaptor(client, secret);
		else throw new CreateClientException();
	}

	public async dispose() {
		this.client.dispose();
	}

	public async checkLoginStatus() {
		await info('Checking login status for Bangumi.');
		const url = 'team/myteam';
		const { status, response } = await this.client.get(url, ResponseType.Text);
		let code = AccountStatus.Inaccessible;
		if (status === 0) {
			await error('Login status for Bangumi: Inaccessible.');
			code = AccountStatus.Inaccessible;
		} else if (response == '[]') {
			await info('Login status for Bangumi: Unavailable.');
			code = AccountStatus.Unavailable;
		} else {
			await info('Login status for Bangumi: Available.');
			code = AccountStatus.Available;
		}
		return code;
	}
	public async login() {
		await debug('Logging in to Bangumi.');
		const url = 'user/signin';
		const { status, response } = await this.client.post(
			url,
			{
				jsonObject: {
					username: this.secret.username,
					password: MD5(this.secret.password).toString(),
				},
			},
			ResponseType.Json,
		);
		if (status === 0) {
			await error('Failed to log in to Bangumi: Inaccessible.');
			return { status: AccountStatus.Inaccessible };
		}
		if ((response as any).success) {
			await info('Logged in to Bangumi.');
			const cookie = await this.client.getCookies();
			return { status: AccountStatus.Available, cookie };
		} else {
			await info('Failed to log in to Bangumi: Incorrect username or password.');
			return { status: AccountStatus.Incorrect };
		}
	}
	public async publish(config: TaskConstants.TaskConfig, torrent: File) {
		const url = 'torrent/add';
		const loginStatus = await this.checkLoginStatus();
		if (loginStatus === AccountStatus.Inaccessible) {
			await error('Bangumi is inaccessible.');
			return { status: AdaptorConstants.TaskStatus.Error };
		} else if (loginStatus !== AccountStatus.Available) {
			await info('Bangumi: Abnormal account status.');
			return { status: AdaptorConstants.TaskStatus.Unauthorized };
		}
		const formData = new FormData();
		formData.append('file', torrent);
		formData.append('category_tag_id', config.adaptorConfigs.bangumi.category);
		formData.append('title', config.title);
		formData.append('introduction', config.html);
		formData.append('tag_ids', config.adaptorConfigs.bangumi.tags.toString() ?? '');
		formData.append('btskey', config.adaptorConfigs.bangumi.btskey ?? '');
		if (config.adaptorConfigs.bangumi.credential)
			formData.append('team_id', config.adaptorConfigs.bangumi.credential);
		if (config.adaptorConfigs.bangumi.sync) formData.append('teamsync', '1');
		const { status, response } = await this.client.post(url, { formData }, ResponseType.Json);
		if (status !== 200) {
			await error(`Bangumi publish error with status code ${status}.`);
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
		if (response.success === true) {
			const link = 'https://bangumi.moe/torrent/' + response.torrent._id;
			await info('Bangumi: Success.');
			return { status: AdaptorConstants.TaskStatus.Complete, url: link };
		} else if (
			response.success === false &&
			(response.message as string).includes('torrent same as')
		) {
			const link = 'https://bangumi.moe/torrent/' + (response.message as string).slice(16);
			await info('Bangumi: Torrent already exists.');
			return { status: AdaptorConstants.TaskStatus.Exist, url: link };
		} else {
			await error('Bangumi publish error.');
			await error(format(response));
			return { status: AdaptorConstants.TaskStatus.Error };
		}
	}

	public async retrieveList(page = 1) {
		const { status, response } = await this.client.get(`torrent/my?p=${page}`, ResponseType.Json);
		if (status === 200) {
			return (response.torrents as any[]).map(item => {
				return { title: item.title, id: item._id, link: `https://bangumi.moe/torrent/${item._id}` };
			});
		} else {
			await error(`Retrieving torrent list from Bangumi error with status code ${status}.`);
			await error(format(response));
			return [];
		}
	}

	public async retrieveContent(id: string) {
		const { status, response } = await this.client.post(
			'torrent/fetch',
			{ jsonObject: { _id: id } },
			ResponseType.Json,
		);
		if (status === 200) {
			return response.introduction;
		} else {
			await error(`Retrieving torrent (id=${id}) from Bangumi error with status code ${status}.`);
			await error(format(response));
		}
	}

	public async updateContent(id: string, title: string, content: string) {
		const { status, response } = await this.client.post(
			'torrent/fetch',
			{ jsonObject: { _id: id } },
			ResponseType.Json,
		);
		if (status === 200) {
			const data = {
				_id: id,
				title,
				introduction: content,
				btskey: response.btskey,
				category_tag_id: response.category_tag_id,
				tag_ids: response.tag_ids,
				team_id: response.team_id,
			};
			const { status, response: result } = await this.client.post(
				'torrent/update',
				{ jsonObject: data },
				ResponseType.Json,
			);
			if (status === 200) {
				if (result.success === true) {
					await info(`Successfully update torrent (id=${id}) for Bangumi.`);
					return AdaptorConstants.UpdateResult.Success;
				} else {
					await error('Failed to update torrent for Bangumi.');
					await error(format(response));
					return AdaptorConstants.UpdateResult.Failed;
				}
			} else {
				await error(`Error updating torrent for Bangumi with status code ${status}`);
				await error(format(response));
				return AdaptorConstants.UpdateResult.Error;
			}
		} else {
			await error(`Retrieving torrent (id=${id}) from Bangumi error with status code ${status}.`);
			await error(format(response));
			return AdaptorConstants.UpdateResult.Error;
		}
	}
}
