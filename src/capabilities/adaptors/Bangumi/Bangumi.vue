<script setup lang="ts">
	import { computed, onMounted, onUnmounted, ref } from 'vue';
	import { Client, ResponseType, TaskConstants } from '../../adaptor';
	import { AdaptorConfig } from './bangumi';
	import { SelectOption } from 'naive-ui';
	import { debug, warn } from '@tauri-apps/plugin-log';
	import { useI18n } from 'vue-i18n';

	const { t } = useI18n();

	const valid = computed(() => {
		return (
			taskConfig.value.title.length <= 128 && !!taskConfig.value.adaptorConfigs.bangumi.category
		);
	});

	const taskConfig = defineModel<TaskConstants.TaskConfig>('taskConfig', {
		required: true,
	});

	const props = withDefaults(
		defineProps<{
			adaptorConfig: any;
			cookies: string;
		}>(),
		{},
	);

	defineExpose({ valid });

	const titleOptions = ref<SelectOption[]>([]);
	const searchOptions = ref<SelectOption[]>([]);
	const teamOptions = ref<SelectOption[]>([]);

	const tagOptions = computed<SelectOption[]>(() => {
		return titleOptions.value.concat(searchOptions.value);
	});

	//搜索萌番组标签
	async function searchTitleTag() {
		await debug('Searching tags on Bangumi.');
		const { status, response } = await client?.post(
			'/api/tag/suggest',
			{ jsonObject: { query: taskConfig.value.title } },
			ResponseType.Json,
		);
		if (status !== 200) {
			await warn(`Failed to search Bangumi tags: ${status}.`);
			return;
		} else {
			titleOptions.value = [];
			titleOptions.value = (response as any[])
				.filter(item => item.type !== 'misc')
				.map(item => {
					return {
						label: item.name,
						value: item._id,
					};
				});
		}
	}
	async function handleSearch(query: string) {
		await debug('Searching tags on Bangumi.');
		const { status, response } = await client?.post(
			'/api/tag/search',
			{ jsonObject: { name: query, multi: true, keywords: true } },
			ResponseType.Json,
		);
		if (status !== 200) {
			await warn(`Failed to search Bangumi tags: ${status}.`);
			return;
		} else if (response.success === true && response.found === true) {
			searchOptions.value = [];
			searchOptions.value = (response.tag as any[])
				.filter(item => item.type !== 'misc')
				.map(item => {
					return {
						label: item.name,
						value: item._id,
					};
				});
		}
	}
	function saveOptions() {
		taskConfig.value.adaptorConfigs.bangumi.options = tagOptions.value;
	}

	const categoryOptions = [
		{
			label: t('adaptor.bangumi.collection'),
			value: '54967e14ff43b99e284d0bf7',
		},
		{
			label: t('adaptor.bangumi.movie'),
			value: '549cc9369310bc7d04cddf9f',
		},
		{
			label: t('adaptor.bangumi.animation'),
			value: '549ef207fe682f7549f1ea90',
		},
		{
			label: t('adaptor.bangumi.other'),
			value: '549ef250fe682f7549f1ea91',
		},
		{
			label: t('adaptor.bangumi.music'),
			value: '549eef6ffe682f7549f1ea8b',
		},
		{
			label: t('adaptor.bangumi.game'),
			value: '549ef015fe682f7549f1ea8d',
		},
		{
			label: t('adaptor.bangumi.action'),
			value: '549ff1db30bcfc225bf9e607',
		},
		{
			label: t('adaptor.bangumi.comic'),
			value: '549eefebfe682f7549f1ea8c',
		},
	];

	let client: Client;

	function initialize() {
		const config: AdaptorConfig = props.adaptorConfig;
		taskConfig.value.adaptorConfigs.bangumi.credential ??= config.team;
		taskConfig.value.adaptorConfigs.bangumi.sync ??= config.sync;
		taskConfig.value.adaptorConfigs.bangumi.btskey ??= config.btskey;
		taskConfig.value.adaptorConfigs.bangumi.category ??= config.category;
		taskConfig.value.adaptorConfigs.bangumi.tags ??= [];
		if (taskConfig.value.adaptorConfigs.bangumi.options) {
			titleOptions.value = taskConfig.value.adaptorConfigs.bangumi.options;
		}
	}
	initialize();
	onMounted(async () => {
		let c = await Client.create('https://bangumi.moe', props.cookies);
		if (c) client = c;
		const { status, response } = await client?.get('/api/team/myteam', ResponseType.Json);
		if (status !== 200) {
			await warn(`Failed to get teams of Bangumi: ${status}.`);
			return;
		} else {
			for (const item of response) {
				teamOptions.value.push({
					label: item.name,
					value: item._id,
				});
			}
		}
	});
	onUnmounted(() => {
		client?.dispose();
	});
</script>
<template>
	<n-alert v-if="taskConfig.title.length > 128" :title="t('adaptor.bangumi.error')" type="error">
		{{ t('adaptor.bangumi.lengthError') }}
	</n-alert>
	<n-alert
		v-if="!taskConfig.adaptorConfigs.bangumi.category"
		:title="t('adaptor.bangumi.error')"
		type="error"
	>
		{{ t('adaptor.bangumi.categoryError') }}
	</n-alert>
	<n-form label-width="100" label-align="right" label-placement="left">
		<n-form-item :label="t('adaptor.bangumi.credential')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.bangumi.credential"
				:options="teamOptions"
				clearable
				style="width: 200px"
			/>

			<template #feedback>
				{{ t('adaptor.bangumi.emptyCredential') }}
			</template>
		</n-form-item>
		<n-form-item :label="t('adaptor.bangumi.category')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.bangumi.category"
				:options="categoryOptions"
				style="width: 200px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.bangumi.btnsync')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.bangumi.btskey"
				autosize
				style="min-width: min(100%, 600px)"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.bangumi.tag')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.bangumi.tags"
				:options="tagOptions"
				:round="false"
				multiple
				clearable
				remote
				filterable
				@search="handleSearch"
				@focus="searchTitleTag"
				@update:value="saveOptions"
				style="max-width: 1000px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.bangumi.sync')">
			<n-switch v-model:value="taskConfig.adaptorConfigs.bangumi.sync" :round="false" />
		</n-form-item>
	</n-form>
</template>
<style scoped>
	.n-alert {
		margin-bottom: 20px;
		max-width: 500px;
	}
</style>
