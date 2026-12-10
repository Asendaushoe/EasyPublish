<script setup lang="ts">
	import { useI18n } from 'vue-i18n';
	import {
		ChevronLeft20Regular,
		ChevronRight20Regular,
		ShareIos20Regular,
		TextEditStyle20Filled,
		ArrowDownload20Regular,
	} from '@vicons/fluent';
	import { TaskConstants } from '../../utils/constants';
	import { taskInfo, TaskInfo, userConf } from '../../capabilities/storage';
	import { ref } from 'vue';
	import { UploadFileInfo, useMessage } from 'naive-ui';
	import { convertPathsToTree, PathItem, TreeNode } from '../../utils/torrentConverter';
	import { invoke } from '@tauri-apps/api/core';
	import MarkdownIt from 'markdown-it';
	import bbobHTML from '@bbob/html';
	import presetHTML5 from '@bbob/preset-html5';
	import { useRouter } from 'vue-router';
	import { saveIntroduction } from '../../capabilities/fsopt';

	const { t } = useI18n();
	const message = useMessage();
	const router = useRouter();
	const md = new MarkdownIt();
	const props = defineProps<{ time: string }>();

	async function next() {
		taskinfo.stage = TaskConstants.TaskStage.Publishing;
		await taskInfo.setTask(Number(props.time), taskinfo);
		router.push({ name: 'Publish', params: { time: props.time } });
	}
	async function back() {
		taskinfo.stage = TaskConstants.TaskStage.Editing;
		await taskInfo.setTask(Number(props.time), taskinfo);
		router.push({ name: 'Edit', params: { time: props.time } });
	}
	async function save() {
		if (torrentFileList.value.length > 0) {
			const file = torrentFileList.value[0];
			await TaskInfo.saveFile(taskinfo.time, file.name, file.file!);
			taskConfig.value.torrent = file.name;
		} else {
			taskConfig.value.torrent = '';
		}
		await TaskInfo.writeTaskConfig(taskinfo.time, taskConfig.value);
		await taskInfo.setTask(taskinfo.time, taskinfo);
		message.success(t('task.saved'));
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
	const editingTitle = ref(false);
	const preview = ref(true);

	const torrentFileList = ref<UploadFileInfo[]>([]);
	const torrentContent = ref<TreeNode[]>([]);
	//解析种子结构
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
		}
	}

	const activeIntroduction = ref('introductionHtml');
	async function saveIntro() {
		if (activeIntroduction.value === 'introductionHtml')
			saveIntroduction(taskinfo.name, taskConfig.value.html, '.html');
		else if (activeIntroduction.value === 'introductionMarkdown')
			saveIntroduction(taskinfo.name, taskConfig.value.markdown, '.md');
		else if (activeIntroduction.value === 'introductionBBCode')
			saveIntroduction(taskinfo.name, taskConfig.value.bbcode, '.bbcode');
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
			{{ t('task.inspect') }}
		</n-text>
	</n-h1>
	<n-h2>
		<n-flex :wrap="false">
			<n-text v-show="!editingTitle">{{ taskConfig.title }}</n-text>
			<n-button v-show="!editingTitle" text @click="editingTitle = true">
				<template #icon>
					<n-icon :size="22"><TextEditStyle20Filled /></n-icon>
				</template>
			</n-button>
			<n-input
				v-show="editingTitle"
				v-model:value="taskConfig.title"
				show-count
				size="large"
				maxlength="128"
				@blur="editingTitle = false"
			/>
		</n-flex>
	</n-h2>
	<n-h2>
		<n-text>{{ t('task.introduction') }}</n-text>
	</n-h2>
	<n-card>
		<n-tabs v-model:value="activeIntroduction" animated>
			<n-tab-pane display-directive="show" name="introductionHtml" :tab="t('task.html')">
				<div v-show="!preview">
					<n-scrollbar x-scrollable>
						<Codemirror
							style="min-height: 150px"
							lang="html"
							v-model:code="taskConfig.html"
							:placeholder="t('task.empty')"
						/>
					</n-scrollbar>
				</div>
				<div v-show="preview" v-html="taskConfig.html" />
			</n-tab-pane>
			<n-tab-pane display-directive="show" name="introductionMarkdown" :tab="t('task.markdown')">
				<div v-show="!preview">
					<n-scrollbar x-scrollable>
						<Codemirror
							style="min-height: 150px"
							lang="markdown"
							v-model:code="taskConfig.markdown"
							:placeholder="t('task.empty')"
						/>
					</n-scrollbar>
				</div>
				<div v-show="preview" v-html="md.render(taskConfig.markdown)" />
			</n-tab-pane>
			<n-tab-pane display-directive="show" name="introductionBBCode" :tab="t('task.bbcode')">
				<div v-show="!preview">
					<n-scrollbar x-scrollable>
						<Codemirror
							style="min-height: 150px"
							lang="bbcode"
							v-model:code="taskConfig.bbcode"
							:placeholder="t('task.empty')"
						/>
					</n-scrollbar>
				</div>
				<div
					v-show="preview"
					v-html="bbobHTML(taskConfig.bbcode, presetHTML5())"
					style="white-space: pre-line"
				/>
			</n-tab-pane>
			<template #suffix>
				<n-tooltip trigger="hover" :delay="1000">
					<template #trigger>
						<n-button tertiary size="small" @click="saveIntro" style="margin-right: 20px">
							<template #icon>
								<n-icon><ArrowDownload20Regular /></n-icon>
							</template>
						</n-button>
					</template>
					{{ t('task.saveIntroduction') }}
				</n-tooltip>
				<n-radio-group v-model:value="preview" size="small">
					<n-radio-button :label="t('task.source')" :value="false" />
					<n-radio-button :label="t('task.preview')" :value="true" />
				</n-radio-group>
			</template>
		</n-tabs>
	</n-card>
	<n-h2>
		<n-text>{{ t('task.torrent') }}</n-text>
	</n-h2>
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
	<n-flex justify="center" style="margin-top: 20px">
		<n-button @click="back" size="large" style="width: 200px">
			{{ t('task.back') }}
		</n-button>
		<n-button type="primary" ghost size="large" @click="save" style="width: 200px">
			{{ t('task.save') }}
		</n-button>
		<n-button type="primary" size="large" @click="next" style="width: 200px">
			{{ t('task.next') }}
		</n-button>
	</n-flex>
	<div style="height: 20px" />
</template>
<style lang="css" scoped></style>
