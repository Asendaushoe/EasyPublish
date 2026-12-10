/* 处理应用保存的配置，包括应用配置和用户配置 */

import { LazyStore } from '@tauri-apps/plugin-store';
import { info, error, debug } from '@tauri-apps/plugin-log';
import { GlobalConstants, TaskConstants, AccountConstants, VCBConstants } from '../utils/constants';
import { invoke } from '@tauri-apps/api/core';
import {
	BaseDirectory,
	exists,
	mkdir,
	readFile,
	readTextFile,
	remove,
	writeFile,
	writeTextFile,
} from '@tauri-apps/plugin-fs';
import { join } from '@tauri-apps/api/path';

//应用程序本地设置持久化
export class ApplicationConfig {
	private config?: LazyStore;

	//初始化
	public async initialize() {
		await debug('Loading configuration file.');
		this.config = new LazyStore('config.json', {
			autoSave: true,
			defaults: GlobalConstants.defaultStorage,
		});
		await info('Configuration file loaded.');
	}

	//读写
	public async set<T>(key: string, value: T) {
		await this.config?.set(key, value);
	}
	public async get<T>(key: string) {
		return await this.config?.get<T>(key);
	}
}

export interface AccountSecret {
	key: string;
	username: string;
	password: string;
	uid: string;
	token: string;
}

export interface Credential {
	name: string;
	accounts: AccountSecret[];
}

type CookieStore = Record<string, Record<string, string>>;

//用户数据加密存储
export class UserCredential {
	private credentials: Credential[] = [];
	public defaultCredential = 'default';
	private emptyAccount = (key: string): AccountSecret => {
		return {
			key,
			username: '',
			password: '',
			uid: '',
			token: '',
		};
	};

	//从存储读写数据
	public async read() {
		await debug('Reading user credentials from storage.');
		try {
			const credentialStr = await invoke<string>('get_credential');
			this.credentials = JSON.parse(credentialStr || '[]');
			await debug('User credentials read from storage.');
		} catch {
			await error('Error reading user credentials from storage.');
		}
	}
	public async write() {
		await debug('Writing user credentials to storage.');
		try {
			await invoke('set_credential', { credentialStr: JSON.stringify(this.credentials) });
			await debug('User credentials written to storage.');
		} catch {
			await error('Error writing user credentials to storage.');
		}
	}

	//重置
	public async reset() {
		await debug('Clearing user credentials.');
		try {
			await invoke('remove_credentials');
			await info('User credentials cleared.');
		} catch {
			await error('Error clearing user credentials.');
		}
	}

	//获取数据
	public get(site: string, credential = this.defaultCredential) {
		let cred = this.credentials.find(value => value.name === credential) ?? {
			name: credential,
			accounts: [],
		};
		let account = cred.accounts.find(value => value.key === site) ?? this.emptyAccount(site);
		return account;
	}

	//设置数据
	public set(site: string, value: AccountSecret, credential = this.defaultCredential) {
		let cred = this.credentials.find(value => value.name === credential);
		if (!cred) {
			cred = { name: credential, accounts: [] };
			this.credentials.push(cred);
		}
		let accountIndex = cred.accounts.findIndex(value => value.key === site);
		if (accountIndex === -1) cred.accounts.push(value);
		else cred.accounts[accountIndex] = value;
		this.write();
	}

	//删除某个身份
	public async remove(credential: string) {
		this.credentials = this.credentials.filter(cred => cred.name !== credential);
		await this.write();
	}

