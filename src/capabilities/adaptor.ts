import { DefineComponent, MaybeRef } from 'vue';
import { AccountConstants, TaskConstants, AdaptorConstants } from '../utils/constants';
export { AccountConstants, TaskConstants, AdaptorConstants } from '../utils/constants';
export { Client, ResponseType } from './network';
import { AccountSecret } from './storage';
export type { AccountSecret } from './storage';
export { default as createValidationWebview } from './validation';
export { format } from '../utils/universal';

import BangumiAdaptor from './adaptors/Bangumi/bangumi';
import NyaaAdaptor from './adaptors/Nyaa/nyaa';
import AcgripAdaptor from './adaptors/Acgrip/acgrip';
import DmhyAdaptor from './adaptors/Dmhy/dmhy';
import AcgnxaAdaptor from './adaptors/Acgnxa/acgnxa';
import AcgnxgAdaptor from './adaptors/Acgnxg/acgnxg';

export interface LoginResponse {
	status: AccountConstants.AccountStatus;
	cookie?: string;
}

export class CreateClientException extends Error {
	constructor() {
		super('Failed to create client');
	}
}

//约束组件类型
interface ComponentExpose {
	valid: MaybeRef<boolean>;
}
interface ComponentProps {
	taskConfig: TaskConstants.TaskConfig;
	adaptorConfig: object;
	cookies: string;
}
type ComponentEmits = {
	'update:taskConfig': (value: TaskConstants.TaskConfig) => void;
};
export type ComponentType = DefineComponent<
	ComponentProps,
	ComponentExpose,
	{},
	{},
	{},
	{},
	{},
	ComponentEmits
>;

//adaptor类型定义,adaptor必须符合该定义
//类定义
export interface AdaptorInstance {
	dispose: () => Promise<void>;
	checkLoginStatus: () => Promise<AccountConstants.AccountStatus>;
	checkApiStatus?: () => Promise<AccountConstants.ApiStatus>;
	login: () => Promise<LoginResponse>;
	publish: (
		config: TaskConstants.TaskConfig,
		torrent: File,
	) => Promise<AdaptorConstants.PublishResult>;
	publishWithAPI?: (
		config: TaskConstants.TaskConfig,
		torrent: File,
	) => Promise<AdaptorConstants.PublishResult>;
	retrieveLink?: (title: string) => Promise<string | undefined>;
	retrieveList: (page?: number) => Promise<AdaptorConstants.TorrentListItem[]>;
	retrieveContent: (id: string) => Promise<string | undefined>;
	updateContent: (
		id: string,
		title: string,
		content: string,
	) => Promise<AdaptorConstants.UpdateResult>;
}
//静态类型约束
interface AdaptorStatic<T extends AdaptorInstance = AdaptorInstance> {
	readonly key: string;
	readonly baseUrl: string;
	readonly loginUrl: string;
	readonly format: 'html' | 'markdown' | 'bbcode';
	readonly defaultConfig: any;
	readonly component: ComponentType | null;
	create(adaptorConfig: any, cookies: string, secret: AccountSecret): Promise<T>;
}
//装饰器强制类型检查
export function Adaptor<I extends AdaptorInstance, T extends AdaptorStatic<I>>(_constructor: T) {}

export const adaptors: Record<string, AdaptorStatic> = {
	bangumi: BangumiAdaptor,
	nyaa: NyaaAdaptor,
	acgrip: AcgripAdaptor,
	dmhy: DmhyAdaptor,
	acgnxa: AcgnxaAdaptor,
	acgnxg: AcgnxgAdaptor,
};
