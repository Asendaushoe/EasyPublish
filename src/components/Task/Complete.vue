<script setup lang="ts">
	import { useI18n } from 'vue-i18n';
	import { DataTableColumn, NButton, NFlex, NIcon, NText, NTooltip } from 'naive-ui';
	import { openUrl } from '@tauri-apps/plugin-opener';
	import { writeText } from '@tauri-apps/plugin-clipboard-manager';
	import { ClipboardTextLtr20Regular, ChevronLeft20Regular } from '@vicons/fluent';
	import { h, ref } from 'vue';
	import { TaskConstants } from '../../utils/constants';
	import { useRouter } from 'vue-router';
	import { warn } from '@tauri-apps/plugin-log';
	import { taskInfo } from '../../capabilities/storage';

	const { t } = useI18n();

	const props = defineProps<{ time: string }>();
	const router = useRouter();

	async function back() {
		if (taskinfo.type === TaskConstants.TaskType.VCB)
			taskinfo.stage = TaskConstants.TaskStage.Updating;
		else taskinfo.stage = TaskConstants.TaskStage.Publishing;
		await taskInfo.setTask(Number(props.time), taskinfo);
		router.push({ name: 'Publish', params: { time: props.time } });
	}

	interface Data {
		name: string;
		url: string;
	}

	let taskinfo: TaskConstants.TaskInfo;

	const columns: DataTableColumn<Data>[] = [
		{
			title: t('task.site'),
			width: 120,
			fixed: 'left',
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
				else return h(NText, { default: () => t('task.pending') });
			},
		},
	];

	const tableData = ref<Data[]>([]);
	async function initialize() {
		const time = Number(props.time);
		const info = await taskInfo.getTask(time);
		if (!info) {
			await warn(`Task ${time} not found.`);
			router.push({ name: 'Home' });
			return;
		} else taskinfo = info;
		tableData.value = Object.values(taskinfo.adaptors).map(item => {
			return { name: item.name, url: item.url ?? '' };
		});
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
		<div />
	</n-flex>
	<n-flex justify="center" style="margin-top: 5%">
		<n-h1>
			{{ t('task.complete') }}
		</n-h1>
	</n-flex>
	<n-flex justify="center">
		<n-data-table
			:columns="columns"
			:data="tableData"
			:bordered="false"
			style="max-width: min-content"
		/>
	</n-flex>
	<n-flex justify="center" style="margin-top: 20px">
		<n-button type="primary" size="large" @click="back" style="width: 200px">
			{{ t('task.back') }}
		</n-button>
	</n-flex>
	<div style="height: 20px" />
</template>
<style lang="css" scoped></style>
