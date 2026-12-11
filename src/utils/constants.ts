export namespace SettingsConstants {
	export const protocolOptions = [
		{ label: 'http://', value: 'http://' },
		{ label: 'https://', value: 'https://' },
		{ label: 'socks5://', value: 'socks5://' },
	];
	export const languageOptions = [
		{ label: '简体中文', value: 'zhCN' },
		{ label: 'English', value: 'enUS' },
	];
	export const logLevelOptions = [
		{ label: 'Trace', value: 'TRACE' },
		{ label: 'Debug', value: 'DEBUG' },
		{ label: 'Info', value: 'INFO' },
		{ label: 'Warn', value: 'WARN' },
		{ label: 'Error', value: 'ERROR' },
		{ label: 'Off', value: 'OFF' },
	];
	export const externalUrl = {
		source: 'https://github.com/vcb-s/EasyPublish',
		licenses: 'https://github.com/vcb-s/EasyPublish/blob/main/THIRD-PARTY-NOTICES.txt',
		doc: 'https://github.com/vcb-s/EasyPublish/blob/main/docs/README.md',
	};
}

import { zhCN, enUS } from 'naive-ui';
import { ComposerTranslation } from 'vue-i18n';
export namespace GlobalConstants {
	export const languageMap = new Map([
		['zhCN', zhCN],
		['enUS', enUS],
	]);

	export const defaultUserAgent = {
		windows:
			'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36',
		android:
			'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36',
		linux:
			'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
		macos: '',
		ios: '',
	};

	export const defaultStorage = {
		language: 'zhCN',
		theme: true,
		themeColor: '#AFB4FF',
		defaultCredential: 'Default',
		credentials: ['default'],
		proxyProtocol: 'http://',
		proxyUrl: '',
		userAgent: '',
		logLevel: 'INFO',
		security: false,
		torrentLimit: 20,
	};
}

export namespace LogConstants {
	export const levelOptions = [
		{ label: 'Trace', value: 'TRACE' },
		{ label: 'Debug', value: 'DEBUG' },
		{ label: 'Info', value: 'INFO' },
		{ label: 'Warn', value: 'WARN' },
		{ label: 'Error', value: 'ERROR' },
	];
}

export namespace AccountConstants {
	export interface AccountConfig {
		key: string;
		name: string;
		recordTime: number;
		accountStatus: AccountStatus;
		apiPreference: ApiPreference;
		apiStatus: ApiStatus;
		enabled: boolean;
		username: string;
		password: string;
		uid: string;
		token: string;
		editing: boolean;
		checking: boolean;
		config: string;
	}

	export enum AccountStatus {
		Available,
		Forbidden,
		Inaccessible,
		Unavailable,
		Disabled,
		Incorrect,
	}

	export interface AccountSecret {
		key: string;
		username: string;
		password: string;
		uid: string;
		token: string;
	}

	export enum ApiStatus {
		Available,
		Unavailable,
		Disabled,
		Unsupported,
		Unauthorized,
		Unset,
	}

	export enum ApiPreference {
		Preferred,
		Never,
		Exclusive,
		Alternative,
	}

	export const apiPreferenceOptions = (t: ComposerTranslation) => [
		{
			label: t('accounts.preferred'),
			value: ApiPreference.Preferred,
		},
		{
			label: t('accounts.alternative'),
			value: ApiPreference.Alternative,
		},
		{
			label: t('accounts.exclusive'),
			value: ApiPreference.Exclusive,
		},
		{
			label: t('accounts.never'),
			value: ApiPreference.Never,
		},
	];
}

