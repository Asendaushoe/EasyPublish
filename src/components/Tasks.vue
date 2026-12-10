<script setup lang="ts">
	import { useI18n } from 'vue-i18n';
	import { Search20Regular, TaskListSquareAdd20Regular } from '@vicons/fluent';
	import { h, ref } from 'vue';
	import { TaskConstants } from '../utils/constants';
	import { DataTableColumn, NButton, NTag, NTime, SelectOption, useMessage } from 'naive-ui';
	import { useRouter } from 'vue-router';
	import { debug, info } from '@tauri-apps/plugin-log';
	import { taskInfo } from '../capabilities/storage';
	import { revealItemInDir } from '@tauri-apps/plugin-opener';
	import { appDataDir, join } from '@tauri-apps/api/path';
	import { exportTask, importTask } from '../capabilities/fsopt';

	const { t } = useI18n();
	const message = useMessage();
	const router = useRouter();
	const search = ref('');
	const complete = ref('incomplete');
	const credentials = ref<SelectOption[]>([]);
	const credential = ref<string[]>([]);
	let taskData: TaskConstants.TaskInfo[] = [];
	const filterData = ref<TaskConstants.TaskInfo[]>([]);
	const tasksColumns: DataTableColumn<TaskConstants.TaskInfo>[] = [
		{
			title: t('tasks.name'),
			fixed: 'left',
			minWidth: 100,
			key: 'name',
		},
		{
			title: t('tasks.time'),
			key: 'time',
			minWidth: 200,
			render(row) {
				return h(NTime, { time: row.time });
			},
		},
		{
			title: t('tasks.credential'),
			key: 'credential',
			align: 'center',
			minWidth: 120,
			render(row) {
				return h(NTag, { bordered: false, type: 'primary' }, { default: () => row.credential });
			},
		},
		{
			title: t('tasks.stage'),
			key: 'stage',
			align: 'center',
			width: 130,
			render(row) {
				if (row.stage === TaskConstants.TaskStage.Editing)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'primary' },
						{ default: () => t('tasks.editing') },
					);
				else if (row.stage === TaskConstants.TaskStage.Inspecting)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'warning' },
						{ default: () => t('tasks.inspecting') },
					);
				else if (row.stage === TaskConstants.TaskStage.Publishing)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'info' },
						{ default: () => t('tasks.publishing') },
					);
				else if (row.stage === TaskConstants.TaskStage.Updating)
					return h(
						NTag,
						{ bordered: false, round: true, type: 'info' },
						{ default: () => t('tasks.updating') },
					);
				else
					return h(
						NTag,
						{ bordered: false, round: true, type: 'success' },
						{ default: () => t('tasks.complete') },
					);
			},
		},
		{
			title: t('tasks.openDirectory'),
			key: 'open',
			align: 'center',
			width: 120,
			render(row) {
				return h(
					NButton,
					{
						strong: true,
						tertiary: true,
						size: 'small',
						onClick: async () => {
							revealItemInDir(
								await join(await appDataDir(), 'tasks', row.time.toString(), 'config.json'),
							);
						},
					},
					{ default: () => t('tasks.openDirectory') },
				);
			},
		},
		{
			title: t('tasks.export'),
			key: 'export',
			align: 'center',
			width: 100,
			render(row) {
				return h(
					NButton,
					{
						strong: true,
						tertiary: true,
						size: 'small',
						onClick: () => {
							exportTask(row);
						},
					},
					{ default: () => t('tasks.export') },
				);
			},
		},
		{
			title: t('tasks.view'),
			key: 'view',
			fixed: 'right',
			align: 'center',
			width: 100,
			render(row) {
				return h(
					NButton,
					{
						strong: true,
						tertiary: true,
						size: 'small',
						onClick: () => {
							router.push({
								name: 'Task',
								params: {
									time: row.time,
								},
							});
						},
					},
					{ default: () => t('tasks.view') },
				);
			},
		},
		{
			title: t('tasks.remove'),
			key: 'remove',
			align: 'center',
			width: 100,
			render(row) {
				return h(
					NButton,
					{
						strong: true,
						tertiary: true,
						type: 'error',
						size: 'small',
						onClick: async () => {
							await taskInfo.removeTask(row.time);
							taskData = await taskInfo.getTasklist();
							updateFilter();
						},
					},
					{ default: () => t('tasks.remove') },
				);
			},
		},
	];

	function updateFilter() {
		filterData.value = taskData
			.filter(value => {
				let result = true;
				if (search.value) result = result && value.name.includes(search.value);
				if (credential.value.length > 0)
					result = result && credential.value.includes(value.credential);
				if (complete.value === 'complete')
					result = result && value.stage === TaskConstants.TaskStage.Complete;
				else if (complete.value === 'incomplete')
					result = result && value.stage !== TaskConstants.TaskStage.Complete;
				return result;
			})
			.sort((a, b) => b.time - a.time);
	}

	async function addTask() {
		const taskinfo = await importTask();
		if (taskinfo) {
			await taskInfo.setTask(taskinfo.time, taskinfo);
			await info(`Task "${taskinfo.name}" imported successfully."`);
			taskData = await taskInfo.getTasklist();
			updateFilter();
			message.success(t('tasks.importSuccess'));
		} else message.error(t('tasks.importFailed'));
	}

	async function initialize() {
		await debug('Loading task list.');
		taskData = await taskInfo.getTasklist();
		credentials.value = [...new Set(taskData.map(item => item.credential))].map(value => {
			return { label: value, value };
		});
		updateFilter();
		await info('Task list loaded.');
	}
	await initialize();
</script>
<template>
	<div style="height: 20px" />
	<n-h1 prefix="bar" align-text>
		<n-text>
			{{ t('tasks.taskManagement') }}
		</n-text>
	</n-h1>
	<n-flex justify="space-between" style="margin-bottom: 20px">
		<n-input
			:placeholder="t('tasks.search')"
			v-model:value="search"
			@update:value="updateFilter"
			round
			style="width: 300px"
		>
			<template #prefix>
				<n-icon><Search20Regular /></n-icon>
			</template>
		</n-input>
		<n-flex justify="end">
			<n-select
				v-model:value="complete"
				:options="TaskConstants.completeOptions(t)"
				@update:value="updateFilter"
				style="width: 120px"
			/>
			<n-popselect
				v-model:value="credential"
				:options="credentials"
				trigger="click"
				multiple
				@update:value="updateFilter"
			>
				<n-button strong secondary>{{ t('tasks.filterCredential') }}</n-button>
			</n-popselect>
			<n-tooltip trigger="hover" :delay="1000">
				<template #trigger>
					<n-button tertiary circle @click="addTask">
						<template #icon>
							<n-icon><TaskListSquareAdd20Regular /></n-icon>
						</template>
					</n-button>
				</template>
				{{ t('tasks.import') }}
			</n-tooltip>
		</n-flex>
	</n-flex>
	<n-data-table
		:bordered="false"
		:columns="tasksColumns"
		:data="filterData"
		style="margin-bottom: 20px"
	/>
</template>
<style scoped></style>
