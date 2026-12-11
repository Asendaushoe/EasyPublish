<script setup lang="ts">
	import { useI18n } from 'vue-i18n';
	import { ref } from 'vue';
	import { AccountConstants } from '../utils/constants';
	import {
		CheckmarkCircle20Filled,
		CloudOff20Regular,
		ErrorCircle20Filled,
		DismissCircle20Regular,
		Prohibited20Filled,
		PersonSettings20Regular,
		CloudLink16Regular,
		Flash20Regular,
		Flash20Filled,
		Warning20Filled,
	} from '@vicons/fluent';
	import { useThemeVars, useMessage, SelectOption } from 'naive-ui';
	import { appConf, userConf, userCred } from '../capabilities/storage';
	import { adaptors } from '../capabilities/adaptor';
	import { info, error, debug } from '@tauri-apps/plugin-log';
	import { networkConfig } from '../capabilities/network';
	import { loadCookiesFromFile, saveCookiesToFile } from '../capabilities/fsopt';
	import { format } from '../utils/universal';
	import { invoke } from '@tauri-apps/api/core';
	import { platform } from '@tauri-apps/plugin-os';
	import * as AndroidWebviewAPI from 'tauri-plugin-android-webview-api';

	const { t } = useI18n();
	const message = useMessage();
	const mobile = platform() === 'android';

	const { AccountStatus, ApiStatus } = AccountConstants;
	const currentCredential = ref('default');
	const accounts = ref<AccountConstants.AccountConfig[]>([]);
	const credentials = ref<SelectOption[]>([]);

	const { errorColor, warningColor, infoColor, successColor, primaryColor, cardColor } =
		useThemeVars().value;
	const cardStyle = (
		status: AccountConstants.AccountStatus,
		apiStatus: AccountConstants.ApiStatus,
		checking: boolean,
	) => {
		if (checking) return { '--info-color': infoColor, '--card-color': cardColor };
		if (status === AccountStatus.Available || apiStatus === ApiStatus.Available)
			return { borderColor: successColor };
		if (status === (AccountStatus.Inaccessible || AccountStatus.Incorrect))
			return { borderColor: errorColor };
		if (status === AccountStatus.Forbidden) return { borderColor: warningColor };
		if (status === AccountStatus.Unavailable) return { borderColor: primaryColor };
		return { '--info-color': infoColor, '--card-color': cardColor };
	};

	//获取账户信息
	async function getAccounts(credential?: string) {
		await debug(`Reading user data for "${credential ?? userConf.defaultCredential}".`);
		if (mobile) {
			await AndroidWebviewAPI.removeCookies();
		}
		accounts.value = [];
		await userCred.read();
		for (const site in adaptors) {
			const config = await userConf.get(site, credential);
			const cred = userCred.get(site, credential);
			accounts.value.push({
				key: site,
				name: t(`adaptor.${site}.name`),
				config: JSON.stringify(config.config ?? adaptors[site].defaultConfig, null, '\t'),
				recordTime: config.recordTime,
				accountStatus: config.accountStatus,
				apiPreference: config.apiPreference,
				apiStatus: config.apiStatus,
				enabled: config.enabled,
				username: cred.username,
				password: cred.password,
				uid: cred.uid,
				token: cred.token,
				editing: false,
				checking: false,
			});
		}
		const vcred = userCred.get('vcb', credential ?? userConf.defaultCredential);
		VCBCred.value.username = vcred.username;
		VCBCred.value.password = vcred.password;
		await debug(`User data for "${credential ?? userConf.defaultCredential}" read.`);
	}

	//检查登录状态
	function checkAll() {
		accounts.value.forEach(item => {
			checkLoginStatus(item);
		});
	}
	async function checkLoginStatus(account: AccountConstants.AccountConfig) {
		if (account.checking) {
			message.loading(t('accounts.checking'));
			return;
		}
		if (!account.enabled) {
			message.info(t('accounts.accountDisabled'));
			return;
		}
		account.checking = true;
		const adaptor = await adaptors[account.key].create(
			JSON.parse(account.config),
			await userCred.loadSiteCookies(account.key, currentCredential.value),
			userCred.get(account.key, currentCredential.value),
		);
		try {
			//检查cookie有效性
			let cookie_result = AccountStatus.Unavailable;
			if (account.apiPreference === AccountConstants.ApiPreference.Exclusive)
				cookie_result = AccountStatus.Disabled;
			else {
				cookie_result = await adaptor.checkLoginStatus();
			}
			if (cookie_result === AccountStatus.Forbidden) {
				await invoke('open_login_window', {
					key: account.key,
					urlStr: adaptors[account.key].loginUrl,
					credential: currentCredential.value,
					ua: networkConfig.ua,
					proxy: networkConfig.proxy,
				});
			} else if (cookie_result === AccountStatus.Unavailable) {
				const res = await adaptor.login();
				cookie_result = res.status;
				if (res.cookie)
					await userCred.saveSiteCookies(res.cookie, account.key, currentCredential.value);
			}
			//检查api有效性
			let api_result = ApiStatus.Unsupported;
			if (account.apiPreference === AccountConstants.ApiPreference.Never)
				api_result = ApiStatus.Disabled;
			else if (account.uid === '' && account.token === '') api_result = ApiStatus.Unset;
			else api_result = (await adaptor.checkApiStatus?.()) ?? ApiStatus.Unsupported;
			account.apiStatus = api_result;
			account.accountStatus = cookie_result;
			account.recordTime = Date.now();
			await updateAccountConfig(account);
		} catch (err) {
			await error(format(err));
		} finally {
			adaptor.dispose();
		}
		account.checking = false;
	}

	//更新账户配置
	async function updateAccountConfig(account: AccountConstants.AccountConfig) {
		let config: object;
		try {
			config = JSON.parse(account.config);
		} catch {
			message.error(t('accounts.configFormatError'));
			return;
		}
		await debug(
			`Updating config for site "${account.key}" with credential "${currentCredential.value}".`,
		);
		await userConf.set(
			account.key,
			{
				config,
				key: account.key,
				apiPreference: account.apiPreference,
				recordTime: account.recordTime,
				accountStatus: account.accountStatus,
				apiStatus: account.apiStatus,
				enabled: account.enabled,
			},
			currentCredential.value,
		);
		await info(
			`Config for site "${account.key}" updated with credential "${currentCredential.value}".`,
		);
	}

	//更新账户密钥
	async function updateAccountCredential(account: AccountConstants.AccountConfig) {
		await debug(
			`Updating secret for site "${account.key}" with credential "${currentCredential.value}".`,
		);
		userCred.set(account.key, account, currentCredential.value);
		await userCred.write();
		await info(
			`Secret for site "${account.key}" updated with credential "${currentCredential.value}".`,
		);
	}

	//设置默认身份
	async function setDefaultCredential() {
		await debug(`Setting default credential to "${currentCredential.value}".`);
		await appConf.set('defaultCredential', currentCredential.value);
		userConf.defaultCredential = userCred.defaultCredential = currentCredential.value;
		networkConfig.cookie = await userCred.loadCookies();
		message.success(t('accounts.setDefaultCredentialSuccess'));
		await info(`Default credential set to "${currentCredential.value}".`);
	}

	//删除当前身份
	async function removeCredential() {
		const preCred = currentCredential.value;
		await debug(`Deleting credential "${preCred}".`);
		await userConf.remove(preCred);
		await userCred.remove(preCred);
		await userCred.removeCookies(preCred);
		credentials.value = (await userConf.list()).map(value => {
			return { label: value, value: value };
		});
		currentCredential.value = credentials.value[0]?.value?.toString() ?? 'default';
		if (userConf.defaultCredential === preCred) setDefaultCredential();
		await getAccounts(currentCredential.value);
		message.success(t('accounts.removeCredentialSuccess'));
		await info(`Credential "${preCred}" deleted.`);
	}

	//打开登录窗口 手动登录
	async function openLoginWindow(account: AccountConstants.AccountConfig) {
		await invoke('open_login_window', {
			key: account.key,
			urlStr: adaptors[account.key].loginUrl,
			credential: currentCredential.value,
			ua: networkConfig.ua,
			// proxy: networkConfig.proxy,
		});
	}

	//VCB API
	const showVCBModal = ref(false);
	const VCBCred = ref({ username: '', password: '' });
	async function updateVCB() {
		const secret = {
			username: VCBCred.value.username,
			password: VCBCred.value.password,
			uid: '',
			token: '',
			key: 'vcb',
		};
		userCred.set('vcb', secret, currentCredential.value);
		await userCred.write();
		showVCBModal.value = false;
	}

	//导入cookies
	async function importCookies() {
		const cookies = await loadCookiesFromFile(currentCredential.value);
		if (cookies) {
			await userCred.saveCookies(cookies, currentCredential.value);
			if (userConf.defaultCredential === currentCredential.value)
				networkConfig.cookie = JSON.parse(cookies);
			message.success(t('accounts.loadCookiesSuccess'));
		}
	}
	//导出cookies
	async function exportCookies() {
		const cookies = await userCred.loadCookies(currentCredential.value);
		if (await saveCookiesToFile(JSON.stringify(cookies, undefined, 2), currentCredential.value))
			message.success(t('accounts.saveCookiesSuccess'));
	}

	async function initialize() {
		credentials.value = (await userConf.list()).map(value => {
			return { label: value, value };
		});
		currentCredential.value = userConf.defaultCredential;
		await getAccounts(currentCredential.value);
	}

	await initialize();