export namespace TaskConstants {
	export const completeOptions = (t: ComposerTranslation) => [
		{
			label: t('tasks.all'),
			value: 'all',
		},
		{
			label: t('tasks.complete'),
			value: 'complete',
		},
		{
			label: t('tasks.incomplete'),
			value: 'incomplete',
		},
	];
	export interface TaskInfo {
		time: number;
		name: string;
		template?: number;
		credential: string;
		stage: TaskStage;
		type: TaskType;
		adaptors: Record<string, AdaptorConstants.PublishRecord>;
	}
	export enum TaskType {
		Normal,
		Template,
		VCB,
	}
	export interface TaskConfig extends TaskInfo {
		title: string;
		torrent: string;
		html: string;
		markdown: string;
		bbcode: string;
		adaptorConfigs: Record<string, any>;
	}
	export enum TaskStage {
		Complete,
		Editing,
		Inspecting,
		Publishing,
		Updating,
	}
	export interface TemplateInfo {
		time: number;
		name: string;
		credential: string;
		placeholder: string[];
		regex: { key: string; value: string }[];
		html: string;
		markdown: string;
		bbcode: string;
		title: string;
		nameTemplate: string;
		adaptorConfigs: Record<string, any>;
	}
}

export namespace AdaptorConstants {
	export enum TaskStatus {
		Pending,
		Complete,
		LackURL,
		Forbidden,
		Unauthorized,
		Publishing,
		Exist,
		Error,
	}
	export interface PublishRecord {
		key: string;
		name: string;
		status: TaskStatus;
		url?: string;
		recordTime: number;
	}
	export interface PublishResult {
		status: TaskStatus;
		url?: string;
	}
	export interface TorrentListItem {
		title: string;
		link: string;
		id: string;
	}
	export enum UpdateResult {
		Success,
		Forbidden,
		Error,
		Failed,
	}
}

export namespace VCBConstants {
	export interface VCBConfig {
		titleCN: string;
		titleEN: string;
		titleJP: string;
		simplifiedTitleEN: string;
		depth: string;
		resolution: string;
		encoding: string;
		contentType: string;
		reseed: boolean;
		nomination: boolean;
		tags: { title: string[]; inner: string[] };
		pgs: string[];
		embbedAudio: { cn: string; en: string };
		mka: { cn: string; en: string };
		comment: { cn: string; en: string };
		rsVersion: string;
		rsComment: { cn: string; en: string };
		subteam: { cn: string; en: string }[];
		nonsense: string;
		member: {
			script: string;
			encode: string;
			collate: string;
			upload: string;
		};
		provider: string;
		comparison: {
			html: string;
			markdown: string;
			bbcode: string;
		};
		poster: string;
		mediainfo: string;
		imageCredit: string;
		imageSource: string;
		image: string;
		category: number[];
		post: string;
		blogTitle: string;
		rsID: number;
	}

	export interface Post {
		id: number;
		title: string;
		content: string;
		raw: string;
	}

	export const emptyConfig = {
		titleCN: '',
		titleEN: '',
		titleJP: '',
		simplifiedTitleEN: '',
		depth: '10-bit',
		resolution: '1080p',
		encoding: 'HEVC',
		contentType: 'BDRip',
		reseed: false,
		nomination: false,
		tags: { title: [], inner: [] },
		pgs: [],
		embbedAudio: { en: '', cn: '' },
		mka: { en: '', cn: '' },
		comment: {
			cn: '',
			en: '',
		},
		rsVersion: '',
		rsComment: {
			cn: '',
			en: '',
		},
		subteam: [],
		nonsense: '',
		member: {
			script: '',
			encode: '',
			collate: '',
			upload: '',
		},
		provider: '',
		comparison: {
			html: '',
			markdown: '',
			bbcode: '',
		},
		poster: '',
		mediainfo: '',
		imageCredit: '',
		imageSource: '',
		image: '',
		category: [2, 21],
		post: '',
		blogTitle: '',
		rsID: -1,
	};

