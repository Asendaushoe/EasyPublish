<script setup lang="ts">
	import { ref } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { TaskConstants } from '../../utils/constants';
	import { TaskInfo, taskInfo, templateInfo, userConf } from '../../capabilities/storage';
	import { UploadFileInfo, useMessage } from 'naive-ui';
	import { convertPathsToTree, PathItem, TreeNode } from '../../utils/torrentConverter';
	import { invoke } from '@tauri-apps/api/core';
	import { useRouter } from 'vue-router';
	import { ShareIos20Regular, ChevronRight20Regular } from '@vicons/fluent';

	const { t } = useI18n();
	const router = useRouter();
	const message = useMessage();
	const props = defineProps<{ time: string; template?: string }>();

	async function next() {
		let title = templateinfo.value.title;
		let html = templateinfo.value.html;
		let markdown = templateinfo.value.markdown;
		let bbcode = templateinfo.value.bbcode;
		let name = templateinfo.value.nameTemplate;
		for (const { key, value } of data.value) {
			title = title.replaceAll(`{{${key}}}`, value);
			html = html.replaceAll(`{{${key}}}`, value);
			markdown = markdown.replaceAll(`{{${key}}}`, value);
			bbcode = bbcode.replaceAll(`{{${key}}}`, value);
			name = name.replaceAll(`{{${key}}}`, value);
		}
		taskConfig.value.title = title;
		taskConfig.value.html = html;
		taskConfig.value.markdown = markdown;
		taskConfig.value.bbcode = bbcode;
		taskConfig.value.adaptorConfigs = templateinfo.value.adaptorConfigs;
		taskConfig.value.name = taskinfo.name = name;
		if (torrentFileList.value.length > 0) {
			const file = torrentFileList.value[0];
			await TaskInfo.saveFile(taskinfo.time, file.name, file.file!);
			taskConfig.value.torrent = file.name;
		} else {
			taskConfig.value.torrent = '';
		}
		if (!taskConfig.value.name)
			taskConfig.value.name = taskinfo.name = new Date(taskinfo.time).toISOString();
		taskinfo.stage = TaskConstants.TaskStage.Inspecting;
		await TaskInfo.writeTaskConfig(taskinfo.time, taskConfig.value);
		await taskInfo.setTask(Number(props.time), taskinfo);
		message.success(t('task.saved'));
		router.push({
			name: 'Inspect',
			params: { time: taskinfo.time },
		});
	}

	const data = ref<{ key: string; value: string }[]>([]);
	let taskinfo: TaskConstants.TaskInfo = {
		time: 0,
		name: '',
		credential: userConf.defaultCredential,
		stage: TaskConstants.TaskStage.Editing,
		type: TaskConstants.TaskType.Template,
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
	const templateinfo = ref<TaskConstants.TemplateInfo>({
		time: Date.now(),
		name: '',
		credential: '',
		placeholder: [],
		regex: [],
		html: '',
		markdown: '',
		bbcode: '',
		title: '',
		nameTemplate: '',
		adaptorConfigs: {},
	});

	const torrentFileList = ref<UploadFileInfo[]>([]);
	const torrentContent = ref<TreeNode[]>([]);
	async function parseTorrentFile(options?: any) {
		let fileInfo: UploadFileInfo;
		if (options && options.fileList.length > 0) fileInfo = options.file;
		else if (torrentFileList.value.length === 0) return;
		else fileInfo = torrentFileList.value[0];
		if (fileInfo.file) {
			if (!fileInfo.name.endsWith('.torrent')) return;
			const files = await invoke<PathItem[]>('parse_torrent', {
				file: new Uint8Array(await fileInfo.file.arrayBuffer()),
			});
			torrentContent.value = convertPathsToTree(files);
			for (const { key, value } of templateinfo.value.regex) {
				const result = fileInfo.name.match(value);
				if (result?.groups?.[key])
					data.value.find(item => item.key === key)!.value = result.groups[key];
			}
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
		const torrentName = taskConfig.value.torrent;
		if (torrentName !== '') {
			const file = await TaskInfo.loadFile(taskinfo.time, torrentName);
			torrentFileList.value.push({
				id: Date.now().toString(),
				name: torrentName,
				status: 'pending',
				file,
			});
			await parseTorrentFile();
		}
		const templateid = taskConfig.value.template ?? Number(props.template ?? -1);
		if (templateid === -1) router.push({ name: 'Home' });
		else {
			templateinfo.value = (await templateInfo.getTemplate(templateid))!;
			taskConfig.value.template = taskinfo.template = templateid;
			data.value = templateinfo.value.placeholder.map(item => {
				return { key: item, value: '' };
			});
		}
	}
	await initialize();
</script>
<template>
	<div style="height: 20px" />
	<n-flex justify="space-between">
		<div />
		<n-button text @click="next" icon-placement="right">
			<template #icon>
				<n-icon><ChevronRight20Regular /></n-icon>
			</template>
			{{ t('task.next') }}
		</n-button>
	</n-flex>
	<n-h1 prefix="bar" align-text>
		{{ t('task.editTaskConfig') }}
	</n-h1>
	<n-h2>
		{{ templateinfo.name }}
	</n-h2>
	<n-h3>{{ t('template.fillTemplate') }}</n-h3>
	<n-flex v-for="({ key, value }, index) of data">
		<n-text style="width: 100px">{{ key }}</n-text>
		<n-input :value="value" @update:value="(value: string) => (data[index].value = value)" />
	</n-flex>
	<n-h3>{{ t('template.torrent') }}</n-h3>
	<n-flex vertical style="width: 100%">
		<n-upload
			:max="1"
			v-model:file-list="torrentFileList"
			accept=".torrent"
			@change="parseTorrentFile"
			@remove="
				torrentContent = [];
				torrentFileList = [];
			"
		>
			<n-upload-dragger v-show="torrentContent.length === 0">
				<n-flex vertical>
					<n-flex justify="space-around">
						<n-icon size="32" :depth="3"><ShareIos20Regular /></n-icon>
					</n-flex>
					<n-text>{{ t('task.uploadTorrent') }}</n-text>
				</n-flex>
			</n-upload-dragger>
		</n-upload>
		<n-collapse>
			<n-collapse-item :title="t('task.torrentStructure')">
				<n-tree expand-on-click block-line show-line :data="torrentContent" :selectable="false" />
			</n-collapse-item>
		</n-collapse>
	</n-flex>
	<n-flex justify="center">
		<n-button type="primary" size="large" @click="next" style="width: 200px">
			{{ t('task.next') }}
		</n-button>
	</n-flex>
	<div style="height: 20px" />
</template>
<style lang="css" scoped></style>
