import { getCurrentWindow } from '@tauri-apps/api/window';
import { Webview } from '@tauri-apps/api/webview';
import { type as getOS } from '@tauri-apps/plugin-os';
import * as AndroidWebviewAPI from 'tauri-plugin-android-webview-api';
import { invoke } from '@tauri-apps/api/core';
import { MessageApi, ModalApi, ModalReactive } from 'naive-ui';
import { h } from 'vue';
import i18n from '../locales/locales';
import { networkConfig } from './network';

const mobile = getOS() === 'android';

abstract class ValidationWebView {
	constructor(
		protected label: string,
		protected modal: ModalReactive,
	) {}

	alive = true;

	setCallback(successCallback: () => Promise<void>, cancelCallback: () => Promise<void>) {
		this.modal.onPositiveClick = async () => {
			await successCallback();
			await this.destroy();
		};
		this.modal.onBeforeLeave = async () => {
			await cancelCallback();
			if (this.alive) await this.destroy();
		};
	}
	async destroy() {
		this.alive = false;
		this.modal.destroy();
	}
	abstract run(command: string): Promise<string>;
}

class AndroidWebview extends ValidationWebView {
	static async create(
		x: number,
		y: number,
		width: number,
		height: number,
		url: string,
		label: string,
		modal: ModalReactive,
		cookies?: string,
	) {
		await AndroidWebviewAPI.create(label, networkConfig.ua);
		if (cookies) {
			await AndroidWebviewAPI.removeCookies();
			for (const cookie of JSON.parse(cookies)) {
				await AndroidWebviewAPI.setCookies(url, cookie.raw_cookie);
			}
		}
		await AndroidWebviewAPI.loadurl(label, url);
		await AndroidWebviewAPI.show(label, width, height, x, y);
		return new AndroidWebview(label, modal);
	}

	async run(command: string) {
		let { result } = await AndroidWebviewAPI.inject(this.label, command);
		return result;
	}
	async destroy() {
		await AndroidWebviewAPI.hide(this.label);
		await AndroidWebviewAPI.destroy(this.label);
		await super.destroy();
	}
}

class DesktopWebview extends ValidationWebView {
	constructor(
		label: string,
		modal: ModalReactive,
		private webview: Webview,
	) {
		super(label, modal);
	}

	static async create(
		x: number,
		y: number,
		width: number,
		height: number,
		url: string,
		label: string,
		modal: ModalReactive,
		cookie?: string,
	) {
		getCurrentWindow().setResizable(false);
		let webview = new Webview(getCurrentWindow(), label, {
			url,
			x,
			y,
			width,
			height,
			userAgent: networkConfig.ua,
		});
		if (cookie) {
			webview.once('tauri://created', _e => {
				invoke('set_window_cookies', {
					label,
					cookie,
				});
			});
		}
		return new DesktopWebview(label, modal, webview);
	}

	run(command: string) {
		return new Promise<string>(async (resolve, reject) => {
			this.webview.once(this.label, e => {
				resolve(e.payload as string);
			});
			try {
				await invoke('execute_javascript', { label: this.label, command });
			} catch (err) {
				reject(err);
			}
		});
	}
	async destroy() {
		await this.webview.hide();
		await this.webview.close();
		await super.destroy();
		await getCurrentWindow().setResizable(true);
	}
}

export default async function createValidationWebview(
	width: number,
	height: number,
	url: string,
	label: string,
	title: string,
	cookies?: string,
) {
	return new Promise<AndroidWebview | DesktopWebview>((resolve, _reject) => {
		const t = i18n.global.t;
		let modal = globalModal!.create({
			title,
			preset: 'dialog',
			positiveText: t('accounts.confirm'),
			negativeText: t('accounts.cancel'),
			showIcon: false,
			bordered: true,
			content: () =>
				h('div', {
					id: label,
					style: { width: `${width}px`, height: `${height}px`, margin: '0 auto' },
				}),
			onAfterEnter: async () => {
				let rect = document.getElementById(label)?.getBoundingClientRect();
				if (mobile)
					resolve(
						await AndroidWebview.create(
							rect!.x,
							rect!.y,
							width,
							height,
							url,
							label,
							modal,
							cookies,
						),
					);
				else
					resolve(
						await DesktopWebview.create(
							rect!.x,
							rect!.y,
							width,
							height,
							url,
							label,
							modal,
							cookies,
						),
					);
			},
		});
	});
}

export let globalModal: ModalApi | null = null;
export let globalMessage: MessageApi | null = null;
export function setGlobalModal(modal: ModalApi) {
	globalModal = modal;
}
export function setGlobalMessage(message: MessageApi) {
	globalMessage = message;
}
