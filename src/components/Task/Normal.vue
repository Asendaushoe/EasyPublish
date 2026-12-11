<script setup lang="ts">
	import { nextTick, onBeforeUpdate, ref, toValue, useTemplateRef } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { TaskConstants } from '../../utils/constants';
	import { taskInfo, TaskInfo, userConf, userCred } from '../../capabilities/storage';
	import {
		ArrowUpload20Regular,
		DocumentSync20Regular,
		ShareIos20Regular,
		ChevronRight20Regular,
	} from '@vicons/fluent';
	import { RichTextDocument } from '../../utils/introConverter.ts';
	import { convertPathsToTree, PathItem, TreeNode } from '../../utils/torrentConverter.ts';
	import { loadIntroduction } from '../../capabilities/fsopt.ts';
	import { FormInst, FormItemRule, FormRules, NUpload, UploadFileInfo, useMessage } from 'naive-ui';
	import { invoke } from '@tauri-apps/api/core';
	import { adaptors, ComponentType } from '../../capabilities/adaptor.ts';
	import { useRouter } from 'vue-router';

	const { t } = useI18n();
	const router = useRouter();
	const message = useMessage();

	const props = defineProps<{ time: string }>();
	const adaptorRefs = new Map<string, InstanceType<ComponentType> | null>();
	onBeforeUpdate(() => adaptorRefs.clear());

	async function next() {
		await save();
		if (await validateForm()) {
			taskinfo.stage = TaskConstants.TaskStage.Publishing;
			await taskInfo.setTask(Number(props.time), taskinfo);
			router.push({
				name: 'Inspect',
				params: { time: taskinfo.time },
			});
		}
	}
	async function save() {
		if (torrentFileList.value.length > 0) {
			const file = torrentFileList.value[0];
			await TaskInfo.saveFile(taskinfo.time, file.name, file.file!);
			taskConfig.value.torrent = file.name;
		} else {
			taskConfig.value.torrent = '';
		}
		if (!taskConfig.value.name)
			taskConfig.value.name = taskinfo.name = new Date(taskinfo.time).toISOString();
		await TaskInfo.writeTaskConfig(taskinfo.time, taskConfig.value);
		await taskInfo.setTask(taskinfo.time, taskinfo);
		message.success(t('task.saved'));
	}

	let taskinfo: TaskConstants.TaskInfo = {
		time: 0,
		name: '',
		credential: userConf.defaultCredential,
		stage: TaskConstants.TaskStage.Editing,
		type: TaskConstants.TaskType.Normal,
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
	const rules: FormRules = {
		credential: {
			required: true,
			message: t('task.emptyCredential'),
			trigger: 'blur',
		},
		name: {
			level: 'warning',
			required: true,
			message: t('task.emptyName'),
			trigger: 'blur',
		},
		title: {
			required: true,
			message: t('task.emptyTitle'),
			trigger: 'blur',
		},
		torrent: {
			required: true,
			message: t('task.emptyTorrent'),
			validator: validateTorrent,
		},
		introduction: {
			required: true,
			message: t('task.emptyIntroduction'),
			validator: validateIntroduction,
		},
		adaptorConfig: {
			required: true,
			message: t('task.invalidAdaptorConfig'),
			validator: validateAdaptorConfig,
		},
	};
	function validateTorrent(_rule: FormItemRule, _value: any) {
		return torrentFileList.value.length > 0;
	}
	function validateIntroduction(_rule: FormItemRule, _value: any) {
		if (taskConfig.value.html.length > 0) {
			const intro = new RichTextDocument(taskConfig.value.html, 'html');
			if (taskConfig.value.markdown.length === 0) taskConfig.value.markdown = intro.toMarkdown();
			if (taskConfig.value.bbcode.length === 0) taskConfig.value.bbcode = intro.toBBCode();
			return true;
		}
		if (taskConfig.value.markdown.length > 0) {
			const intro = new RichTextDocument(taskConfig.value.markdown, 'markdown');
			if (taskConfig.value.html.length === 0) taskConfig.value.html = intro.toHTML();
			if (taskConfig.value.bbcode.length === 0) taskConfig.value.bbcode = intro.toBBCode();
			return true;
		}
		if (taskConfig.value.bbcode.length > 0) {
			const intro = new RichTextDocument(taskConfig.value.bbcode, 'bbcode');
			if (taskConfig.value.markdown.length === 0) taskConfig.value.markdown = intro.toMarkdown();
			if (taskConfig.value.html.length === 0) taskConfig.value.html = intro.toHTML();
			return true;
		}
		return false;
	}
	function validateAdaptorConfig(_rule: FormItemRule, _value: any) {
		for (const [_key, component] of adaptorRefs) {
			if (component) {
				const valid = toValue(component.valid);
				if (valid === false) return false;
			}
		}
		return true;
	}
	const formRef = useTemplateRef<FormInst>('form');
	async function validateForm() {
		try {
			await formRef.value?.validate();
			return true;
		} catch (_err) {
			message.error(t('task.invalidForm'));
			return false;
		}
	}

	const torrentFileList = ref<UploadFileInfo[]>([]);
	const torrentContent = ref<TreeNode[]>([]);
	const credentials = ref<{ label: string; value: string }[]>([]);
	const activeIntroduction = ref('introductionHtml');
	const adaptorConfigs = ref<
		{
			key: string;
			title: string;
			config: object;
			cookies: string;
		}[]
	>([]);

	async function getAdaptorConfig() {
		taskinfo.credential = taskConfig.value.credential;
		const configs = [];
		for (const adaptor of Object.values(adaptors)) {
			taskConfig.value.adaptorConfigs[adaptor.key] = {};
			const conf = await userConf.get(adaptor.key, taskConfig.value.credential);
			if (!conf.enabled) continue;
			configs.push({
				key: adaptor.key,
				title: t(`adaptor.${adaptor.key}.name`),
				config:
					(await userConf.get(adaptor.key, taskConfig.value.credential)).config ??
					adaptor.defaultConfig,
				cookies: await userCred.loadSiteCookies(adaptor.key, taskConfig.value.credential),
			});
		}
		adaptorConfigs.value = [];
		await nextTick();
		adaptorConfigs.value = configs;
	}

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
	async function importIntroduction() {
		const result = await loadIntroduction();
		for (const { path, intro } of result) {
			if (path.endsWith('.html')) taskConfig.value.html = intro;
			else if (path.endsWith('.md')) taskConfig.value.markdown = intro;
			else if (path.endsWith('.bbcode')) taskConfig.value.bbcode = intro;
		}
	}
	async function handleIntroduction(e: DragEvent) {
		for (const file of e.dataTransfer?.files ?? []) {
			const intro = await file.text();
			if (file.name.endsWith('.html')) taskConfig.value.html = intro;
			else if (file.name.endsWith('.md')) taskConfig.value.markdown = intro;
			else if (file.name.endsWith('.bbcode')) taskConfig.value.bbcode = intro;
		}
	}
	function syncIntroduction() {
		let intro: RichTextDocument;
		if (activeIntroduction.value === 'introductionHtml')
			intro = new RichTextDocument(taskConfig.value.html, 'html');
		else if (activeIntroduction.value === 'introductionMarkdown')
			intro = new RichTextDocument(taskConfig.value.markdown, 'markdown');
		else intro = new RichTextDocument(taskConfig.value.bbcode, 'bbcode');
		taskConfig.value.html = intro.toHTML();
		taskConfig.value.markdown = intro.toMarkdown();
		taskConfig.value.bbcode = intro.toBBCode();
	}

	async function initialize() {
		credentials.value = (await userConf.list()).map(value => {
			return { label: value, value };
		});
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
	await getAdaptorConfig();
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
	<n-form
		ref="form"
		:model="taskConfig"
		:rules="rules"
		label-width="auto"
		label-placement="left"
		require-mark-placement="left"
	>
		<n-form-item :label="t('task.credential')" path="credential">
			<n-select
				v-model:value="taskConfig.credential"
				@update:value="getAdaptorConfig"
				:options="credentials"
				style="max-width: 150px"
			/>
		</n-form-item>
		<n-form-item :label="t('task.name')" path="name">
			<n-input
				v-model:value="taskConfig.name"
				@update:value="taskinfo.name = taskConfig.name"
				style="max-width: 500px"
			/>
		</n-form-item>
		<n-form-item :label="t('task.title')" path="title">
			<n-input v-model:value="taskConfig.title" autosize style="min-width: min(100%, 1000px)" />
		</n-form-item>
		<n-form-item :label="t('task.torrent')" path="torrent">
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
						<n-tree
							expand-on-click
							block-line
							show-line
							:data="torrentContent"
							:selectable="false"
						/>
					</n-collapse-item>
				</n-collapse>
			</n-flex>
		</n-form-item>
		<n-form-item :label="t('task.introduction')" path="introduction">
			<n-card @drop.prevent="handleIntroduction" @dragover.prevent>
				<n-tabs type="line" animated v-model:value="activeIntroduction">
					<n-tab-pane display-directive="show" name="introductionHtml" :tab="t('task.html')">
						<n-scrollbar x-scrollable style="max-height: 800px">
							<Codemirror
								style="min-height: 150px"
								lang="html"
								v-model:code="taskConfig.html"
								:placeholder="t('task.empty')"
							/>
						</n-scrollbar>
					</n-tab-pane>
					<n-tab-pane
						display-directive="show"
						name="introductionMarkdown"
						:tab="t('task.markdown')"
					>
						<n-scrollbar x-scrollable style="max-height: 800px">
							<Codemirror
								style="min-height: 150px"
								lang="markdown"
								v-model:code="taskConfig.markdown"
								:placeholder="t('task.empty')"
							/>
						</n-scrollbar>
					</n-tab-pane>
					<n-tab-pane display-directive="show" name="introductionBBCode" :tab="t('task.bbcode')">
						<n-scrollbar x-scrollable style="max-height: 800px">
							<Codemirror
								style="min-height: 150px"
								lang="bbcode"
								v-model:code="taskConfig.bbcode"
								:placeholder="t('task.empty')"
							/>
						</n-scrollbar>
					</n-tab-pane>
					<template #suffix>
						<n-button-group size="small">
							<n-tooltip trigger="hover" :delay="1000">
								<template #trigger>
									<n-button quaternary @click="syncIntroduction">
										<template #icon>
											<n-icon><DocumentSync20Regular /></n-icon>
										</template>
									</n-button>
								</template>
								{{ t('task.syncIntroduction') }}
							</n-tooltip>
							<n-tooltip trigger="hover" :delay="1000">
								<template #trigger>
									<n-button quaternary @click="importIntroduction">
										<template #icon>
											<n-icon><ArrowUpload20Regular /></n-icon>
										</template>
									</n-button>
								</template>
								{{ t('task.importIntroduction') }}
							</n-tooltip>
						</n-button-group>
					</template>
				</n-tabs>
			</n-card>
		</n-form-item>
		<n-form-item :label="t('task.adaptorConfig')" path="adaptorConfig">
			<n-card>
				<n-tabs :default-value="adaptorConfigs[0]?.title">
					<n-tab-pane
						v-for="config in adaptorConfigs"
						:name="config.title"
						display-directive="show"
						style="margin-top: 10px"
					>
						<component
							:ref="el => adaptorRefs.set(config.key, el as InstanceType<ComponentType> | null)"
							:is="adaptors[config.key].component"
							:task-config="taskConfig"
							:adaptor-config="config.config"
							:cookies="config.cookies"
						/>
					</n-tab-pane>
				</n-tabs>
			</n-card>
		</n-form-item>
	</n-form>
	<n-flex justify="center">
		<n-button @click="save" size="large" style="width: 200px">
			{{ t('task.save') }}
		</n-button>
		<n-button type="primary" size="large" @click="next" style="width: 200px">
			{{ t('task.next') }}
		</n-button>
	</n-flex>
	<div style="height: 20px" />
</template>
<style lang="css" scoped></style>
