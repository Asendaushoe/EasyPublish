<script setup lang="ts">
	import {
		DataTableColumn,
		NButton,
		NFlex,
		NIcon,
		NTag,
		NText,
		NTime,
		NTooltip,
		useMessage,
	} from 'naive-ui';
	import { useI18n } from 'vue-i18n';
	import { AccountConstants, AdaptorConstants, TaskConstants } from '../../utils/constants';
	import { h, ref } from 'vue';
	import { useRouter } from 'vue-router';
	import {
		ChevronLeft20Regular,
		ChevronRight20Regular,
		ClipboardTextLtr20Regular,
	} from '@vicons/fluent';
	import { TaskInfo, taskInfo, userConf, userCred } from '../../capabilities/storage';
	import { error, warn } from '@tauri-apps/plugin-log';
	import { adaptors, format } from '../../capabilities/adaptor';
	import { openUrl } from '@tauri-apps/plugin-opener';
	import { writeText } from '@tauri-apps/plugin-clipboard-manager';

	const { t } = useI18n();
	const router = useRouter();
	const message = useMessage();

	const props = defineProps<{ time: string }>();
	let taskinfo: TaskConstants.TaskInfo;

	async function next() {
		if (taskinfo.type === TaskConstants.TaskType.VCB)
			taskinfo.stage = TaskConstants.TaskStage.Updating;
		else taskinfo.stage = TaskConstants.TaskStage.Complete;
		await taskInfo.setTask(Number(props.time), taskinfo);
		router.push({ name: 'Complete', params: { time: props.time } });
	}
	async function back() {
		if (
			taskinfo.type === TaskConstants.TaskType.VCB ||
			taskinfo.type === TaskConstants.TaskType.Template
		)
			taskinfo.stage = TaskConstants.TaskStage.Inspecting;
		else taskinfo.stage = TaskConstants.TaskStage.Editing;
		await taskInfo.setTask(Number(props.time), taskinfo);
		router.push({ name: 'Inspect', params: { time: props.time } });
	}

	const adaptorColumns: DataTableColumn<AdaptorConstants.PublishRecord>[] = [
		{
			type: 'selection',
			fixed: 'left',
			disabled(row) {
				return (
					row.status === AdaptorConstants.TaskStatus.Complete ||
					row.status === AdaptorConstants.TaskStatus.Exist ||
					row.status === AdaptorConstants.TaskStatus.LackURL
				);
			},
		},
		{
			title: t('task.site'),
			fixed: 'left',
			width: 120,
			key: 'name',
		},
		{
			title: t('task.url'),
			key: 'url',
			minWidth: 300,
			render(row) {
				if (row.url)
					return h(NFlex, { wrap: false }, () => [
						h(
							NButton,
							{
								text: true,
								onClick: () => {
									openUrl(row.url!);
								},
							},
							{ default: () => row.url },
						),
						h(
							NTooltip,
							{ trigger: 'hover', delay: 1000 },
							{
								trigger: () =>
									h(
										NButton,
										{
											text: true,
											onClick: () => {
												writeText(row.url!);
											},
										},
										{ icon: () => h(NIcon, () => h(ClipboardTextLtr20Regular)) },
									),
								default: () => t('task.copy'),
							},
						),
					]);
				else return h(NText, () => t('task.pending'));
			},
		},
		{
			title: t('task.recordTime'),
			key: 'time',
			align: 'center',
			width: 200,
			render(row) {
				return h(NTime, { time: row.recordTime });
			},
		},
		{
			title: t('task.status'),
			key: 'status',
			align: 'center',
			width: 120,
			render(row) {
				if (row.status === AdaptorConstants.TaskStatus.Pending)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'default' },
						{ default: () => t('task.pending') },
					);
				else if (row.status === AdaptorConstants.TaskStatus.Complete)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'success' },
						{ default: () => t('task.complete') },
					);
				else if (row.status === AdaptorConstants.TaskStatus.Forbidden)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'warning' },
						{ default: () => t('task.forbidden') },
					);
				else if (row.status === AdaptorConstants.TaskStatus.Unauthorized)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'warning' },
						{ default: () => t('task.unauthorized') },
					);
				else if (row.status === AdaptorConstants.TaskStatus.LackURL)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'info' },
						{ default: () => t('task.lackURL') },
					);
				else if (row.status === AdaptorConstants.TaskStatus.Error)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'error' },
						{ default: () => t('task.error') },
					);
				else if (row.status === AdaptorConstants.TaskStatus.Publishing)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'primary' },
						{ default: () => t('task.publishing') },
					);
				else if (row.status === AdaptorConstants.TaskStatus.Exist)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'info' },
						{ default: () => t('task.exist') },
					);
			},
		},
		{
			title: t('task.operation'),
			key: 'opt',
			fixed: 'right',
			align: 'center',
			width: 100,
			render(row) {
				if (
					row.status === AdaptorConstants.TaskStatus.Complete ||
					row.status === AdaptorConstants.TaskStatus.Exist
				)
					return h(
						NButton,
						{ strong: true, tertiary: true, size: 'small', disabled: true },
						{ default: () => t('task.publish') },
					);
				else if (row.status === AdaptorConstants.TaskStatus.LackURL)
					return h(
						NButton,
						{
							strong: true,
							tertiary: true,
							size: 'small',
							onClick: () => {
								retrieve(row.key);
							},
						},
						{ default: () => t('task.retrieve') },
					);
				else
					return h(
						NButton,
						{
							strong: true,
							tertiary: true,
							size: 'small',
							onClick: () => {
								publish([row.key]);
							},
						},
						{ default: () => t('task.publish') },
					);
			},
		},
	];
	const tableData = ref<AdaptorConstants.PublishRecord[]>([]);
	const selectedSites = ref<string[]>([]);

	let running = false;
	async function publish(sites: string[]) {
		if (running) {
			message.loading(t('task.running'));
			return;
		}
		running = true;
		const taskConfig = await TaskInfo.readTaskConfig(taskinfo.time);
		if (!taskConfig) {
			message.error(t('task.configNotFound'));
			await warn(`Config for task ${taskinfo.time} not found.`);
			return;
		}
		const torrent = await TaskInfo.loadFile(taskinfo.time, taskConfig.torrent);
		await Promise.all(
			sites.map(async key => {
				const record = tableData.value.find(item => item.key === key)!;
				try {
					const adaptorConfig = await userConf.get(key, taskinfo.credential);
					if (!adaptorConfig.enabled) {
						message.warning(t('task.disabled', { site: t(`adaptor.${key}.name`) }));
						return;
					}
					record.recordTime = Date.now();
					record.status = AdaptorConstants.TaskStatus.Publishing;
					const adaptor = await adaptors[key].create(
						adaptorConfig.config,
						await userCred.loadSiteCookies(key, taskinfo.credential),
						userCred.get(key, taskinfo.credential),
					);
					try {
						let result: AdaptorConstants.PublishResult = {
							status: AdaptorConstants.TaskStatus.Pending,
						};
						if (adaptorConfig.apiPreference === AccountConstants.ApiPreference.Never) {
							result = await adaptor.publish(taskConfig, torrent);
							record.recordTime = Date.now();
							record.status = result.status;
						} else if (adaptorConfig.apiPreference === AccountConstants.ApiPreference.Exclusive) {
							if (adaptor.publishWithAPI) {
								result = await adaptor.publishWithAPI(taskConfig, torrent);
								record.recordTime = Date.now();
								record.status = result.status;
							} else {
								message.info(t('task.unsupported'));
								await warn(`"${key}" does not support publishing via API.`);
							}
						} else if (adaptorConfig.apiPreference === AccountConstants.ApiPreference.Alternative) {
							result = await adaptor.publish(taskConfig, torrent);
							record.recordTime = Date.now();
							record.status = result.status;
							if (!(
								result.status === AdaptorConstants.TaskStatus.Complete ||
								result.status === AdaptorConstants.TaskStatus.LackURL
							)) {
								if (adaptor.publishWithAPI) {
									result = await adaptor.publishWithAPI(taskConfig, torrent);
									record.recordTime = Date.now();
									record.status = result.status;
								} else {
									message.info(t('task.unsupported'));
									await warn(`"${key}" does not support publishing via API.`);
								}
							}
						} else {
							if (adaptor.publishWithAPI) {
								result = await adaptor.publishWithAPI(taskConfig, torrent);
								record.recordTime = Date.now();
								record.status = result.status;
							} else {
								message.info(t('task.unsupported'));
								await warn(`"${key}" does not support publishing via API.`);
							}
							if (!(
								result.status === AdaptorConstants.TaskStatus.Complete ||
								result.status === AdaptorConstants.TaskStatus.LackURL
							)) {
								result = await adaptor.publish(taskConfig, torrent);
								record.recordTime = Date.now();
								record.status = result.status;
							}
						}
						record.url = result.url;
					} catch (err) {
						throw err;
					} finally {
						adaptor.dispose();
					}
				} catch (err) {
					message.error(t('task.publishError'));
					await error(format(err));
					record.recordTime = Date.now();
					record.status = AdaptorConstants.TaskStatus.Error;
				} finally {
					taskinfo.adaptors[key] = record;
				}
			}),
		);
		await taskInfo.setTask(taskinfo.time, taskinfo);
		selectedSites.value = [];
		running = false;
	}

	async function retrieve(site: string) {
		if (running) {
			message.loading(t('task.running'));
			return;
		}
		running = true;
		try {
			const adaptorConfig = await userConf.get(site, taskinfo.credential);
			const taskConfig = await TaskInfo.readTaskConfig(taskinfo.time);
			const adaptor = await adaptors[site].create(
				adaptorConfig.config,
				await userCred.loadSiteCookies(site, taskinfo.credential),
				userCred.get(site, taskinfo.credential),
			);
			try {
				const link = await adaptor.retrieveLink?.(taskConfig!.title);
				if (link) {
					const record = tableData.value.find(item => item.key === site)!;
					record.url = link;
					record.recordTime = Date.now();
					record.status = AdaptorConstants.TaskStatus.Complete;
					taskinfo.adaptors[site] = record;
				}
			} catch (err) {
				throw err;
			}
		} catch (err) {
			await error(format(err));
		}
		await taskInfo.setTask(taskinfo.time, taskinfo);
		running = false;
	}

	async function initialize() {
		const time = Number(props.time);
		const info = await taskInfo.getTask(time);
		if (!info) {
			await warn(`Task ${time} not found.`);
			router.push({ name: 'Home' });
			return;
		} else taskinfo = info;
		for (const site in adaptors) {
			if (taskinfo.adaptors[site]) tableData.value.push(taskinfo.adaptors[site]);
			else
				tableData.value.push({
					key: site,
					name: t(`adaptor.${site}.name`),
					status: AdaptorConstants.TaskStatus.Pending,
					recordTime: Date.now(),
				});
		}
	}
	await initialize();
