<script setup lang="ts">
	import { h, ref } from 'vue';
	import { useRouter } from 'vue-router';
	import {
		ArrowCircleUpLeft20Regular,
		ChevronCircleLeft20Filled,
		ChannelAdd48Regular,
	} from '@vicons/fluent';
	import { DataTableColumn, NButton } from 'naive-ui';
	import { useI18n } from 'vue-i18n';
	import { TaskConstants } from '../utils/constants';
	import { templateInfo } from '../capabilities/storage';

	//国际化插件
	const { t } = useI18n();

	//路由
	const router = useRouter();

	const templatePublishColumns: DataTableColumn<TaskConstants.TemplateInfo>[] = [
		{
			title: t('home.templateName'),
			key: 'name',
		},
		{
			title: t('home.publish'),
			key: 'publish',
			fixed: 'right',
			align: 'center',
			width: 100,
			render(row) {
				return h(
					NButton,
					{
						strong: true,
						tertiary: true,
						size: 'small',
						onClick: () => {
							router.push({
								name: 'Template',
								params: {
									time: Date.now(),
									template: row.time,
								},
							});
						},
					},
					{ default: () => t('home.publish') },
				);
			},
		},
	];
	const templates = ref<TaskConstants.TemplateInfo[]>([]);

	async function initialize() {
		templates.value = await templateInfo.getTemplatelist();
	}
	await initialize();
</script>

<template>
	<div style="height: 20px" />
	<n-divider title-placement="left">{{ $t('home.quickStart') }}</n-divider>
	<n-flex size="large" justify="space-around">
		<n-button
			secondary
			type="primary"
			@click="router.push({ name: 'NormalEdit', params: { time: Date.now() } })"
		>
			<div style="margin-left: 20px">
				<n-h2>
					<n-text class="card-title" type="primary">
						<n-icon :size="30">
							<ArrowCircleUpLeft20Regular />
						</n-icon>
						<span>{{ $t('home.quickPublish') }}</span>
					</n-text>
				</n-h2>
				{{ t('home.quickPublishDesc') }}
				<div style="height: 20px" />
			</div>
		</n-button>
		<n-button
			secondary
			type="info"
			@click="router.push({ name: 'VCBEdit', params: { time: Date.now() } })"
		>
			<div style="margin-left: 20px">
				<n-h2>
					<n-text class="card-title" type="info">
						<n-icon :size="30">
							<ChevronCircleLeft20Filled />
						</n-icon>
						<span>{{ $t('home.startVCB') }}</span>
					</n-text>
				</n-h2>
				{{ t('home.startVCBDesc') }}
				<div style="height: 20px" />
			</div>
		</n-button>
		<n-button secondary @click="router.push({ name: 'Template', params: { time: Date.now() } })">
			<div style="margin-left: 20px">
				<n-h2>
					<n-text class="card-title">
						<n-icon :size="30">
							<ChannelAdd48Regular />
						</n-icon>
						<span>{{ $t('home.addTemplate') }}</span>
					</n-text>
				</n-h2>
				{{ t('home.addTemplateDesc') }}
				<div style="height: 20px" />
			</div>
		</n-button>
	</n-flex>
	<n-divider title-placement="left">{{ $t('home.templatePublish') }}</n-divider>
	<n-data-table
		:columns="templatePublishColumns"
		:data="templates"
		:pagination="false"
		:bordered="false"
	/>
	<div style="height: 20px" />
</template>

<style scoped>
	.card-title {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.n-card,
	.n-button {
		/* width: 300px; */
		min-width: 300px;
		height: 150px;
		flex: 1;
		display: flex;
		justify-content: flex-start;
	}
</style>
