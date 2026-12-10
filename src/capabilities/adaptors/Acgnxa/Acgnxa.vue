<script setup lang="ts">
	import { useI18n } from 'vue-i18n';
	import { TaskConstants } from '../../adaptor';
	import { AdaptorConfig } from './acgnxa';
	import { computed, ref, watch } from 'vue';

	const { t } = useI18n();

	const valid = computed(() => {
		return !!taskConfig.value.adaptorConfigs.acgnxa.category;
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
		{ label: t('adaptor.acgnxa.animation'), value: '1' },
		{ label: t('adaptor.acgnxa.collection'), value: '2' },
		{ label: t('adaptor.acgnxa.publication'), value: '3' },
		{ label: t('adaptor.acgnxa.cht'), value: '4' },
		{ label: t('adaptor.acgnxa.jap'), value: '5' },
		{ label: t('adaptor.acgnxa.music'), value: '6' },
		{ label: t('adaptor.acgnxa.anisong'), value: '7' },
		{ label: t('adaptor.acgnxa.doujin'), value: '8' },
		{ label: t('adaptor.acgnxa.pop'), value: '9' },
		{ label: t('adaptor.acgnxa.drama'), value: '10' },
		{ label: t('adaptor.acgnxa.raw'), value: '11' },
		{ label: t('adaptor.acgnxa.game'), value: '12' },
		{ label: t('adaptor.acgnxa.videogame'), value: '13' },
		{ label: t('adaptor.acgnxa.tvgame'), value: '14' },
		{ label: t('adaptor.acgnxa.handheld'), value: '15' },
		{ label: t('adaptor.acgnxa.webgame'), value: '16' },
		{ label: t('adaptor.acgnxa.goods'), value: '17' },
		{ label: t('adaptor.acgnxa.action'), value: '18' },
		{ label: t('adaptor.acgnxa.other'), value: '19' },
	];

	const followBangumi = ref(false);
	taskConfig.value.adaptorConfigs.bangumi ??= {};
	watch(
		taskConfig.value.adaptorConfigs.bangumi,
		(bangumi, _pre) => {
			const category = bangumi.category;
			if (followBangumi.value) {
				if (category === '549ef207fe682f7549f1ea90' || category === '549cc9369310bc7d04cddf9f')
					taskConfig.value.adaptorConfigs.acgnxa.category = '1';
				else if (category === '54967e14ff43b99e284d0bf7')
					taskConfig.value.adaptorConfigs.acgnxa.category = '2';
				else if (category === '549eefebfe682f7549f1ea8c')
					taskConfig.value.adaptorConfigs.acgnxa.category = '3';
				else if (category === '549eef6ffe682f7549f1ea8b')
					taskConfig.value.adaptorConfigs.acgnxa.category = '6';
				else if (category === '549ff1db30bcfc225bf9e607')
					taskConfig.value.adaptorConfigs.acgnxa.category = '10';
				else if (category === '549ef015fe682f7549f1ea8d')
					taskConfig.value.adaptorConfigs.acgnxa.category = '12';
				else taskConfig.value.adaptorConfigs.acgnxa.category = '19';
			}
		},
		{ deep: true },
	);

	function initialize() {
		const config: AdaptorConfig = props.adaptorConfig;
		taskConfig.value.adaptorConfigs.acgnxa.category ??= config.category;
		taskConfig.value.adaptorConfigs.acgnxa.ed2k ??= config.ed2k;
		taskConfig.value.adaptorConfigs.acgnxa.synckey ??= config.synckey;
		taskConfig.value.adaptorConfigs.acgnxa.team ??= config.team;
		taskConfig.value.adaptorConfigs.acgnxa.discuss ??= config.discuss;
		taskConfig.value.adaptorConfigs.acgnxa.anonymous ??= config.anonymous;
		followBangumi.value = config.followBangumi;
	}
	initialize();
</script>
<template>
	<n-alert
		v-if="!taskConfig.adaptorConfigs.acgnxa.category"
		:title="t('adaptor.acgnxa.error')"
		type="error"
	>
		{{ t('adaptor.acgnxa.categoryError') }}
	</n-alert>
	<n-form label-width="100" label-align="right" label-placement="left">
		<n-form-item :label="t('adaptor.acgnxa.followBangumi')">
			<n-switch v-model:value="followBangumi" :round="false" />
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxa.category')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.acgnxa.category"
				:options="categoryOptions"
				:disabled="followBangumi"
				style="width: 200px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxa.discuss')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.acgnxa.discuss"
				autosize
				style="min-width: min(100%, 600px)"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxa.synckey')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.acgnxa.synckey"
				autosize
				style="min-width: min(100%, 600px)"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxa.ed2k')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.acgnxa.ed2k"
				type="textarea"
				:autosize="{ minRows: 3 }"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.acgnxa.torrentOptions')">
			<n-flex>
				<n-checkbox v-model:checked="taskConfig.adaptorConfigs.acgnxa.team">
					{{ t('adaptor.acgnxa.team') }}
				</n-checkbox>
				<n-checkbox v-model:checked="taskConfig.adaptorConfigs.acgnxa.anonymous">
					{{ t('adaptor.acgnxa.anonymous') }}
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
