<script setup lang="ts">
	import { ref, inject } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { useMessage } from 'naive-ui';
	import { info, error, debug } from '@tauri-apps/plugin-log';
	import { invoke } from '@tauri-apps/api/core';
	import { openUrl } from '@tauri-apps/plugin-opener';
	import { Apps24Regular, Globe20Regular, Info20Regular, Open20Regular } from '@vicons/fluent';
	import { GlobalConstants, SettingsConstants } from '../utils/constants';
	import icon from '../assets/icon.png';
	import { appConf } from '../capabilities/storage';
	import { networkConfig } from '../capabilities/network';
	import { type as getOS } from '@tauri-apps/plugin-os';
	import { format } from '../utils/universal';

	const { t } = useI18n();
	const message = useMessage();

	//网络设置
	const enableProxy = ref(false);
	const proxyProtocol = ref('http://');
	const proxyUrl = ref('');
	const userAgent = ref('');
	async function setNetwork() {
		networkConfig.ua = userAgent.value || GlobalConstants.defaultUserAgent[getOS()];
		networkConfig.proxy = enableProxy.value ? proxyProtocol.value + proxyUrl.value : undefined;
	}
	async function changeEnableProxy(value: boolean) {
		try {
			const opt = value ? 'enable' : 'disable';
			await debug(`Attempting to ${opt} proxy.`);
			await appConf.set('enableProxy', value);
			await setNetwork();
			await info(`Proxy ${opt}d.`);
			message.success(value ? t('settings.proxyEnabled') : t('settings.proxyDisabled'));
		} catch (err) {
			await error(format(err));
			message.error(t('settings.setProxyFailed'));
		}
	}
	async function changeProxyProtocol(value: string) {
		try {
			const opt = value.slice(0, -3).toUpperCase();
			await debug(`Attempting to change proxy protocol to ${opt}.`);
			await appConf.set('proxyProtocol', value);
			await setNetwork();
			await info(`Proxy protocol changed to ${opt}.`);
			message.success(t('settings.proxyChanged'));
		} catch (err) {
			await error(format(err));
			message.error(t('settings.setProxyFailed'));
		}
	}
	async function changeProxyUrl(value: string) {
		try {
			await debug(`Attempting to change proxy URL to "${value}".`);
			await appConf.set('proxyUrl', value);
			await setNetwork();
			await info(`Proxy URL changed to "${value}".`);
			message.success(t('settings.proxyChanged'));
		} catch (err) {
			await error(format(err));
			message.error(t('settings.setProxyFailed'));
		}
	}
	async function changeUA(value: string) {
		try {
			await debug(`Attempting to change User-Agent to "${value}".`);
			await appConf.set('userAgent', value);
			await setNetwork();
			await info(`User-Agent changed to "${value}".`);
			message.success(t('settings.userAgentChanged'));
		} catch (err) {
			await error(format(err));
			message.error(t('settings.setUserAgentFailed'));
		}
	}

	//应用程序设置
	const { changeTheme, changeThemeColor, changeLanguage } = inject<AppFunc.Theme>('Theme')!;
	const darkTheme = ref(true);
	const themeColor = ref('#63e2b7');
	const language = ref('zhCN');
	const logLevel = ref('INFO');
	async function changeLogLevel(value: string) {
		try {
			await debug(`Attempting to change log level.`);
			await invoke('set_log_level', { level: value });
			await appConf.set('logLevel', value);
			await info(`Log level changed to ${value}.`);
			message.success(t('settings.logLevelChanged'));
		} catch (err) {
			await error(format(err));
			message.error(t('settings.setLogLevelFailed'));
		}
	}

	const torrentLimit = ref(20);
	async function changeLimit() {
		try {
			await debug(`Attempting to change torrent limit.`);
			await appConf.set('torrentLimit', torrentLimit.value);
			await setNetwork();
			await info(`Torrent limit changed to ${torrentLimit.value}.`);
			message.success(t('settings.limitChanged'));
		} catch (err) {
			await error(format(err));
		}
	}

	const appVersion = __APP_VERSION__;
	const commitHash = import.meta.env.VITE_COMMIT_HASH || 'Local Dev';
	const buildTime = import.meta.env.VITE_BUILD_TIME || 'Unknown Build Time';
	async function openExternalUrl(target: keyof typeof SettingsConstants.externalUrl) {
		const url = SettingsConstants.externalUrl[target];
		await debug(`Opening URL: "${url}".`);
		await openUrl(url);
	}

	async function initialize() {
		darkTheme.value = (await appConf.get<boolean>('theme'))!;
		themeColor.value = (await appConf.get<string>('themeColor'))!;
		language.value = (await appConf.get<string>('language'))!;
		enableProxy.value = (await appConf.get<boolean>('enableProxy'))!;
		proxyProtocol.value = (await appConf.get<string>('proxyProtocol'))!;
		proxyUrl.value = (await appConf.get<string>('proxyUrl'))!;
		userAgent.value = (await appConf.get<string>('userAgent'))!;
		logLevel.value = (await appConf.get<string>('logLevel'))!;
		torrentLimit.value = (await appConf.get<number>('torrentLimit'))!;
	}

	await initialize();