	export const depthOptions = [
		{ label: '8-bit', value: '8-bit' },
		{ label: '10-bit', value: '10-bit' },
	];
	export const resolutionOptions = [
		{ label: '1080p', value: '1080p' },
		{ label: '2160p', value: '2160p' },
		{ label: '720p', value: '720p' },
	];
	export const encodingOptions = [
		{ label: 'HEVC', value: 'HEVC' },
		{ label: 'AVC', value: 'AVC' },
		{ label: 'AV1', value: 'AV1' },
	];
	export const contentTypeOptions = [
		{ label: 'BDRip', value: 'BDRip' },
		{ label: 'DVDRip', value: 'DVDRip' },
		{ label: 'WEBRip', value: 'WEBRip' },
		{ label: 'TVRip', value: 'TVRip' },
	];
	export const tagOptions = [
		{ label: 'S1', value: 'S1' },
		{ label: 'S2', value: 'S2' },
		{ label: 'MOVIE', value: 'MOVIE' },
		{ label: 'LIVE', value: 'LIVE' },
		{ label: 'OVA', value: 'OVA' },
		{ label: 'S1-2', value: 'S1-2' },
		{ label: 'TV', value: 'TV' },
	];
	export const pgsOptions = [
		{ label: 'JPN', value: 'JPN' },
		{ label: 'ENG', value: 'ENG' },
		{ label: 'CHN', value: 'CHN' },
	];
	export const embbedAudioOptions = [
		{ label: '内封评论音轨', value: '内封评论音轨。\nEmbedded commentary track.' },
		{
			label: '部分剧集内封评论音轨',
			value: '部分剧集内封评论音轨。\nCertain episodes contain commentary tracks.',
		},
	];
	export const mkaOptions = [
		{ label: 'FLAC 5.1', value: 0 },
		{ label: '评论音轨', value: 1 },
		{ label: '无障碍音轨', value: 2 },
		{ label: 'Headphone X', value: 3 },
		{ label: 'FLAC 7.1', value: 4 },
	];
	export const mkaValues = [
		{ cn: 'FLAC 5.1', en: 'FLAC 5.1' },
		{ cn: '评论音轨', en: 'commentary tracks' },
		{ cn: '无障碍音轨', en: 'audio description' },
		{ cn: 'Headphone X', en: 'Headphone X' },
		{ cn: 'FLAC 7.1', en: 'FLAC 7.1' },
	];
	export const subTeamOptions = [
		{ label: '千夏字幕组/Airota', value: '千夏字幕组/Airota' },
		{ label: '喵萌奶茶屋/Nekomoe kissaten', value: '喵萌奶茶屋/Nekomoe kissaten' },
		{ label: 'SweetSub/SweetSub', value: 'SweetSub/SweetSub' },
		{ label: '悠哈璃羽字幕社/UHA-WINGS', value: '悠哈璃羽字幕社/UHA-WINGS' },
		{ label: '动漫国字幕组/DMG', value: '动漫国字幕组/DMG' },
		{ label: '澄空学园/SumiSora', value: '澄空学园/SumiSora' },
		{ label: '诸神字幕组/Kamigami', value: '诸神字幕组/Kamigami' },
		{ label: '天香字幕社/T.H.X', value: '天香字幕社/T.H.X' },
		{ label: '星空字幕组/XKsub', value: '星空字幕组/XKsub' },
		{ label: '茉语星梦/MakariHoshiyume', value: '茉语星梦/MakariHoshiyume' },
		{ label: '风之圣殿/FZSD', value: '风之圣殿/FZSD' },
		{ label: '白恋字幕组/Shirokoi', value: '白恋字幕组/Shirokoi' },
		{ label: 'LoliHouse/LoliHouse', value: 'LoliHouse/LoliHouse' },
		{ label: '豌豆字幕组/BeanSub', value: '豌豆字幕组/BeanSub' },
		{ label: '北宇治字幕组/KitaujiSub', value: '北宇治字幕组/KitaujiSub' },
		{ label: '三明治摆烂组/smzase', value: '三明治摆烂组/smzase' },
		{ label: '银色子弹字幕组/SBSUB', value: '银色子弹字幕组/SBSUB' },
	];
	export const categoryOptions = [
		{ label: '1080p Full HD', value: 2 },
		{ label: '作品项目', value: 21 },
		{ label: '4K UHD', value: 3 },
		{ label: '720p HD', value: 5 },
		{ label: '音乐/专题', value: 24 },
	];
}
