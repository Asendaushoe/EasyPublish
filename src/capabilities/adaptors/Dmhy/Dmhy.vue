<script setup lang="ts">
	import { useI18n } from 'vue-i18n';
	import { Client, ResponseType, TaskConstants } from '../../adaptor';
	import { AdaptorConfig } from './dmhy';
	import { computed, onMounted, ref, watch } from 'vue';
	import { SelectOption } from 'naive-ui';
	import { warn } from '@tauri-apps/plugin-log';

	const { t } = useI18n();

	const valid = computed(() => {
		return !!taskConfig.value.adaptorConfigs.dmhy.category;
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
		{ label: t('adaptor.dmhy.animation'), value: '2' },
		{ label: t('adaptor.dmhy.collection'), value: '31' },
		{ label: t('adaptor.dmhy.comic'), value: '3' },
		{ label: t('adaptor.dmhy.cht'), value: '41' },
		{ label: t('adaptor.dmhy.jap'), value: '42' },
		{ label: t('adaptor.dmhy.music'), value: '4' },
		{ label: t('adaptor.dmhy.anisong'), value: '43' },
		{ label: t('adaptor.dmhy.doujin'), value: '44' },
		{ label: t('adaptor.dmhy.pop'), value: '15' },
		{ label: t('adaptor.dmhy.drama'), value: '6' },
		{ label: t('adaptor.dmhy.raw'), value: '7' },
		{ label: t('adaptor.dmhy.game'), value: '9' },
		{ label: t('adaptor.dmhy.videogame'), value: '17' },
		{ label: t('adaptor.dmhy.tvgame'), value: '18' },
		{ label: t('adaptor.dmhy.handheld'), value: '19' },
		{ label: t('adaptor.dmhy.webgame'), value: '20' },
		{ label: t('adaptor.dmhy.goods'), value: '21' },
		{ label: t('adaptor.dmhy.action'), value: '12' },
		{ label: t('adaptor.dmhy.other'), value: '1' },
	];

	const followBangumi = ref(false);

	taskConfig.value.adaptorConfigs.bangumi ??= {};
	watch(
		taskConfig.value.adaptorConfigs.bangumi,
		(bangumi, _pre) => {
			const category = bangumi.category;
			if (followBangumi.value) {
				if (category === '549ef207fe682f7549f1ea90' || category === '549cc9369310bc7d04cddf9f')
					taskConfig.value.adaptorConfigs.dmhy.category = '2';
				else if (category === '54967e14ff43b99e284d0bf7')
					taskConfig.value.adaptorConfigs.dmhy.category = '31';
				else if (category === '549eefebfe682f7549f1ea8c')
					taskConfig.value.adaptorConfigs.dmhy.category = '3';
				else if (category === '549eef6ffe682f7549f1ea8b')
					taskConfig.value.adaptorConfigs.dmhy.category = '4';
				else if (category === '549ff1db30bcfc225bf9e607')
					taskConfig.value.adaptorConfigs.dmhy.category = '6';
				else if (category === '549ef015fe682f7549f1ea8d')
					taskConfig.value.adaptorConfigs.dmhy.category = '9';
				else taskConfig.value.adaptorConfigs.dmhy.category = '1';
			}
		},
		{ deep: true },
	);

	const teamOptions = ref<SelectOption[]>([
		{
			label: t('adaptor.dmhy.personal'),
			value: '0',
		},
	]);

	function initialize() {
		const config: AdaptorConfig = props.adaptorConfig;
		taskConfig.value.adaptorConfigs.dmhy.category ??= config.category;
		taskConfig.value.adaptorConfigs.dmhy.team ??= config.team;
		taskConfig.value.adaptorConfigs.dmhy.poster ??= config.poster;
		taskConfig.value.adaptorConfigs.dmhy.ed2k ??= config.ed2k;
		taskConfig.value.adaptorConfigs.dmhy.disableDownloadSeedFile ??= config.disableDownloadSeedFile;
		taskConfig.value.adaptorConfigs.dmhy.tracker ??= config.tracker;
		taskConfig.value.adaptorConfigs.dmhy.synckey ??= config.synckey;
		followBangumi.value = config.followBangumi;
	}
	initialize();
	onMounted(async () => {
		const client = await Client.create('https://www.dmhy.org', props.cookies);
		if (client) {
			const { status, response } = await client.get('/team/myteam', ResponseType.Text);
			if (status === 200) {
				const doc = new DOMParser().parseFromString(response, 'text/html');
				const rows = doc.querySelectorAll('tbody tr');
				teamOptions.value = Array.from(rows).map(item => {
					const tds = item.querySelectorAll('td');
					return {
						label: tds[1]?.textContent?.trim() ?? '',
						value: tds[0]?.textContent?.trim() ?? '',
					};
				});
				teamOptions.value.push({
					label: t('adaptor.dmhy.personal'),
					value: '0',
				});
			} else {
				await warn('Failed to get team id on Dmhy.');
			}
			await client.dispose();
		}
	});
</script>
<template>
	<n-alert
		v-if="!taskConfig.adaptorConfigs.dmhy.category"
		:title="t('adaptor.dmhy.error')"
		type="error"
	>
		{{ t('adaptor.dmhy.categoryError') }}
	</n-alert>
	<n-form label-width="100" label-align="right" label-placement="left">
		<n-form-item :label="t('adaptor.dmhy.followBangumi')">
			<n-switch v-model:value="followBangumi" :round="false" />
		</n-form-item>
		<n-form-item :label="t('adaptor.dmhy.credential')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.dmhy.team"
				:options="teamOptions"
				style="width: 200px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.dmhy.category')">
			<n-select
				v-model:value="taskConfig.adaptorConfigs.dmhy.category"
				:options="categoryOptions"
				:disabled="followBangumi"
				style="width: 200px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.dmhy.poster')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.dmhy.poster"
				autosize
				style="min-width: 500px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.dmhy.synckey')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.dmhy.synckey"
				autosize
				style="min-width: 800px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.dmhy.tracker')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.dmhy.tracker"
				type="textarea"
				:autosize="{ minRows: 3 }"
				style="max-width: 800px"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.dmhy.ed2k')">
			<n-input
				v-model:value="taskConfig.adaptorConfigs.dmhy.ed2k"
				type="textarea"
				:autosize="{ minRows: 3 }"
			/>
		</n-form-item>
		<n-form-item :label="t('adaptor.dmhy.torrentOption')">
			<n-checkbox v-model:checked="taskConfig.adaptorConfigs.dmhy.disableDownloadSeedFile">
				{{ t('adaptor.dmhy.disableDownload') }}
			</n-checkbox>
		</n-form-item>
	</n-form>
</template>
<style scoped>
	.n-alert {
		margin-bottom: 20px;
		max-width: 500px;
	}
</style>
