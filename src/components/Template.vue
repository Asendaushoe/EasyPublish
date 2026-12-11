<script setup lang="ts">
	import { computed, onBeforeUpdate, ref, toValue, useTemplateRef } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { TaskConstants } from '../utils/constants';
	import { templateInfo, userConf, userCred } from '../capabilities/storage';
	import { FormInst, FormItemRule, FormRules, useMessage } from 'naive-ui';
	import { loadIntroduction } from '../capabilities/fsopt';
	import { RichTextDocument } from '../utils/introConverter';
	import { adaptors, ComponentType } from '../capabilities/adaptor';
	import { nextTick } from 'vue';

	const { t } = useI18n();
	const message = useMessage();
	const props = defineProps<{ time: string }>();
	const adaptorRefs = new Map<string, InstanceType<ComponentType> | null>();
	onBeforeUpdate(() => adaptorRefs.clear());

	async function save() {
		if (!templateinfo.value.name)
			templateinfo.value.name = new Date(templateinfo.value.time).toISOString();
		for (const { key } of templateinfo.value.regex) {
			if (templateinfo.value.placeholder.findIndex(item => item === key) === -1)
				templateinfo.value.placeholder.push(key);
		}
		await formRef.value?.validate();
		await templateInfo.setTemplate(templateinfo.value.time, templateinfo.value);
		message.success(t('task.saved'));
	}

	const templateinfo = ref<TaskConstants.TemplateInfo>({
		time: Date.now(),
		name: '',
		credential: userConf.defaultCredential,
		placeholder: [],
		regex: [],
		html: '',
		markdown: '',
		bbcode: '',
		title: '',
		nameTemplate: '',
		adaptorConfigs: {},
	});

	const taskConfig = computed<TaskConstants.TaskConfig>({
		get() {
			return {
				title: templateinfo.value.title,
				torrent: '',
				html: templateinfo.value.html,
				markdown: templateinfo.value.markdown,
				bbcode: templateinfo.value.bbcode,
				adaptorConfigs: templateinfo.value.adaptorConfigs,
				time: templateinfo.value.time,
				name: templateinfo.value.name,
				credential: templateinfo.value.credential,
				stage: TaskConstants.TaskStage.Editing,
				type: TaskConstants.TaskType.Template,
				adaptors: {},
			};
		},
		set(value) {
			templateinfo.value.adaptorConfigs = value.adaptorConfigs;
		},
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
		nameTemplate: {
			required: true,
			message: t('template.emptyName'),
			trigger: 'blur',
		},
		title: {
			required: true,
			message: t('task.emptyTitle'),
			trigger: 'blur',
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
		regex: {
			message: t('template.invalidRegex'),
			validator: validateRegex,
		},
	};

	function validateIntroduction(_rule: FormItemRule, _value: any) {
		if (templateinfo.value.html.length > 0) {
			const intro = new RichTextDocument(templateinfo.value.html, 'html');
			if (templateinfo.value.markdown.length === 0)
				templateinfo.value.markdown = intro.toMarkdown();
			if (templateinfo.value.bbcode.length === 0) templateinfo.value.bbcode = intro.toBBCode();
			return true;
		}
		if (templateinfo.value.markdown.length > 0) {
			const intro = new RichTextDocument(templateinfo.value.markdown, 'markdown');
			if (templateinfo.value.html.length === 0) templateinfo.value.html = intro.toHTML();
			if (templateinfo.value.bbcode.length === 0) templateinfo.value.bbcode = intro.toBBCode();
			return true;
		}
		if (templateinfo.value.bbcode.length > 0) {
			const intro = new RichTextDocument(templateinfo.value.bbcode, 'bbcode');
			if (templateinfo.value.markdown.length === 0)
				templateinfo.value.markdown = intro.toMarkdown();
			if (templateinfo.value.html.length === 0) templateinfo.value.html = intro.toHTML();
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
	function validateRegex(_rule: FormItemRule, _value: any) {
		for (const { value } of templateinfo.value.regex) {
			try {
				new RegExp(value);
			} catch {
				return false;
			}
		}
		return true;
	}

	async function getAdaptorConfig() {
		const configs = [];
		for (const adaptor of Object.values(adaptors)) {
			templateinfo.value.adaptorConfigs[adaptor.key] = {};
			const conf = await userConf.get(adaptor.key, templateinfo.value.credential);
			if (!conf.enabled) continue;
			configs.push({
				key: adaptor.key,
				title: t(`adaptor.${adaptor.key}.name`),
				config:
					(await userConf.get(adaptor.key, templateinfo.value.credential)).config ??
					adaptor.defaultConfig,
				cookies: await userCred.loadSiteCookies(adaptor.key, templateinfo.value.credential),
			});
		}
		adaptorConfigs.value = [];
		await nextTick();
		adaptorConfigs.value = configs;
	}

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
	const formRef = useTemplateRef<FormInst>('form');

	async function importIntroduction() {
		const result = await loadIntroduction();
		for (const { path, intro } of result) {
			if (path.endsWith('.html')) templateinfo.value.html = intro;
			else if (path.endsWith('.md')) templateinfo.value.markdown = intro;
			else if (path.endsWith('.bbcode')) templateinfo.value.bbcode = intro;
		}
	}
	async function handleIntroduction(e: DragEvent) {
		for (const file of e.dataTransfer?.files ?? []) {
			const intro = await file.text();
			if (file.name.endsWith('.html')) templateinfo.value.html = intro;
			else if (file.name.endsWith('.md')) templateinfo.value.markdown = intro;
			else if (file.name.endsWith('.bbcode')) templateinfo.value.bbcode = intro;
		}
	}
	function syncIntroduction() {
		let intro: RichTextDocument;
		if (activeIntroduction.value === 'introductionHtml')
			intro = new RichTextDocument(templateinfo.value.html, 'html');
		else if (activeIntroduction.value === 'introductionMarkdown')
			intro = new RichTextDocument(templateinfo.value.markdown, 'markdown');
		else intro = new RichTextDocument(templateinfo.value.bbcode, 'bbcode');
		templateinfo.value.html = intro.toHTML();
		templateinfo.value.markdown = intro.toMarkdown();
		templateinfo.value.bbcode = intro.toBBCode();
	}

	async function initialize() {
		const template = await templateInfo.getTemplate(Number(props.time));
		if (template) templateinfo.value = template;
		credentials.value = (await userConf.list()).map(value => {
			return { label: value, value };
		});
	}

	await getAdaptorConfig();
	await initialize();
</script>
<template>
	<div style="height: 20px" />
	<n-h1 prefix="bar" align-text>
		<n-text>
			{{ t('template.editTemplate') }}
		</n-text>
	</n-h1>
	<n-form
		ref="form"
		:model="templateinfo"
		:rules="rules"
		label-width="auto"
		label-placement="left"
		require-mark-placement="left"
	>
		<n-form-item :label="t('template.credential')" path="credential">
			<n-select
				v-model:value="templateinfo.credential"
				@update:value="getAdaptorConfig"
				:options="credentials"
				style="max-width: 150px"
			/>
		</n-form-item>
		<n-form-item :label="t('template.name')" path="name">
			<n-input v-model:value="templateinfo.name" style="max-width: 500px" />
		</n-form-item>
		<n-form-item :label="t('template.nameTemplate')" path="nameTemplate">
			<n-input v-model:value="templateinfo.nameTemplate" style="max-width: 500px" />
		</n-form-item>
		<n-form-item :label="t('template.placeholder')" path="placeholder">
			<n-dynamic-tags v-model:value="templateinfo.placeholder" type="primary" />
		</n-form-item>
		<n-form-item :label="t('template.match')" path="regex">
			<n-dynamic-input
				v-model:value="templateinfo.regex"
				:key-placeholder="t('template.keyPlaceholder')"
				:value-placeholder="t('template.valuePlaceholder')"
				preset="pair"
				style="max-width: 600px"
			/>
		</n-form-item>
		<n-form-item :label="t('template.title')" path="title">
			<n-input v-model:value="templateinfo.title" autosize style="min-width: min(100%, 1000px)" />
		</n-form-item>
		<n-form-item :label="t('template.introduction')" path="introduction">
			<n-card @drop.prevent="handleIntroduction" @dragover.prevent>
				<n-tabs type="line" animated v-model:value="activeIntroduction">
					<n-tab-pane display-directive="show" name="introductionHtml" :tab="t('task.html')">
						<n-scrollbar x-scrollable style="max-height: 800px">
							<Codemirror
								style="min-height: 150px"
								lang="html"
								v-model:code="templateinfo.html"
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
								v-model:code="templateinfo.markdown"
								:placeholder="t('task.empty')"
							/>
						</n-scrollbar>
					</n-tab-pane>
					<n-tab-pane display-directive="show" name="introductionBBCode" :tab="t('task.bbcode')">
						<n-scrollbar x-scrollable style="max-height: 800px">
							<Codemirror
								style="min-height: 150px"
								lang="bbcode"
								v-model:code="templateinfo.bbcode"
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
			{{ t('template.save') }}
		</n-button>
	</n-flex>
	<div style="height: 20px" />
</template>
<style lang="css" scoped></style>