</script>

<template>
	<div style="height: 20px" />
	<n-flex vertical>
		<n-card>
			<template #header>
				<n-flex align="center">
					<n-icon :size="25">
						<Globe20Regular />
					</n-icon>
					<span>{{ t('settings.networkConfig') }}</span>
				</n-flex>
			</template>
			<n-form-item :label="t('settings.enableProxy')">
				<n-switch
					v-model:value="enableProxy"
					@update:value="changeEnableProxy(enableProxy)"
				></n-switch>
			</n-form-item>
			<n-form-item :label="t('settings.proxyUrl')">
				<n-input-group>
					<n-select
						:disabled="!enableProxy"
						v-model:value="proxyProtocol"
						:options="SettingsConstants.protocolOptions"
						@update:value="changeProxyProtocol(proxyProtocol)"
						style="width: 120px"
					/>
					<n-input
						:disabled="!enableProxy"
						v-model:value="proxyUrl"
						@blur="changeProxyUrl(proxyUrl)"
						type="text"
						style="width: 400px"
						:placeholder="t('settings.proxyUrl')"
					/>
				</n-input-group>
			</n-form-item>
			<n-form-item :label="t('settings.userAgent')">
				<n-input
					v-model:value="userAgent"
					@blur="changeUA(userAgent)"
					type="text"
					:placeholder="t('settings.userAgentDesc')"
				/>
			</n-form-item>
		</n-card>
		<n-card>
			<template #header>
				<n-flex align="center">
					<n-icon :size="25">
						<Apps24Regular />
					</n-icon>
					<span>{{ t('settings.applicationConfig') }}</span>
				</n-flex>
			</template>
			<n-form-item :label="t('settings.torrentLimit')">
				<n-input-number
					v-model:value="torrentLimit"
					@update:value="changeLimit"
					:show-button="false"
					style="width: 100px"
				/>
			</n-form-item>
			<n-form-item :label="t('settings.logLevel')">
				<n-select
					v-model:value="logLevel"
					:options="SettingsConstants.logLevelOptions"
					@update:value="changeLogLevel(logLevel)"
					style="width: 200px"
				/>
				<template #feedback>
					{{ t('settings.requireRestart') }}
				</template>
			</n-form-item>
			<n-form-item :label="t('settings.language')">
				<n-select
					v-model:value="language"
					:options="SettingsConstants.languageOptions"
					@update:value="changeLanguage(language)"
					style="width: 200px"
				/>
			</n-form-item>
			<n-form-item :label="t('settings.darkTheme')">
				<n-switch v-model:value="darkTheme" @update:value="changeTheme(darkTheme)" />
			</n-form-item>
			<n-form-item :label="t('settings.themeColor')">
				<n-color-picker
					v-model:value="themeColor"
					:show-alpha="false"
					@update:value="changeThemeColor(themeColor)"
				>
					<template #trigger="{ value, onClick, ref: triggerRef }">
						<div
							:ref="triggerRef"
							:style="{
								width: '22px',
								height: '22px',
								borderRadius: '50%',
								backgroundColor: value || '#000',
								cursor: 'pointer',
								border: '2px solid #fff',
								boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
							}"
							@click="onClick"
						/>
					</template>
				</n-color-picker>
			</n-form-item>
		</n-card>
		<n-card>
			<template #header>
				<n-flex align="center">
					<n-icon :size="25">
						<Info20Regular />
					</n-icon>
					<span>{{ t('settings.about') }}</span>
				</n-flex>
			</template>
			<n-flex justify="center">
				<n-image preview-disabled width="200" :src="icon" />
			</n-flex>
			<n-flex justify="center">
				<n-h1>EasyPublish Neo</n-h1>
			</n-flex>
			<n-flex justify="center">
				<n-tag :bordered="false">{{ `v${appVersion}` }}</n-tag>
				<n-tag :bordered="false">{{ commitHash }}</n-tag>
				<n-tag :bordered="false">{{ buildTime }}</n-tag>
			</n-flex>
			<n-h6 prefix="bar">
				{{ t('settings.appDesc') }}
			</n-h6>
			<n-p depth="3">
				{{ t('settings.information_1') }} <br /><br />
				{{ t('settings.information_2') }} <br />
				{{ t('settings.information_3') }}
			</n-p>
			<n-flex>
				<n-button type="primary" text @click="openExternalUrl('source')">
					<template #icon>
						<n-icon><Open20Regular /></n-icon>
					</template>
					{{ t('settings.source') }}
				</n-button>
				<n-button type="primary" text @click="openExternalUrl('doc')">
					<template #icon>
						<n-icon><Open20Regular /></n-icon>
					</template>
					{{ t('settings.doc') }}
				</n-button>
				<n-button type="primary" text @click="openExternalUrl('licenses')">
					<template #icon>
						<n-icon><Open20Regular /></n-icon>
					</template>
					{{ t('settings.licenses') }}
				</n-button>
			</n-flex>
		</n-card>
	</n-flex>
	<div style="height: 20px" />
</template>

<style scoped></style>
