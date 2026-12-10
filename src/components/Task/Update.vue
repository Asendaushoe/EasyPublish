<script setup lang="ts">
	import { useI18n } from 'vue-i18n';
	import { AdaptorConstants, TaskConstants, VCBConstants } from '../../utils/constants';
	import { TaskInfo, taskInfo, userConf } from '../../capabilities/storage';
	import { ChevronLeft20Regular, ChevronRight20Regular } from '@vicons/fluent';
	import { ref } from 'vue';
	import { FormRules, useMessage } from 'naive-ui';
	import { useRouter } from 'vue-router';
	import { upload } from './vcb';

	const { t } = useI18n();
	const router = useRouter();
	const message = useMessage();
	const props = defineProps<{ time: string }>();

	async function next() {
		taskinfo.stage = TaskConstants.TaskStage.Complete;
		await taskInfo.setTask(Number(props.time), taskinfo);
		router.push({ name: 'Publish', params: { time: props.time } });
	}
	async function back() {
		taskinfo.stage = TaskConstants.TaskStage.Publishing;
		await taskInfo.setTask(Number(props.time), taskinfo);
		router.push({ name: 'Edit', params: { time: props.time } });
	}

	let taskinfo: TaskConstants.TaskInfo = {
		time: 0,
		name: '',
		credential: userConf.defaultCredential,
		stage: TaskConstants.TaskStage.Editing,
		type: TaskConstants.TaskType.VCB,
		adaptors: {},
	};
	const taskConfig = ref<TaskConstants.TaskConfig>({
		...taskinfo,
		title: '',
		torrent: '',
		html: '',
		markdown: '',
		bbcode: '',
		adaptorConfigs: {},
	});
	const VCBConfig = ref<VCBConstants.VCBConfig>(VCBConstants.emptyConfig);
	const rules: FormRules = {};

	async function publish() {
		const result = await upload(VCBConfig.value, taskinfo.time, taskConfig.value.credential);
		if (result) {
			taskinfo.adaptors.vcb = {
				key: 'vcb',
				name: 'VCB-Studio',
				status: AdaptorConstants.TaskStatus.Complete,
				recordTime: Date.now(),
				url: result,
			};

			message.success(t('task.complete'));
		}
	}

	async function initialize() {
		taskinfo.time = Number(props.time);
		const info = await taskInfo.getTask(taskinfo.time);
		if (info) taskinfo = info;
		taskinfo.stage = TaskConstants.TaskStage.Editing;
		const config = await TaskInfo.readTaskConfig(taskinfo.time);
		if (config) taskConfig.value = config;
		taskConfig.value = Object.assign(taskConfig.value, taskinfo);
		const vcbConf = await TaskInfo.readVCBConfig(taskinfo.time);
		if (vcbConf) VCBConfig.value = vcbConf;
		const links: string[] = [];
		if (taskinfo.adaptors.bangumi)
			links.push(
				`<a href="${taskinfo.adaptors.bangumi.url}" rel="noopener" target="_blank">${taskinfo.adaptors.bangumi.url}</a>`,
			);
		if (taskinfo.adaptors.acgnxa)
			links.push(
				`<a href="${taskinfo.adaptors.acgnxa.url}" rel="noopener" target="_blank">${taskinfo.adaptors.acgnxa.url}</a>`,
			);
		if (taskinfo.adaptors.acgnxg)
			links.push(
				`<a href="${taskinfo.adaptors.acgnxg.url}" rel="noopener" target="_blank">${taskinfo.adaptors.acgnxg.url}</a>`,
			);
		if (taskinfo.adaptors.acgrip)
			links.push(
				`<a href="${taskinfo.adaptors.acgrip.url}" rel="noopener" target="_blank">${taskinfo.adaptors.acgrip.url}</a>`,
			);
		if (taskinfo.adaptors.dmhy)
			links.push(
				`<a href="${taskinfo.adaptors.dmhy.url}" rel="noopener" target="_blank">${taskinfo.adaptors.dmhy.url}</a>`,
			);
		if (taskinfo.adaptors.nyaa)
			links.push(
				`<a href="${taskinfo.adaptors.nyaa.url}" rel="noopener" target="_blank">${taskinfo.adaptors.nyaa.url}</a>`,
			);
		VCBConfig.value.post = VCBConfig.value.post.replace('{{links}}', links.join('\n\n'));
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
	<n-h1 prefix="bar" align-text>
		<n-text>
			{{ t('vcb.update') }}
		</n-text>
	</n-h1>
	<n-form ref="form" :value="VCBConfig" :rules="rules">
		<n-form-item :label="t('task.title')">
			<n-input v-model:value="VCBConfig.blogTitle" size="large" />
		</n-form-item>
		<n-form-item :label="t('task.introduction')">
			<n-scrollbar x-scrollable>
				<Codemirror
					style="min-height: 150px"
					lang="text"
					v-model:code="VCBConfig.post"
					:placeholder="t('task.empty')"
				/>
			</n-scrollbar>
		</n-form-item>
	</n-form>
	<n-flex justify="center" style="margin-top: 20px">
		<n-button @click="back" size="large" style="width: 200px">
			{{ t('task.back') }}
		</n-button>
		<n-button type="primary" ghost size="large" @click="publish" style="width: 200px">
			{{ t('task.publish') }}
		</n-button>
		<n-button type="primary" size="large" @click="next" style="width: 200px">
			{{ t('task.next') }}
		</n-button>
	</n-flex>
	<div style="height: 20px" />
</template>
<style lang="css" scoped></style>