</script>
<template>
	<div style="height: 20px" />
	<n-h1 prefix="bar" align-text>
		{{ t('accounts.accountManagement') }}
	</n-h1>
	<n-flex justify="space-between">
		<n-flex>
			<n-h2>
				{{ t('accounts.credential', { name: currentCredential }) }}
			</n-h2>
			<n-tag
				v-if="currentCredential == userCred.defaultCredential"
				style="vertical-align: top; margin-top: 5px"
				type="primary"
				size="small"
			>
				{{ t('accounts.default') }}
			</n-tag>
		</n-flex>
		<n-flex style="align-items: center; margin-bottom: 10px">
			<n-tooltip trigger="hover" :delay="1000">
				<template #trigger>
					<n-button type="primary" strong secondary circle @click="checkAll">
						<template #icon>
							<Flash20Filled />
						</template>
					</n-button>
				</template>
				{{ t('accounts.testAll') }}
			</n-tooltip>
			<n-divider vertical />
			<n-flex style="align-items: center">
				<n-text strong type="primary" style="font-size: 16px">
					{{ t('accounts.currentCredential') }}
				</n-text>
				<span>
					<n-select
						v-model:value="currentCredential"
						:options="credentials"
						style="width: 150px"
						size="large"
						filterable
						tag
						@update:value="getAccounts"
					/>
				</span>
			</n-flex>
		</n-flex>
	</n-flex>
	<n-flex>
		<n-card
			hoverable
			v-for="account in accounts"
			:class="account.checking ? 'modern-card' : ''"
			:title="account.name"
			:style="cardStyle(account.accountStatus, account.apiStatus, account.checking)"
			header-style="padding: 8px 25px;"
			content-style="padding: 0px 25px 8px"
		>
			<n-flex class="card-container">
				<n-text strong class="card-label">{{ t('accounts.accountStatus') }}</n-text>
				<n-tag
					v-if="account.accountStatus === AccountStatus.Available"
					type="success"
					round
					size="small"
					:bordered="false"
				>
					<template #icon>
						<n-icon>
							<CheckmarkCircle20Filled />
						</n-icon>
					</template>
					{{ t('accounts.available') }}
				</n-tag>
				<n-tag
					v-if="account.accountStatus === AccountStatus.Forbidden"
					type="warning"
					round
					size="small"
					:bordered="false"
				>
					<template #icon>
						<n-icon>
							<CloudOff20Regular />
						</n-icon>
					</template>
					{{ t('accounts.forbidden') }}
				</n-tag>
				<n-tag
					v-if="account.accountStatus === AccountStatus.Inaccessible"
					type="error"
					round
					size="small"
					:bordered="false"
				>
					<template #icon>
						<n-icon>
							<ErrorCircle20Filled />
						</n-icon>
					</template>
					{{ t('accounts.inaccessible') }}
				</n-tag>
				<n-tag
					v-if="account.accountStatus === AccountStatus.Incorrect"
					type="error"
					round
					size="small"
					:bordered="false"
				>
					<template #icon>
						<n-icon>
							<ErrorCircle20Filled />
						</n-icon>
					</template>
					{{ t('accounts.incorrect') }}
				</n-tag>
				<n-tag
					v-if="account.accountStatus === AccountStatus.Unavailable"
					round
					size="small"
					:bordered="false"
					type="primary"
				>
					<template #icon>
						<n-icon>
							<Prohibited20Filled />
						</n-icon>
					</template>
					{{ t('accounts.unavailable') }}
				</n-tag>
				<n-tag
					v-if="account.accountStatus === AccountStatus.Disabled"
					round
					size="small"
					:bordered="false"
				>
					<template #icon>
						<n-icon>
							<DismissCircle20Regular />
						</n-icon>
					</template>
					{{ t('accounts.disabled') }}
				</n-tag>
			</n-flex>
			<n-flex class="card-container">
				<n-text strong class="card-label">{{ t('accounts.apiStatus') }}</n-text>
				<n-tag
					v-if="account.apiStatus === ApiStatus.Available"
					round
					size="small"
					:bordered="false"
					type="success"
				>
					<template #icon>
						<n-icon>
							<CheckmarkCircle20Filled />
						</n-icon>
					</template>
					{{ t('accounts.available') }}
				</n-tag>
				<n-tag
					v-if="account.apiStatus === ApiStatus.Unavailable"
					round
					size="small"
					:bordered="false"
					type="error"
				>
					<template #icon>
						<n-icon>
							<Warning20Filled />
						</n-icon>
					</template>
					{{ t('accounts.unavailable') }}
				</n-tag>
				<n-tag v-if="account.apiStatus === ApiStatus.Unset" round size="small" :bordered="false">
					<template #icon>
						<n-icon>
							<Prohibited20Filled />
						</n-icon>
					</template>
					{{ t('accounts.unset') }}
				</n-tag>
				<n-tag v-if="account.apiStatus === ApiStatus.Disabled" round size="small" :bordered="false">
					<template #icon>
						<n-icon>
							<Prohibited20Filled />
						</n-icon>
					</template>
					{{ t('accounts.disabled') }}
				</n-tag>
				<n-tag
					v-if="account.apiStatus === ApiStatus.Unsupported"
					round
					size="small"
					:bordered="false"
				>
					<template #icon>
						<n-icon>
							<Prohibited20Filled />
						</n-icon>
					</template>
					{{ t('accounts.unsupported') }}
				</n-tag>
				<n-tag
					v-if="account.apiStatus === ApiStatus.Unauthorized"
					round
					size="small"
					:bordered="false"
				>
					<template #icon>
						<n-icon>
							<Prohibited20Filled />
						</n-icon>
					</template>
					{{ t('accounts.unauthorized') }}
				</n-tag>
			</n-flex>
			<n-flex class="card-container">
				<n-text strong class="card-label">{{ t('accounts.apiPreference') }}</n-text>
				<n-select
					size="tiny"
					style="width: 90px"
					v-model:value="account.apiPreference"
					:options="AccountConstants.apiPreferenceOptions(t)"
					@update:value="updateAccountCredential(account)"
				/>
			</n-flex>
			<n-flex class="card-container">
				<n-text strong class="card-label">{{ t('accounts.recordTime') }}</n-text>
				<n-time :time="account.recordTime" />
			</n-flex>
			<template #header-extra>
				<n-tooltip trigger="hover" :delay="1000">
					<template #trigger>
						<n-button style="margin-left: 5px" text @click="checkLoginStatus(account)">
							<template #icon>
								<n-icon><Flash20Regular /></n-icon>
							</template>
						</n-button>
					</template>
					{{ t('accounts.test') }}
				</n-tooltip>
				<n-tooltip trigger="hover" :delay="1000">
					<template #trigger>
						<n-button style="margin-left: 5px" text @click="openLoginWindow(account)">
							<template #icon>
								<n-icon><CloudLink16Regular /></n-icon>
							</template>
						</n-button>
					</template>
					{{ t('accounts.login') }}
				</n-tooltip>
				<n-tooltip trigger="hover" :delay="1000">
					<template #trigger>
						<n-button style="margin-left: 5px" text @click="account.editing = true">
							<template #icon>
								<n-icon><PersonSettings20Regular /></n-icon>
							</template>
						</n-button>
					</template>
					{{ t('accounts.edit') }}
				</n-tooltip>
			</template>
			<n-modal
				v-model:show="account.editing"
				preset="card"
				:title="t('accounts.edit')"
				style="width: min(90%, 600px)"
			>
				<n-form>
					<n-form-item :label="t('accounts.enable')">
						<n-switch
							v-model:value="account.enabled"
							:round="false"
							@update:value="updateAccountConfig(account)"
						/>
					</n-form-item>
					<n-form-item :label="t('accounts.username')">
						<n-input v-model:value="account.username" @blur="updateAccountCredential(account)" />
					</n-form-item>
					<n-form-item :label="t('accounts.password')">
						<n-input
							v-model:value="account.password"
							@blur="updateAccountCredential(account)"
							type="password"
							show-password-on="click"
						/>
					</n-form-item>
					<n-form-item :label="t('accounts.uid')">
						<n-input v-model:value="account.uid" @blur="updateAccountCredential(account)" />
					</n-form-item>
					<n-form-item :label="t('accounts.token')">
						<n-input
							v-model:value="account.token"
							@blur="updateAccountCredential(account)"
							type="password"
							show-password-on="click"
						/>
					</n-form-item>
					<n-form-item :label="t('accounts.adaptorConfig')">
						<codemirror
							v-model:code="account.config"
							lang="json"
							style="width: 100%"
							@blur="updateAccountConfig(account)"
						/>
					</n-form-item>
				</n-form>
			</n-modal>
		</n-card>
	</n-flex>
	<n-h2>{{ t('accounts.credentialOperation') }}</n-h2>
	<n-form label-width="auto">
		<n-form-item :label="t('accounts.cookieOperation')">
			<n-button-group>
				<n-button strong secondary @click="importCookies">
					{{ t('accounts.importCookies') }}
				</n-button>
				<n-button strong secondary @click="exportCookies">
					{{ t('accounts.exportCookies') }}
				</n-button>
			</n-button-group>
		</n-form-item>
		<n-form-item :label="t('accounts.credentialOperation')">
			<n-button-group>
				<n-button strong secondary type="info" @click="setDefaultCredential">
					{{ t('accounts.setDefaultCredential') }}
				</n-button>
				<n-button strong secondary type="error" @click="removeCredential">
					{{ t('accounts.clearConfiguration') }}
				</n-button>
				<n-button strong secondary type="primary" @click="showVCBModal = true">
					{{ t('accounts.setVCBAPI') }}
				</n-button>
			</n-button-group>
			<n-modal
				v-model:show="showVCBModal"
				:title="t('accounts.setVCBAPI')"
				preset="card"
				style="width: 500px"
			>
				<n-form>
					<n-form-item :label="t('accounts.username')">
						<n-input v-model:value="VCBCred.username" />
					</n-form-item>
					<n-form-item :label="t('accounts.password')">
						<n-input v-model:value="VCBCred.password" type="password" show-password-on="click" />
					</n-form-item>
				</n-form>
				<n-flex justify="center">
					<n-button type="primary" @click="updateVCB" style="width: 100px">
						{{ t('accounts.confirm') }}
					</n-button>
				</n-flex>
			</n-modal>
		</n-form-item>
	</n-form>
	<div style="height: 20px" />
</template>
<style scoped>
	.card-label {
		width: 60px;
		text-align: end;
		display: inline-block;
	}

	.card-container {
		justify-content: center;
		margin-bottom: 5px;
	}

	.n-card {
		border-radius: 10px;
		width: 300px;
	}

	@property --angle {
		syntax: '<angle>';
		initial-value: 0deg;
		inherits: false;
	}

	.modern-card {
		border: 1px solid transparent;

		background:
			linear-gradient(var(--card-color), var(--card-color)) padding-box,
			conic-gradient(from var(--angle), transparent 70%, var(--info-color) 100%) border-box;

		animation: spin-angle 2s linear infinite;
	}

	@keyframes spin-angle {
		to {
			--angle: 360deg;
		}
	}
</style>