	//读写cookie到存储
	public async loadSiteCookies(site: string, credential = this.defaultCredential) {
		await debug(`Reading cookies for "${credential}-${site}" from storage.`);
		return (await this.loadCookies(credential))[site] ?? '[]';
	}
	public async loadCookies(credential = this.defaultCredential) {
		try {
			await debug(`Reading cookies for "${credential}" from storage.`);
			const cookieStr = (await invoke<string>('load_cookies')) || '{}';
			const cookies: CookieStore = JSON.parse(cookieStr);
			await debug(`Cookies for "${credential}" read from storage.`);
			return cookies[credential] ?? {};
		} catch {
			await error('Error reading cookies from storage.');
			return {};
		}
	}
	public async saveSiteCookies(str: string, site: string, credential = this.defaultCredential) {
		try {
			await debug(`Writing cookies for "${credential}-${site}" to storage.`);
			const cookieStr = await invoke<string>('load_cookies');
			const cookies: CookieStore = JSON.parse(cookieStr || '{}');
			cookies[credential] ??= {};
			cookies[credential][site] = str;
			await invoke('save_cookies', { cookieStr: JSON.stringify(cookies) });
			await debug('Cookies written to storage.');
		} catch (err) {
			await error('Error writing cookies to storage.');
		}
	}
	public async saveCookies(str: string, credential = this.defaultCredential) {
		try {
			await debug(`Writing cookies for "${credential}" to storage.`);
			const cookieStr = await invoke<string>('load_cookies');
			const cookies: CookieStore = JSON.parse(cookieStr || '{}');
			cookies[credential] = JSON.parse(str);
			await invoke('save_cookies', { cookieStr: JSON.stringify(cookies) });
			await debug('Cookies written to storage.');
		} catch (err) {
			await error('Error writing cookies to storage.');
		}
	}
	public async removeCookies(credential = this.defaultCredential) {
		try {
			await debug('Removing cookies.');
			const cookieStr: CookieStore = JSON.parse(await invoke<string>('load_cookies'));
			delete cookieStr[credential];
			await invoke('save_cookies', { cookieStr: JSON.stringify(cookieStr) });
			await debug(`Cookies for ${credential} removed.`);
		} catch (err) {
			await error('Error removing cookies.');
		}
	}
}

interface AccountConfig {
	key: string;
	apiPreference: AccountConstants.ApiPreference;
	recordTime: number;
	accountStatus: AccountConstants.AccountStatus;
	apiStatus: AccountConstants.ApiStatus;
	enabled: boolean;
	config?: any;
}

//配置各账号信息
export class UserConfig {
	private configs?: LazyStore;
	public defaultCredential = 'default';
	private emptyAccountConfig = (key: string): AccountConfig => {
		return {
			key,
			apiPreference: AccountConstants.ApiPreference.Never,
			enabled: false,
			recordTime: 0,
			accountStatus: AccountConstants.AccountStatus.Disabled,
			apiStatus: AccountConstants.ApiStatus.Unset,
		};
	};

	//初始化
	public async initialize() {
		await debug('Loading user configuration.');
		this.configs = new LazyStore('user.json', {
			autoSave: true,
			defaults: {},
		});
		await info('User configuration loaded.');
	}

	//获取数据
	public async get(site: string, credential = this.defaultCredential) {
		let accounts = (await this.configs?.get<AccountConfig[]>(credential)) ?? [];
		let account = accounts.find(value => value.key === site) ?? this.emptyAccountConfig(site);
		return account;
	}

	//设置配置
	public async set(site: string, value: AccountConfig, credential = this.defaultCredential) {
		let accounts = (await this.configs?.get<AccountConfig[]>(credential)) ?? [];
		let accountIndex = accounts.findIndex(value => value.key === site);
		if (accountIndex === -1) accounts.push(value);
		else accounts[accountIndex] = value;
		this.configs?.set(credential, accounts);
	}

	//获取所有身份
	public async list() {
		return (await this.configs?.keys()) ?? [];
	}

	//删除某个身份
	public async remove(credential: string) {
		await this.configs?.delete(credential);
	}
}

