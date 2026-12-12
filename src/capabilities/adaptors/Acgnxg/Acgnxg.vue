<script setup lang="ts">
	import { useI18n } from 'vue-i18n';
	import { TaskConstants } from '../../adaptor';
	import { AdaptorConfig } from './acgnxg';
	import { computed, ref, watch } from 'vue';

	const { t } = useI18n();

	const valid = computed(() => {
		return !!taskConfig.value.adaptorConfigs.acgnxg.category;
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
		{ label: 'Anime - A.E.T', value: '2' },
		{ label: 'Anime - A.Raw', value: '3' },
		{ label: 'Anime - A.N.E.T', value: '4' },
		{ label: 'Anime - A.M.V', value: '5' },
		{ label: 'Audio - Lossless', value: '7' },
		{ label: 'Audio - Lossy', value: '8' },
		{ label: 'Literature - L.E.T', value: '10' },
		{ label: 'Literature - L.Raw', value: '11' },
		{ label: 'Literature - L.N.E.T', value: '12' },
		{ label: 'Live Action - L.A.E.T', value: '14' },
		{ label: 'Live Action - L.A.Raw', value: '15' },
		{ label: 'Live Action - L.A.N.E.T', value: '16' },
		{ label: 'Live Action - Idol/PV', value: '17' },
		{ label: 'Software - Applications', value: '19' },
		{ label: 'Software - Games', value: '20' },
		{ label: 'Pictures - Photos', value: '22' },
		{ label: 'Pictures - Graphics', value: '23' },
		{ label: 'Other', value: '25' },
	];

	const followNyaa = ref(false);
	taskConfig.value.adaptorConfigs.nyaa ??= {};
	watch(
		taskConfig.value.adaptorConfigs.nyaa,
		(nyaa, _pre) => {
			const category = nyaa.category;
			if (followNyaa.value) {
				if (category === '1_2') taskConfig.value.adaptorConfigs.acgnxg.category = '2';
				else if (category === '1_4') taskConfig.value.adaptorConfigs.acgnxg.category = '3';
				else if (category === '1_3') taskConfig.value.adaptorConfigs.acgnxg.category = '4';
				else if (category === '1_1') taskConfig.value.adaptorConfigs.acgnxg.category = '5';
				else if (category === '2_1') taskConfig.value.adaptorConfigs.acgnxg.category = '7';
				else if (category === '2_2') taskConfig.value.adaptorConfigs.acgnxg.category = '8';
				else if (category === '3_1') taskConfig.value.adaptorConfigs.acgnxg.category = '10';
				else if (category === '3_3') taskConfig.value.adaptorConfigs.acgnxg.category = '11';
				else if (category === '3_2') taskConfig.value.adaptorConfigs.acgnxg.category = '12';
				else if (category === '4_1') taskConfig.value.adaptorConfigs.acgnxg.category = '14';
				else if (category === '4_4') taskConfig.value.adaptorConfigs.acgnxg.category = '15';
				else if (category === '4_3') taskConfig.value.adaptorConfigs.acgnxg.category = '16';
				else if (category === '4_2') taskConfig.value.adaptorConfigs.acgnxg.category = '17';
				else if (category === '6_1') taskConfig.value.adaptorConfigs.acgnxg.category = '19';
				else if (category === '6_2') taskConfig.value.adaptorConfigs.acgnxg.category = '20';
				else if (category === '5_2') taskConfig.value.adaptorConfigs.acgnxg.category = '22';
				else if (category === '5_1') taskConfig.value.adaptorConfigs.acgnxg.category = '23';
				else taskConfig.value.adaptorConfigs.acgnxg.category = '25';
			}
		},
		{ deep: true },
	);

	function initialize() {
		const config: AdaptorConfig = props.adaptorConfig;
		taskConfig.value.adaptorConfigs.acgnxg.category ??= config.category;
		taskConfig.value.adaptorConfigs.acgnxg.ed2k ??= config.ed2k;
		taskConfig.value.adaptorConfigs.acgnxg.synckey ??= config.synckey;
		taskConfig.value.adaptorConfigs.acgnxg.team ??= config.team;
		taskConfig.value.adaptorConfigs.acgnxg.discuss ??= config.discuss;
		taskConfig.value.adaptorConfigs.acgnxg.anonymous ??= config.anonymous;
		followNyaa.value = config.followNyaa;
	}
	initialize();
</script>
<template>
	<n-alert
		v-if="!taskConfig.adaptorConfigs.acgnxg.category"
		:title="t('adaptor.acgnxg.error')"
		type="error"
	>
		{{ t('adaptor.acgnxg.categoryError') }}
	</n-alert>
	<n-form label-width="100" label-align="right" label-placement="left">
		<n-form-item :label="t('adaptor.acgnxg.followNyaa')">
			<n-switch v-model:value="followNyaa" :round="false" />
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxg.category')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.acgnxg.category"
				:options="categoryOptions"
				:disabled="followNyaa"
				style="width: 200px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxg.discuss')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.acgnxg.discuss"
				autosize
				style="min-width: min(100%, 600px)"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxg.synckey')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.acgnxg.synckey"
				autosize
				style="min-width: min(100%, 600px)"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxg.ed2k')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.acgnxg.ed2k"
				type="textarea"
				:autosize="{ minRows: 3 }"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxg.torrentOptions')">
			<n-flex>
				<n-checkbox v-model:checked="taskConfig.adaptorConfigs.acgnxg.team">
					{{ t('adaptor.acgnxg.team') }}
				</n-checkbox>
				<n-checkbox v-model:checked="taskConfig.adaptorConfigs.acgnxg.anonymous">
					{{ t('adaptor.acgnxg.anonymous') }}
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
