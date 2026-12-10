<script setup lang="ts">
	import { computed, nextTick, onBeforeUpdate, ref, toValue, useTemplateRef } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { TaskConstants, VCBConstants } from '../../utils/constants';
	import { taskInfo, TaskInfo, userConf, userCred } from '../../capabilities/storage';
	import {
		ArrowUpload20Regular,
		ShareIos20Regular,
		ChevronRight20Regular,
		ImageEdit20Regular,
		WindowDevEdit20Regular,
		Search20Filled,
	} from '@vicons/fluent';
	import { RichTextDocument } from '../../utils/introConverter.ts';
	import { convertPathsToTree, PathItem, TreeNode } from '../../utils/torrentConverter.ts';
	import { loadComparison } from '../../capabilities/fsopt.ts';
	import {
		DataTableColumn,
		FormInst,
		FormItemRule,
		FormRules,
		NPopover,
		NUpload,
		UploadFileInfo,
		useMessage,
	} from 'naive-ui';
	import { invoke } from '@tauri-apps/api/core';
	import { adaptors, ComponentType } from '../../capabilities/adaptor.ts';
	import { useRouter } from 'vue-router';
	import { splitComparison } from '../../utils/universal.ts';
	import {
		generateBlogTitle,
		generateContent,
		generatePost,
		generateTitle,
		searchBlog,
	} from './vcb.ts';
	import { h } from 'vue';

	const { t } = useI18n();
	const router = useRouter();
	const message = useMessage();

	const props = defineProps<{ time: string }>();
	const adaptorRefs = new Map<string, InstanceType<ComponentType> | null>();
	onBeforeUpdate(() => adaptorRefs.clear());

	async function next() {
		if (await validateForm()) {
			taskConfig.value.title = generateTitle(VCBConfig.value);
			taskConfig.value.html = generateContent(VCBConfig.value);
			const text = new RichTextDocument(taskConfig.value.html, 'html');
			taskConfig.value.markdown = text.toMarkdown();
			taskConfig.value.bbcode = text.toBBCode().replaceAll('\n\n\n', '\n\n');
			VCBConfig.value.post = await generatePost(VCBConfig.value, taskConfig.value.credential);
			VCBConfig.value.blogTitle = generateBlogTitle(VCBConfig.value);
			await save();
			taskinfo.stage = TaskConstants.TaskStage.Inspecting;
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
		if (imageFileList.value.length > 0) {
			const file = imageFileList.value[0];
			await TaskInfo.saveFile(taskinfo.time, file.name, file.file!);
			VCBConfig.value.image = file.name;
		} else {
			VCBConfig.value.image = '';
		}
		if (!taskConfig.value.name)
			taskConfig.value.name = taskinfo.name = new Date(taskinfo.time).toISOString();
		await TaskInfo.writeTaskConfig(taskinfo.time, taskConfig.value);
		await TaskInfo.writeVCBConfig(taskinfo.time, VCBConfig.value);
		await taskInfo.setTask(taskinfo.time, taskinfo);
		message.success(t('task.saved'));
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
	const rules = computed<FormRules>(() => {
		return {
			titleEN: {
				required: true,
				message: t('vcb.emptyTitleEN'),
				trigger: 'blur',
			},
			titleCN: {
				level: 'warning',
				required: true,
				message: t('vcb.emptyTitleCN'),
				trigger: 'blur',
			},
			titleJP: {
				level: 'warning',
				required: true,
				message: t('vcb.emptyTitleJP'),
				trigger: 'blur',
			},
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
			torrent: {
				required: true,
				level: 'warning',
				message: t('task.emptyTorrent'),
				validator: validateTorrent,
			},
			adaptorConfig: {
				required: true,
				message: t('task.invalidAdaptorConfig'),
				validator: validateAdaptorConfig,
			},
			poster: {
				required: true,
				message: t('vcb.emptyPoster'),
				trigger: 'blur',
			},
			depth: {
				required: true,
				message: t('vcb.emptyDepth'),
				trigger: 'blur',
			},
			resolution: {
				required: true,
				message: t('vcb.emptyResolution'),
				trigger: 'blur',
			},
			encoding: {
				required: true,
				message: t('vcb.emptyEncoding'),
				trigger: 'blur',
			},
			contentType: {
				required: true,
				message: t('vcb.emptyContentType'),
				trigger: 'blur',
			},
			member: {
				required: true,
				message: t('vcb.memberError'),
				validator: validateMember,
			},
			comment: {
				cn: {
					required: true,
					message: t('vcb.emptyCommentCN'),
					trigger: 'blur',
				},
				en: {
					required: true,
					message: t('vcb.emptyCommentEN'),
					trigger: 'blur',
				},
			},
			rsComment: {
				cn: {
					required: VCBConfig.value.reseed,
					message: t('vcb.emptyRSComment'),
					trigger: 'blur',
				},
				en: {
					required: VCBConfig.value.reseed,
					message: t('vcb.emptyRSComment'),
					trigger: 'blur',
				},
			},
			comparison: {
				required: !VCBConfig.value.reseed,
				message: t('vcb.emptyComparison'),
				validator: validateComparison,
			},
			mediainfo: {
				required: !VCBConfig.value.reseed,
				message: t('vcb.emptyMediainfo'),
				validator: validateMediainfo,
			},
			image: {
				required: !VCBConfig.value.reseed,
				message: t('vcb.emptyImage'),
				trigger: 'blur',
				validator: validateImage,
			},
		};
	});
	function validateTorrent(_rule: FormItemRule, _value: any) {
		return torrentFileList.value.length > 0;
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
	function validateMember(_rule: FormItemRule, _value: any) {
		if (VCBConfig.value.reseed) {
			return VCBConfig.value.member.collate !== '' && VCBConfig.value.member.upload !== '';
		} else {
			return (
				VCBConfig.value.member.collate !== '' &&
				VCBConfig.value.member.upload !== '' &&
				VCBConfig.value.member.script !== '' &&
				VCBConfig.value.member.encode !== ''
			);
		}
	}
	function validateComparison(_rule: FormItemRule, _value: any) {
		return VCBConfig.value.comparison.html !== '';
	}
	function validateMediainfo(_rule: FormItemRule, _value: any) {
		return VCBConfig.value.mediainfo !== '';
	}
	function validateImage(_rule: FormItemRule, _value: any) {
		return imageFileList.value.length > 0;
	}

	const adaptorConfigs = ref<
		{
			key: string;
			title: string;
			config: object;
			cookies: string;
		}[]
	>([]);
	const credentials = ref<{ label: string; value: string }[]>([]);
	const embbedAudio = computed<string>({
		get() {
			return `${VCBConfig.value.embbedAudio.cn}\n${VCBConfig.value.embbedAudio.en}`;
		},
		set(value) {
			const splited = value.split('\n');
			VCBConfig.value.embbedAudio.cn = splited[0] ? splited[0] : '';
			VCBConfig.value.embbedAudio.en = splited[1] ? splited[1] : '';
		},
	});
	const mka = computed<string>({
		get() {
			return `${VCBConfig.value.mka.cn}\n${VCBConfig.value.mka.en}`;
		},
		set(value) {
			const splited = value.split('\n');
			VCBConfig.value.mka.cn = splited[0] ? splited[0] : '';
			VCBConfig.value.mka.en = splited[1] ? splited[1] : '';
		},
	});
	const selectedMka = ref<number[]>([]);
	function updateMka(value: number[]) {
		if (value.length) {
			const values = value.map(item => VCBConstants.mkaValues[item]);
			VCBConfig.value.mka.cn = `外挂 ${values.map(item => item.cn).join(' + ')}。`;
			VCBConfig.value.mka.en = `MKA contains ${values.map(item => item.en).join(' + ')}.`;
		} else {
			VCBConfig.value.mka.cn = '';
			VCBConfig.value.mka.en = '';
		}
	}
	const subTeam = computed<string[]>({
		get() {
			return VCBConfig.value.subteam.map(item => `${item.cn}/${item.en}`);
		},
		set(value) {
			VCBConfig.value.subteam = value
				.filter(item => item.includes('/'))
				.map(item => {
					const splited = item.split('/');
					return { cn: splited[0], en: splited[1] };
				});
		},
	});
	const showComparisonModal = ref(false);
	const showMediainfoModal = ref(false);

	const imageFileList = ref<UploadFileInfo[]>([]);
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
	//加载并处理对比图，拖曳和点击
	async function handleComparison(e: DragEvent) {
		if (e.dataTransfer?.files.length ?? false) {
			if (e.dataTransfer?.files[0].name.endsWith('.txt')) {
				const content = await e.dataTransfer?.files[0].text();
				[
					VCBConfig.value.comparison.html,
					VCBConfig.value.comparison.bbcode,
					VCBConfig.value.comparison.markdown,
				] = splitComparison(content);
			}
		}
	}
	async function importComparison() {
		const content = await loadComparison();
		if (content) {
			[
				VCBConfig.value.comparison.html,
				VCBConfig.value.comparison.bbcode,
				VCBConfig.value.comparison.markdown,
			] = splitComparison(content);
		}
	}

	//搜索主站帖子（RS）
	const blogTitle = ref('');
	const posts = ref<VCBConstants.Post[]>([]);
	const checkedArticle = ref<number[]>([]);
	const blogColumns: DataTableColumn<VCBConstants.Post>[] = [
		{
			type: 'selection',
			multiple: false,
			fixed: 'left',
		},
		{
			title: t('vcb.id'),
			key: 'id',
			width: 100,
		},
		{
			title: t('task.title'),
			key: 'title',
			minWidth: 200,
			render(row) {
				return h(
					NPopover,
					{ delay: 500, trigger: 'hover', style: 'max-width: max(70vw, 500px); max-height: 60vh' },
					{ trigger: () => row.title, default: () => h('div', { innerHTML: row.content }) },
				);
			},
		},
	];
	async function searchPosts() {
		posts.value = await searchBlog(blogTitle.value, taskConfig.value.credential);
	}

	//切换身份时加载各站配置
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
		const vcbConf = await TaskInfo.readVCBConfig(taskinfo.time);
		if (vcbConf) VCBConfig.value = vcbConf;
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
		const imageName = VCBConfig.value.image;
		if (imageName !== '') {
			const file = await TaskInfo.loadFile(taskinfo.time, imageName);
			imageFileList.value.push({
				id: Date.now().toString(),
				name: imageName,
				status: 'pending',
				file,
			});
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
		<n-text>
			{{ t('task.editTaskConfig') }}
		</n-text>
	</n-h1>
	<n-form
		ref="form"
		:model="Object.assign(taskConfig, VCBConfig)"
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
		<n-form-item :label="t('vcb.simplifiedTitleEN')" path="simplifiedTitleEN">
			<n-input
				v-model:value="VCBConfig.simplifiedTitleEN"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				autosize
				style="min-width: min(100%, 500px)"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.titleEN')" path="titleEN">
			<n-input
				v-model:value="VCBConfig.titleEN"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				autosize
				style="min-width: min(100%, 500px)"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.titleCN')" path="titleCN">
			<n-input
				v-model:value="VCBConfig.titleCN"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				autosize
				style="min-width: min(100%, 500px)"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.titleJP')" path="titleJP">
			<n-input
				v-model:value="VCBConfig.titleJP"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				autosize
				style="min-width: min(100%, 500px)"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.poster')" path="poster">
			<n-input v-model:value="VCBConfig.poster" autosize style="min-width: min(100%, 500px)" />
		</n-form-item>
		<n-form-item :label="t('vcb.depth')" path="depth">
			<n-select
				v-model:value="VCBConfig.depth"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				:options="VCBConstants.depthOptions"
				filterable
				tag
				style="width: 150px"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.resolution')" path="resolution">
			<n-select
				v-model:value="VCBConfig.resolution"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				:options="VCBConstants.resolutionOptions"
				filterable
				tag
				style="width: 150px"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.encoding')" path="encoding">
			<n-select
				v-model:value="VCBConfig.encoding"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				:options="VCBConstants.encodingOptions"
				filterable
				tag
				style="width: 150px"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.contentType')" path="contentType">
			<n-select
				v-model:value="VCBConfig.contentType"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				:options="VCBConstants.contentTypeOptions"
				filterable
				tag
				style="width: 150px"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.projectType')" path="projectType">
			<n-flex>
				<n-checkbox
					v-model:checked="VCBConfig.reseed"
					@update:value="taskConfig.title = generateTitle(VCBConfig)"
				>
					{{ t('vcb.reseed') }}
				</n-checkbox>
				<n-checkbox v-model:checked="VCBConfig.nomination">
					{{ t('vcb.nomination') }}
				</n-checkbox>
			</n-flex>
		</n-form-item>
		<n-form-item :label="t('vcb.innerTag')" path="innerTag">
			<n-select
				v-model:value="VCBConfig.tags.inner"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				:options="VCBConstants.tagOptions"
				max-tag-count="responsive"
				filterable
				tag
				multiple
				style="min-width: 200px; max-width: min-content"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.titleTag')" path="titleTag">
			<n-select
				v-model:value="VCBConfig.tags.title"
				@update:value="taskConfig.title = generateTitle(VCBConfig)"
				:options="VCBConstants.tagOptions"
				max-tag-count="responsive"
				filterable
				tag
				multiple
				style="min-width: 200px; max-width: min-content"
			/>
			<template #feedback>
				{{ t('vcb.titleTagAttention') }}
			</template>
		</n-form-item>
		<n-form-item :label="t('vcb.pgs')" path="pgs">
			<n-select
				v-model:value="VCBConfig.pgs"
				:options="VCBConstants.pgsOptions"
				max-tag-count="responsive"
				filterable
				tag
				multiple
				style="min-width: 200px; max-width: min-content"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.embbedAudio')" path="embbedAudio">
			<n-popselect
				width="trigger"
				:options="VCBConstants.embbedAudioOptions"
				@update:value="
					(value: string) => {
						embbedAudio = value;
					}
				"
				trigger="focus"
			>
				<n-input
					type="textarea"
					v-model:value="embbedAudio"
					:autosize="{ minRows: 2, maxRows: 2 }"
					style="min-width: 400px; max-width: fit-content"
				/>
			</n-popselect>
		</n-form-item>
		<n-form-item :label="t('vcb.mka')" path="mka">
			<n-popselect
				width="trigger"
				v-model:value="selectedMka"
				:options="VCBConstants.mkaOptions"
				@update:value="updateMka"
				trigger="focus"
				multiple
			>
				<n-input
					type="textarea"
					v-model:value="mka"
					:autosize="{ minRows: 2, maxRows: 2 }"
					style="min-width: 400px; max-width: fit-content"
				/>
			</n-popselect>
		</n-form-item>
		<n-form-item :label="t('vcb.subTeam')" path="subTeam">
			<n-select
				v-model:value="subTeam"
				:options="VCBConstants.subTeamOptions"
				max-tag-count="responsive"
				filterable
				tag
				multiple
				style="min-width: 200px; max-width: min-content"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.members')" path="members">
			<n-flex>
				<n-form-item :label="t('vcb.script')" label-placement="top">
					<n-input class="member" v-model:value="VCBConfig.member.script" />
				</n-form-item>
				<n-form-item :label="t('vcb.encode')" label-placement="top">
					<n-input class="member" v-model:value="VCBConfig.member.encode" />
				</n-form-item>
				<n-form-item :label="t('vcb.collate')" label-placement="top">
					<n-input class="member" v-model:value="VCBConfig.member.collate" />
				</n-form-item>
				<n-form-item :label="t('vcb.upload')" label-placement="top">
					<n-input class="member" v-model:value="VCBConfig.member.upload" />
				</n-form-item>
			</n-flex>
		</n-form-item>
		<n-form-item :label="t('vcb.provider')" path="provider">
			<n-input
				v-model:value="VCBConfig.provider"
				type="textarea"
				:autosize="{ maxRows: 3 }"
				style="width: min(400px, 100%)"
			/>
		</n-form-item>
		<n-form-item :label="t('vcb.commentCN')" path="comment.cn">
			<n-input v-model:value="VCBConfig.comment.cn" type="textarea" />
		</n-form-item>
		<n-form-item :label="t('vcb.commentEN')" path="comment.en">
			<n-input v-model:value="VCBConfig.comment.en" type="textarea" />
		</n-form-item>
		<n-form-item :label="t('vcb.nonsense')" path="nonsense">
			<n-input v-model:value="VCBConfig.nonsense" type="textarea" />
		</n-form-item>
		<n-form-item v-show="VCBConfig.reseed" :label="t('vcb.rsCommentCN')" path="rsComment.cn">
			<n-input v-model:value="VCBConfig.rsComment.cn" type="textarea" />
		</n-form-item>
		<n-form-item v-show="VCBConfig.reseed" :label="t('vcb.rsCommentEN')" path="rsComment.en">
			<n-input v-model:value="VCBConfig.rsComment.en" type="textarea" />
		</n-form-item>
		<n-form-item v-show="VCBConfig.reseed" :label="t('vcb.rsArticle')" path="rsArticle">
			<n-flex vertical>
				<n-input-group>
					<n-input-group-label>{{ t('vcb.id') }}</n-input-group-label>
					<n-input-number
						v-model:value="VCBConfig.rsID"
						:show-button="false"
						style="width: 120px"
					/>
				</n-input-group>
				<n-collapse>
					<n-collapse-item :title="t('vcb.search')">
						<n-input-group style="margin-bottom: 20px">
							<n-input-group-label>{{ t('vcb.search') }}</n-input-group-label>
							<n-input v-model:value="blogTitle" autosize style="min-width: 200px" />
							<n-button @click="searchPosts">
								<template #icon>
									<n-icon><Search20Filled /></n-icon>
								</template>
							</n-button>
						</n-input-group>
						<n-data-table
							v-model:checked-row-keys="checkedArticle"
							@update:checked-row-keys="
								(keys: number[]) => {
									VCBConfig.rsID = keys[0] ?? -1;
								}
							"
							:columns="blogColumns"
							:data="posts"
							:row-key="(row: VCBConstants.Post) => row.id"
							style="max-width: fit-content"
						/>
					</n-collapse-item>
				</n-collapse>
			</n-flex>
		</n-form-item>
		<n-form-item v-show="VCBConfig.reseed" :label="t('vcb.rsVersion')" path="rsVersion">
			<n-input
				v-model:value="VCBConfig.rsVersion"
				:allow-input="(value: string) => !value || /^\d+$/.test(value)"
				style="width: 150px"
			/>
		</n-form-item>
		<n-form-item v-show="!VCBConfig.reseed" :label="t('vcb.comparison')" path="comparison">
			<n-button text @click="showComparisonModal = true">
				<template #icon>
					<n-icon><ImageEdit20Regular /></n-icon>
				</template>
				{{ t('vcb.editComparison') }}
			</n-button>
			<n-modal
				v-model:show="showComparisonModal"
				preset="card"
				:title="t('vcb.comparison')"
				style="max-width: 90%"
			>
				<n-tabs type="line" animated @drop.prevent="handleComparison" @dragover.prevent>
					<n-tab-pane display-directive="show" name="comparisonHtml" :tab="t('task.html')">
						<n-scrollbar x-scrollable style="max-height: 800px">
							<Codemirror
								style="min-height: 150px"
								lang="html"
								v-model:code="VCBConfig.comparison.html"
								:placeholder="t('task.empty')"
							/>
						</n-scrollbar>
					</n-tab-pane>
					<n-tab-pane display-directive="show" name="comparisonMarkdown" :tab="t('task.markdown')">
						<n-scrollbar x-scrollable style="max-height: 800px">
							<Codemirror
								style="min-height: 150px"
								lang="markdown"
								v-model:code="VCBConfig.comparison.markdown"
								:placeholder="t('task.empty')"
							/>
						</n-scrollbar>
					</n-tab-pane>
					<n-tab-pane display-directive="show" name="comparisonBBCode" :tab="t('task.bbcode')">
						<n-scrollbar x-scrollable style="max-height: 800px">
							<Codemirror
								style="min-height: 150px"
								lang="bbcode"
								v-model:code="VCBConfig.comparison.bbcode"
								:placeholder="t('task.empty')"
							/>
						</n-scrollbar>
					</n-tab-pane>
					<template #suffix>
						<n-tooltip trigger="hover" :delay="1000">
							<template #trigger>
								<n-button quaternary size="small" @click="importComparison">
									<template #icon>
										<n-icon><ArrowUpload20Regular /></n-icon>
									</template>
								</n-button>
							</template>
							{{ t('vcb.importComparison') }}
						</n-tooltip>
					</template>
				</n-tabs>
			</n-modal>
		</n-form-item>
		<n-form-item v-show="!VCBConfig.reseed" :label="t('vcb.mediainfo')" path="mediainfo">
			<n-button text @click="showMediainfoModal = true">
				<template #icon>
					<n-icon><WindowDevEdit20Regular /></n-icon>
				</template>
				{{ t('vcb.editMediainfo') }}
			</n-button>
			<n-modal
				v-model:show="showMediainfoModal"
				preset="card"
				:title="t('vcb.mediainfo')"
				style="max-width: 90%"
			>
				<n-scrollbar x-scrollable style="max-height: 800px">
					<Codemirror
						style="min-height: 150px"
						v-model:code="VCBConfig.mediainfo"
						:placeholder="t('task.empty')"
					/>
				</n-scrollbar>
			</n-modal>
		</n-form-item>
		<n-form-item v-show="!VCBConfig.reseed" :label="t('vcb.imageCredit')" path="imageCredit">
			<n-input v-model:value="VCBConfig.imageCredit" autosize style="min-width: min(150px, 100%)" />
		</n-form-item>
		<n-form-item v-show="!VCBConfig.reseed" :label="t('vcb.imageSource')" path="imageSource">
			<n-input v-model:value="VCBConfig.imageSource" autosize style="min-width: min(400px, 100%)" />
		</n-form-item>
		<n-form-item v-show="!VCBConfig.reseed" :label="t('vcb.image')" path="image">
			<n-upload :max="1" v-model:file-list="imageFileList" accept=".webp" list-type="image-card">
				<n-upload-dragger>{{ t('vcb.uploadImage') }}</n-upload-dragger>
			</n-upload>
		</n-form-item>
		<n-form-item v-show="!VCBConfig.reseed" :label="t('vcb.category')" path="category">
			<n-select
				v-model:value="VCBConfig.category"
				:options="VCBConstants.categoryOptions"
				max-tag-count="responsive"
				filterable
				tag
				multiple
				style="min-width: 200px; max-width: min-content"
			/>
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
<style lang="css" scoped>
	.member {
		width: 150px;
		margin-right: 20px;
	}
</style>
