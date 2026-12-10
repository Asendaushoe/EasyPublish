<script setup lang="ts">
	import {
		ref,
		h,
		type Component,
		provide,
		shallowRef,
		useTemplateRef,
		Suspense,
		defineComponent,
		onMounted,
	} from 'vue';
	import { RouterLink } from 'vue-router';
	import { useI18n } from 'vue-i18n';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import {
		Subtract20Filled,
		Square20Regular,
		Dismiss20Filled,
		Home20Filled,
		ChevronLeft20Filled,
		ChevronRight20Filled,
		Person20Filled,
		Settings20Filled,
		Bug20Filled,
		TaskListSquareLtr20Filled,
		Channel20Filled,
		Cloud20Filled,
	} from '@vicons/fluent';
	import type { GlobalTheme, MenuOption } from 'naive-ui';
	import { darkTheme, lightTheme, NIcon, NConfigProvider, useMessage } from 'naive-ui';
	import { type as getOS } from '@tauri-apps/plugin-os';
	import { ThemeColorGenerator } from './utils/themeColorGenerator';
	import icon from './assets/icon.png';
	import { info, error } from '@tauri-apps/plugin-log';
	import { useSwipe, type UseSwipeDirection } from '@vueuse/core';
	import hljs from './utils/hljs';
	import { GlobalConstants } from './utils/constants';
	import { appConf } from './capabilities/storage';
	import { format } from './utils/universal';
	import { exit } from '@tauri-apps/plugin-process';
	import { useModal } from 'naive-ui';
	import { setGlobalMessage, setGlobalModal } from './capabilities/validation';

	//全局异常捕获
	window.onerror = async (msg, _url, _line, _col, err) => {
		await error(format(`${msg}\n${err}`));
		return true;
	};

	const { t, locale } = useI18n();
	const mobile = ref(getOS() === 'android');
	const verticalView = ref(window.innerHeight > window.innerWidth);

	//全局主题设置
	const theme = ref<GlobalTheme | null>(null);
	const themeOverrides = shallowRef({
		common: {
			primaryColor: '#8B7CF6',
		},
	});
	const globalLocale = shallowRef();
	async function changeTheme(isDarkTheme: boolean) {
		theme.value = isDarkTheme ? darkTheme : lightTheme;
		await appConf.set('theme', isDarkTheme);
		await info(`Theme changed to ${isDarkTheme ? 'dark' : 'light'} theme.`);
	}
	async function changeThemeColor(color: string) {
		themeOverrides.value = { common: ThemeColorGenerator.generate(color) };
		await appConf.set('themeColor', color);
		await info(`Theme color changed to ${color}.`);
	}
	async function changeLanguage(language: string) {
		locale.value = language;
		globalLocale.value = GlobalConstants.languageMap.get(language)!;
		await appConf.set('language', language);
		await info(`Language changed to ${language}.`);
	}
	provide('Theme', {
		changeTheme,
		changeThemeColor,
		changeLanguage,
	});

	//窗口控制
	const appWindow = getCurrentWindow();
	const winMini = async () => {
		await appWindow.minimize();
	};
	const winMax = async () => {
		await appWindow.toggleMaximize();
	};
	const winClose = async () => {
		await appWindow.close();
	};
	appWindow.onCloseRequested(async e => {
		e.preventDefault();
		await exit(0);
	});

	//导航区
	//折叠菜单
	const collapse = ref(true);
	//菜单设置
	function renderIcon(icon: Component) {
		return () => h(NIcon, null, { default: () => h(icon) });
	}
	const menuOptions: MenuOption[] = [
		{
			label: () => h(RouterLink, { to: { name: 'Home' } }, { default: () => t('menu.home') }),
			key: 'home',
			icon: renderIcon(Home20Filled),
		},
		{
			label: () => h(RouterLink, { to: { name: 'Tasks' } }, { default: () => t('menu.tasks') }),
			key: 'tasks',
			icon: renderIcon(TaskListSquareLtr20Filled),
		},
		{
			label: () =>
				h(RouterLink, { to: { name: 'Templates' } }, { default: () => t('menu.templates') }),
			key: 'templates',
			icon: renderIcon(Channel20Filled),
		},
		{
			label: () => h(RouterLink, { to: { name: 'Online' } }, { default: () => t('menu.online') }),
			key: 'online',
			icon: renderIcon(Cloud20Filled),
		},
		{
			label: () =>
				h(RouterLink, { to: { name: 'Accounts' } }, { default: () => t('menu.accounts') }),
			key: 'accounts',
			icon: renderIcon(Person20Filled),
		},
		{
			label: () => h(RouterLink, { to: { name: 'Log' } }, { default: () => t('menu.log') }),
			key: 'log',
			icon: renderIcon(Bug20Filled),
		},
		{
			label: () =>
				h(RouterLink, { to: { name: 'Settings' } }, { default: () => t('menu.settings') }),
			key: 'settings',
			icon: renderIcon(Settings20Filled),
		},
	];

	//设置移动端向右滑动打开菜单
	const target = useTemplateRef('appcontent');
	let startX = 0;

	//暴露modal api
	const GlobalSetting = defineComponent({
		setup() {
			setGlobalModal(useModal());
			setGlobalMessage(useMessage());
		},
		render() {},
	});

	async function initialize() {
		theme.value = (await appConf.get<boolean>('theme')) ? darkTheme : lightTheme;
		locale.value = (await appConf.get<string>('language'))!;
		globalLocale.value = GlobalConstants.languageMap.get(locale.value)!;
		themeOverrides.value = {
			common: ThemeColorGenerator.generate((await appConf.get<string>('themeColor'))!),
		};

		//@ts-ignore-error
		useSwipe(target, {
			onSwipeStart(e: TouchEvent) {
				startX = e.touches[0].clientX;
			},
			onSwipeEnd(_e: TouchEvent, swipeDirection: UseSwipeDirection) {
				if (swipeDirection !== 'right') return;
				const el = document.body;
				const rect = el.getBoundingClientRect();
				if (startX <= rect.width * 0.15) {
					collapse.value = false;
				}
			},
		});
		await info('Application initialized.');
		//webview2已知加载白色闪屏bug，没有渲染完成的钩子可用，给一个延迟缓解
		setTimeout(() => {
			appWindow.show();
		}, 800);
	}

	onMounted(initialize);
