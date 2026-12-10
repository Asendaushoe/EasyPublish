<script setup lang="ts">
	import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
	import { Client, ResponseType, TaskConstants } from '../../adaptor';
	import { AdaptorConfig } from './acgrip';
	import { useI18n } from 'vue-i18n';
	import { debug, warn } from '@tauri-apps/plugin-log';

	const { t } = useI18n();

	const valid = computed(() => {
		return !!taskConfig.value.adaptorConfigs.acgrip.category;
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

	const followBangumi = ref(true);

	taskConfig.value.adaptorConfigs.bangumi ??= {};
	watch(
		taskConfig.value.adaptorConfigs.bangumi,
		(bangumi, _pre) => {
			const category = bangumi.category;
			if (followBangumi.value) {
				if (category === '549ef207fe682f7549f1ea90')
					taskConfig.value.adaptorConfigs.acgrip.category = '1';
				else if (category === '549ff1db30bcfc225bf9e607')
					taskConfig.value.adaptorConfigs.acgrip.category = '2';
				else if (category === '549eef6ffe682f7549f1ea8b')
					taskConfig.value.adaptorConfigs.acgrip.category = '4';
				else if (category === '54967e14ff43b99e284d0bf7')
					taskConfig.value.adaptorConfigs.acgrip.category = '5';
				else taskConfig.value.adaptorConfigs.acgrip.category = '9';
			}
		},
		{ deep: true },
	);

	const timestamp = ref(Date.now());

	const categoryOptions = [
		{
			label: t('adaptor.acgrip.animation'),
			value: '1',
		},
		{
			label: t('adaptor.acgrip.drama'),
			value: '2',
		},
		{
			label: t('adaptor.acgrip.action'),
			value: '3',
		},
		{
			label: t('adaptor.acgrip.music'),
			value: '4',
		},
		{
			label: t('adaptor.acgrip.collection'),
			value: '5',
		},
		{
			label: t('adaptor.acgrip.other'),
			value: '9',
		},
	];

	const seriesOptions = ref([{ label: '其它', value: '0' }]);
	async function searchSeries() {
		await debug('Searching series id on Acgrip.');
		const { status, response } = await client?.get(
			`/ajax/get_series?year=${new Date(timestamp.value).getFullYear()}`,
			ResponseType.Json,
		);
		if (status !== 200) {
			await warn('Failed to search series on Acgrip.');
		} else {
			seriesOptions.value = [];
			seriesOptions.value = (response as any[]).map(item => {
				return { label: item.name, value: item.id };
			});
		}
	}

	let client: Client;

	function initialize() {
		const config: AdaptorConfig = props.adaptorConfig;
		taskConfig.value.adaptorConfigs.acgrip.category ??= config.category;
		taskConfig.value.adaptorConfigs.acgrip.postAsTeam ??= config.postAsTeam;
		taskConfig.value.adaptorConfigs.acgrip.series ??= config.series;
		followBangumi.value = config.followBangumi;
	}
	initialize();
	onMounted(async () => {
		let c = await Client.create('https://acg.rip', props.cookies);
		if (c) client = c;
		await searchSeries();
	});
	onUnmounted(() => client?.dispose());
</script>
<template>
	<n-alert
		v-if="!taskConfig.adaptorConfigs.acgrip.category"
		:title="t('adaptor.acgrip.error')"
		type="error"
	>
		{{ t('adaptor.acgrip.categoryError') }}
	</n-alert>
	<n-form label-width="100" label-align="right" label-placement="left">
		<n-form-item :label="t('adaptor.acgrip.followBangumi')">
			<n-switch v-model:value="followBangumi" :round="false" />
		</n-form-item>
		<n-form-item :label="t('adaptor.acgrip.postAsTeam')">
			<n-switch v-model:value="taskConfig.adaptorConfigs.acgrip.postAsTeam" :round="false" />
		</n-form-item>
		<n-form-item :label="t('adaptor.acgrip.category')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.acgrip.category"
				:options="categoryOptions"
				:disabled="followBangumi"
				style="width: 150px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgrip.series')">
			<n-date-picker
				v-model:value="timestamp"
				type="year"
				@update:value="searchSeries"
				style="width: 120px"
			/>
			<n-select
				v-model:value="taskConfig.adaptorConfigs.acgrip.series"
				:options="seriesOptions"
				style="max-width: 500px; margin-left: 5px"
			/>
		</n-form-item>
	</n-form>
</template>
<style scoped>
	.n-alert {
		margin-bottom: 20px;
		max-width: 500px;
	}
</style>
