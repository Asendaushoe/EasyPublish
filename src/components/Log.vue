<script setup lang="ts">
	import {
		DocumentOnePage20Regular,
		ArrowCounterclockwise20Regular,
		ClipboardTextLtr20Regular,
		SendCopy24Regular,
	} from '@vicons/fluent';
	import { debug } from '@tauri-apps/plugin-log';
	import { ref, onMounted, useTemplateRef } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { writeText } from '@tauri-apps/plugin-clipboard-manager';
	import { useMessage, NScrollbar } from 'naive-ui';
	import { ApplicationLog } from '../capabilities/log';
	import { LogConstants } from '../utils/constants';
	import { saveLogToFile } from '../capabilities/fsopt';

	const { t } = useI18n();
	const message = useMessage();
	const ready = ref(false);

	const logScrollbar = useTemplateRef<InstanceType<typeof NScrollbar>>('logScrollbar');

	const timestamp = ref<number>();
	const levels = ref([]);

	const logContent = ref('');
	let logReader: ApplicationLog;
	async function setLogContent() {
		logContent.value = await logReader.filterLog(levels.value, timestamp.value);
	}
	async function readLog() {
		await logReader.readLog();
		await setLogContent();
		logScrollbar.value!.scrollTo(0, 99999999);
	}

	async function writeToClipboard() {
		await writeText(logContent.value);
		await debug('Logs copied to clipboard.');
		message.success(t('log.copied'));
	}
	async function writeToFile() {
		const result = await saveLogToFile(logContent.value);
		if (result) message.success(t('log.saved'));
	}

	async function initialize() {
		try {
			logReader = await ApplicationLog.create();
			await readLog();
		} catch (err) {
			if (err instanceof ApplicationLog.LogExistsException) {
				message.error(t('log.logNotFound'));
			} else {
				message.error(t('log.fail'));
			}
		}
		ready.value = true;
	}

	onMounted(initialize);
</script>

<template>
	<n-card content-style="position:relative">
		<template #header>
			<n-flex align="center">
				<n-icon :size="25">
					<DocumentOnePage20Regular />
				</n-icon>
				<span>{{ t('log.log') }}</span>
			</n-flex>
		</template>
		<n-scrollbar x-scrollable>
			<n-flex style="min-width: 400px" justify="space-between">
				<n-flex inline>
					<n-date-picker
						v-model:value="timestamp"
						type="date"
						clearable
						style="max-width: 150px"
						@update:value="setLogContent"
					/>
					<n-popselect
						v-model:value="levels"
						:options="LogConstants.levelOptions"
						trigger="click"
						multiple
						@update:value="setLogContent"
					>
						<n-button strong secondary>{{ t('log.filterLevel') }}</n-button>
					</n-popselect>
					<n-popover trigger="hover" :delay="1000">
						<template #trigger>
							<n-button strong secondary circle @click="readLog">
								<template #icon>
									<n-icon><ArrowCounterclockwise20Regular /></n-icon>
								</template>
							</n-button>
						</template>
						<span>{{ t('log.refresh') }}</span>
					</n-popover>
				</n-flex>
				<n-flex inline justify="end">
					<n-button-group>
						<n-popover trigger="hover" :delay="1000">
							<template #trigger>
								<n-button strong secondary @click="writeToClipboard">
									<template #icon>
										<ClipboardTextLtr20Regular />
									</template>
								</n-button>
							</template>
							<span>{{ t('log.copy') }}</span>
						</n-popover>
						<n-popover trigger="hover" :delay="1000">
							<template #trigger>
								<n-button strong secondary @click="writeToFile">
									<template #icon>
										<SendCopy24Regular />
									</template>
								</n-button>
							</template>
							<span>{{ t('log.export') }}</span>
						</n-popover>
					</n-button-group>
				</n-flex>
			</n-flex>
		</n-scrollbar>

		<n-spin class="log-area" :show="!ready">
			<n-el tag="div" class="log-container">
				<n-scrollbar ref="logScrollbar" content-style="padding: 5px" x-scrollable>
					<n-code language="log" :code="logContent" />
				</n-scrollbar>
			</n-el>
		</n-spin>
	</n-card>
</template>

<style scoped>
	.n-card {
		top: 20px;
		height: calc(100vh - 90px);
	}

	.log-container {
		background-color: var(--body-color);
		border-radius: var(--border-radius);
		border-color: var(--border-color) !important;
		border: 0.7px solid;
		position: absolute;
		inset: 0;
	}

	.log-area {
		position: absolute;
		inset: 45px 25px 15px;
	}
</style>