//任务信息存储
export class TaskInfo {
	private tasks?: LazyStore;
	//获取任务列表
	public async getTasklist() {
		return (await this.tasks!.get<TaskConstants.TaskInfo[]>('tasks')) ?? [];
	}
	public async setTasklist(value: TaskConstants.TaskInfo[]) {
		return await this.tasks!.set('tasks', value);
	}
	//初始化
	public async initialize() {
		await debug('Loading task information.');
		this.tasks = new LazyStore('task.json', {
			autoSave: true,
			defaults: {},
		});
		if (!(await exists('tasks', { baseDir: BaseDirectory.AppData })))
			await mkdir('tasks', { baseDir: BaseDirectory.AppData });
		await info('Task information loaded.');
	}
	//获取某个任务信息
	public async getTask(time: number) {
		const list = await this.getTasklist();
		return list.find(item => item.time === time);
	}
	public async setTask(time: number, value: TaskConstants.TaskInfo) {
		const list = await this.getTasklist();
		let index = list.findIndex(item => item.time === time) ?? -1;
		if (index === -1) list.push(value);
		else list[index] = value;
		await this.setTasklist(list);
	}
	//删除任务
	public async removeTask(time: number) {
		const list = await this.getTasklist();
		await this.setTasklist(list.filter(item => item.time !== time));
		if (await exists(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData }))
			await remove(await join('tasks', time.toString()), {
				baseDir: BaseDirectory.AppData,
				recursive: true,
			});
	}
	//获取任务配置
	static async readTaskConfig(time: number) {
		if (await exists(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData })) {
			const taskConf: TaskConstants.TaskConfig = JSON.parse(
				await readTextFile(await join('tasks', time.toString(), 'config.json'), {
					baseDir: BaseDirectory.AppData,
				}),
			);
			return taskConf;
		} else {
			return undefined;
		}
	}
	static async writeTaskConfig(time: number, config: TaskConstants.TaskConfig) {
		if (!(await exists(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData }))) {
			await mkdir(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData });
		}
		await writeTextFile(
			await join('tasks', time.toString(), 'config.json'),
			JSON.stringify(config),
			{
				baseDir: BaseDirectory.AppData,
			},
		);
	}
	static async readVCBConfig(time: number) {
		if (await exists(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData })) {
			const taskConf: VCBConstants.VCBConfig = JSON.parse(
				await readTextFile(await join('tasks', time.toString(), 'vcb-config.json'), {
					baseDir: BaseDirectory.AppData,
				}),
			);
			return taskConf;
		} else {
			return undefined;
		}
	}
	static async writeVCBConfig(time: number, config: VCBConstants.VCBConfig) {
		if (!(await exists(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData }))) {
			await mkdir(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData });
		}
		await writeTextFile(
			await join('tasks', time.toString(), 'vcb-config.json'),
			JSON.stringify(config),
			{
				baseDir: BaseDirectory.AppData,
			},
		);
	}
	//存取文件(种子、发布图)
	static async saveFile(time: number, name: string, data: File) {
		if (!(await exists(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData }))) {
			await mkdir(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData });
		}
		await writeFile(
			await join('tasks', time.toString(), name),
			new Uint8Array(await data.arrayBuffer()),
			{
				baseDir: BaseDirectory.AppData,
			},
		);
	}
	static async loadFile(time: number, name: string) {
		const bytes = await readFile(await join('tasks', time.toString(), name), {
			baseDir: BaseDirectory.AppData,
		});
		return new File([bytes], name);
	}
}

export class TemplateInfo {
	private templates?: LazyStore;
	//获取任务列表
	public async getTemplatelist() {
		return (await this.templates!.get<TaskConstants.TemplateInfo[]>('templates')) ?? [];
	}
	public async setTemplatelist(value: TaskConstants.TemplateInfo[]) {
		return await this.templates!.set('templates', value);
	}
	//初始化
	public async initialize() {
		await debug('Loading template information.');
		this.templates = new LazyStore('template.json', {
			autoSave: true,
			defaults: {},
		});
		if (!(await exists('templates', { baseDir: BaseDirectory.AppData })))
			await mkdir('templates', { baseDir: BaseDirectory.AppData });
		await info('Template information loaded.');
	}
	//获取某个任务信息
	public async getTemplate(time: number) {
		const list = await this.getTemplatelist();
		return list.find(item => item.time === time);
	}
	public async setTemplate(time: number, value: TaskConstants.TemplateInfo) {
		const list = await this.getTemplatelist();
		let index = list.findIndex(item => item.time === time) ?? -1;
		if (index === -1) list.push(value);
		else list[index] = value;
		await this.setTemplatelist(list);
	}
	//删除任务
	public async removeTemplate(time: number) {
		const list = await this.getTemplatelist();
		await this.setTemplatelist(list.filter(item => item.time !== time));
		if (await exists(await join('tasks', time.toString()), { baseDir: BaseDirectory.AppData }))
			await remove(await join('tasks', time.toString()), {
				baseDir: BaseDirectory.AppData,
				recursive: true,
			});
	}
}

export const userCred = new UserCredential();
export const appConf = new ApplicationConfig();
export const userConf = new UserConfig();
export const taskInfo = new TaskInfo();
export const templateInfo = new TemplateInfo();
