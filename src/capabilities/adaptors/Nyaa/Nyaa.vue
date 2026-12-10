<script setup lang="ts">
	import { computed } from 'vue';
	import { TaskConstants } from '../../adaptor';
	import { AdaptorConfig } from './nyaa';
	import { useI18n } from 'vue-i18n';

	const { t } = useI18n();

	const valid = computed(() => {
		return !!taskConfig.value.adaptorConfigs.nyaa.category;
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

	const categoryOptions = [
		{ label: 'Anime - Anime Music Video', value: '1_1' },
		{ label: 'Anime - English-translated', value: '1_2' },
		{ label: 'Anime - Non-English-translated', value: '1_3' },
		{ label: 'Anime - Raw', value: '1_4' },
		{ label: 'Audio - Lossless', value: '2_1' },
		{ label: 'Audio - Lossy', value: '2_2' },
		{ label: 'Literature - English-translated', value: '3_1' },
		{ label: 'Literature - Non-English-translated', value: '3_2' },
		{ label: 'Literature - Raw', value: '3_3' },
		{ label: 'Live Action - English-translated', value: '4_1' },
		{ label: 'Live Action - Idol/Promotional Video', value: '4_2' },
		{ label: 'Live Action - Non-English-translated', value: '4_3' },
		{ label: 'Live Action - Raw', value: '4_4' },
		{ label: 'Pictures - Graphics', value: '5_1' },
		{ label: 'Pictures - Photos', value: '5_2' },
		{ label: 'Software - Applications', value: '6_1' },
		{ label: 'Software - Games', value: '6_2' },
	];

	function initialize() {
		const config: AdaptorConfig = props.adaptorConfig;
		taskConfig.value.adaptorConfigs.nyaa.information ??= config.information;
		taskConfig.value.adaptorConfigs.nyaa.anonymous ??= config.anonymous;
		taskConfig.value.adaptorConfigs.nyaa.hidden ??= config.hidden;
		taskConfig.value.adaptorConfigs.nyaa.remake ??= config.remake;
		taskConfig.value.adaptorConfigs.nyaa.complete ??= config.complete;
	}
	initialize();
</script>
<template>
	<n-alert
		v-if="!taskConfig.adaptorConfigs.nyaa.category"
		:title="t('adaptor.nyaa.error')"
		type="error"
	>
		{{ t('adaptor.nyaa.categoryError') }}
	</n-alert>
	<n-form label-width="auto" label-align="right" label-placement="left">
		<n-form-item :label="t('adaptor.nyaa.category')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.nyaa.category"
				:options="categoryOptions"
				style="width: 300px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.nyaa.information')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.nyaa.information"
				autosize
				style="min-width: min(100%, 600px)"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.nyaa.flags')">
			<n-flex>
				<n-checkbox v-model:checked="taskConfig.adaptorConfigs.nyaa.anonymous">
					{{ t('adaptor.nyaa.anonymous') }}
				</n-checkbox>
				<n-checkbox v-model:checked="taskConfig.adaptorConfigs.nyaa.hidden">
					{{ t('adaptor.nyaa.hidden') }}
				</n-checkbox>
				<n-checkbox v-model:checked="taskConfig.adaptorConfigs.nyaa.remake">
					{{ t('adaptor.nyaa.remake') }}
				</n-checkbox>
				<n-checkbox v-model:checked="taskConfig.adaptorConfigs.nyaa.complete">
					{{ t('adaptor.nyaa.complete') }}
				</n-checkbox>
			</n-flex>
		</n-form-item>
	</n-form>
</template>
<style scoped>
	.n-checkbox {
		margin-right: 10px;
	}
	.n-alert {
		margin-bottom: 20px;
		max-width: 500px;
	}
</style>