</script>

<template>
	<n-config-provider
		:theme="theme"
		:locale="globalLocale"
		:theme-overrides="themeOverrides"
		:hljs="hljs"
	>
		<n-global-style />
		<n-modal-provider>
			<n-message-provider :keep-alive-on-hover="true" :max="3" container-style="top: 45px;">
				<GlobalSetting />
				<!-- 页面主体 -->
				<n-layout ref="appcontent" style="height: 100%" has-app has-footer>
					<n-layout-header v-if="!mobile" data-tauri-drag-region bordered>
						<span class="title">EasyPublish Neo</span>
						<span style="float: right; align-items: center; display: inline-flex">
							<n-tooltip trigger="hover" :delay="1000">
								<template #trigger>
									<n-button style="height: 35px" quaternary size="small" @click="winMini">
										<n-icon>
											<Subtract20Filled />
										</n-icon>
									</n-button>
								</template>
								{{ t('app.minimize') }}
							</n-tooltip>
							<n-tooltip trigger="hover" :delay="1000">
								<template #trigger>
									<n-button style="height: 35px" quaternary size="small" @click="winMax">
										<n-icon>
											<Square20Regular />
										</n-icon>
									</n-button>
								</template>
								{{ t('app.maximize') }}
							</n-tooltip>
							<n-tooltip trigger="hover" :delay="1000">
								<template #trigger>
									<n-button
										style="height: 35px"
										quaternary
										type="error"
										size="small"
										@click="winClose"
									>
										<n-icon>
											<Dismiss20Filled />
										</n-icon>
									</n-button>
								</template>
								{{ t('app.close') }}
							</n-tooltip>
						</span>
					</n-layout-header>
					<n-layout position="absolute" class="content" has-sider>
						<n-layout-sider
							collapse-mode="width"
							:collapsed-width="verticalView ? 0 : 60"
							:collapsed="collapse"
							:native-scrollbar="false"
							bordered
							:width="200"
							style="height: 100%"
						>
							<div style="margin: 20px; margin-right: 10px; height: 50px; position: relative">
								<span>
									<n-collapse-transition
										style="width: 75px; float: left"
										:show="!collapse"
										display-directive="show"
									>
										<n-image preview-disabled width="50" :src="icon" />
									</n-collapse-transition>
								</span>
								<span style="margin-top: 5px; position: absolute; right: 0">
									<n-button
										ghost
										size="large"
										@click="collapse = !collapse"
										style="height: 40px; width: 40px"
									>
										<template #icon>
											<n-icon :size="25">
												<ChevronLeft20Filled v-show="!collapse" />
												<ChevronRight20Filled v-show="collapse" />
											</n-icon>
										</template>
									</n-button>
								</span>
							</div>
							<n-menu
								:collapsed="collapse"
								:collapsed-width="verticalView ? 0 : 60"
								:icon-size="22"
								:options="menuOptions"
							/>
						</n-layout-sider>
						<n-layout-content
							content-style="padding: 0 5%; min-width: 400px"
							:native-scrollbar="false"
						>
							<Suspense>
								<router-view v-slot="{ Component }">
									<!-- <transition name="fade"> -->
									<component :is="Component" />
									<!-- </transition> -->
								</router-view>
								<template #fallback>
									<n-skeleton text :repeat="10" />
								</template>
							</Suspense>
						</n-layout-content>
					</n-layout>
					<n-layout-footer v-if="!mobile" position="absolute" bordered> </n-layout-footer>
				</n-layout>
			</n-message-provider>
		</n-modal-provider>
	</n-config-provider>
</template>

<style>
	html,
	body,
	#app {
		height: 100%;
		margin: 0;
		padding: 0;
		user-select: none;
	}
</style>

<style scoped>
	.n-config-provider {
		height: 100%;
		margin: 0;
		padding: 0;
	}

	.n-layout-footer {
		height: 20px;
		bottom: 0;
		line-height: 20px;
	}

	*[data-tauri-drag-region] {
		app-region: drag;
	}

	.content {
		top: max(env(safe-area-inset-top), 36px);
		/* top: 36px; */
		bottom: max(env(safe-area-inset-bottom), 20px);
		left: max(env(safe-area-inset-left), 0px);
		right: max(env(safe-area-inset-right), 0px);
	}

	.title {
		margin-left: 20px;
		height: 35px;
		line-height: 35px;
	}
</style>
