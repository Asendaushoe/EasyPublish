import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import i18n from './locales/locales';
import { appConf, userCred, userConf, taskInfo, templateInfo } from './capabilities/storage.ts';
import { networkConfig } from './capabilities/network.ts';
import { attachConsole } from '@tauri-apps/plugin-log';
import { type as getOS } from '@tauri-apps/plugin-os';
import { GlobalConstants } from './utils/constants.ts';
import Codemirror from './utils/Codemirror.vue';
import './utils/hljs.css';

async function initialize() {
	await attachConsole();
	//应用设置初始化
	await appConf.initialize();

	//账户设置和敏感数据初始化
	await userConf.initialize();
	userCred.defaultCredential = userConf.defaultCredential =
		(await appConf.get<string>('defaultCredential'))!;
	await userCred.read();

	//任务信息初始化
	await taskInfo.initialize();
	await templateInfo.initialize();

	//网络配置初始化
	let proxy = undefined;
	if ((await appConf.get<boolean>('enableProxy'))!) {
		proxy =
			(await appConf.get<string>('proxyProtocol'))! + (await appConf.get<string>('proxyUrl'))!;
	}
	networkConfig.ua =
		(await appConf.get<string>('userAgent')) || GlobalConstants.defaultUserAgent[getOS()];
	networkConfig.proxy = proxy;

	const app = createApp(App);

	document.addEventListener(
		'contextmenu',
		e => {
			e.preventDefault();
		},
		{ capture: true },
	);
	// app.config.errorHandler = async (err, _instance, info) => {
	// 	await error(`${info}\n    ${err}`);
	// };
	// app.config.warnHandler = async (msg, _instance, trace) => {
	// 	await warn(`${msg}\n    ${trace}`);
	// };
	app.use(i18n);
	app.use(router);
	app.component('Codemirror', Codemirror);
	app.mount('#app');
}

await initialize();