</script>
<template>
	<div style="height: 20px" />
	<n-flex justify="space-between">
		<n-button text @click="back" icon-placement="left">
			<template #icon>
				<n-icon><ChevronLeft20Regular /></n-icon>
			</template>
			{{ t('task.back') }}
		</n-button>
		<n-button text @click="next" icon-placement="right">
			<template #icon>
				<n-icon><ChevronRight20Regular /></n-icon>
			</template>
			{{ t('task.next') }}
		</n-button>
	</n-flex>
	<n-flex justify="center" style="margin-top: 5%">
		<n-h1 align-text>
			{{ t('task.publishTitle') }}
		</n-h1>
	</n-flex>
	<n-flex justify="center">
		<n-data-table
			:bordered="false"
			:columns="adaptorColumns"
			:data="tableData"
			v-model:checked-row-keys="selectedSites"
			style="max-width: min-content"
		/>
	</n-flex>
	<n-flex justify="center" style="margin-top: 20px">
		<n-button @click="back" size="large" style="width: 200px">
			{{ t('task.back') }}
		</n-button>
		<n-button
			type="primary"
			ghost
			size="large"
			@click="publish(selectedSites)"
			style="width: 200px"
		>
			{{ t('task.publishSelected') }}
		</n-button>
		<n-button type="primary" size="large" @click="next" style="width: 200px">
			{{ t('task.next') }}
		</n-button>
	</n-flex>
	<div style="height: 20px" />
</template>
<style lang="css" scoped></style>
