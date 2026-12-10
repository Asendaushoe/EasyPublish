<script setup lang="ts">
	import { DataTableColumn, NButton, NTag } from 'naive-ui';
	import { useI18n } from 'vue-i18n';
	import { TaskConstants } from '../utils/constants';
	import { h, ref } from 'vue';
	import { useRouter } from 'vue-router';
	import { templateInfo } from '../capabilities/storage';

	const { t } = useI18n();
	const router = useRouter();

	const templatesColumns: DataTableColumn<TaskConstants.TemplateInfo>[] = [
		{
			key: 'name',
			title: t('template.name'),
			fixed: 'left',
			minWidth: 100,
		},
		{
			key: 'credential',
			title: t('template.credential'),
			align: 'center',
			minWidth: 120,
			render(row) {
				return h(NTag, { bordered: false, type: 'primary' }, { default: () => row.credential });
			},
		},
		{
			title: t('template.publish'),
			key: 'view',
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
								name: 'TemplateEdit',
								params: {
									time: Date.now(),
									template: row.time,
								},
							});
						},
					},
					{ default: () => t('template.publish') },
				);
			},
		},
		{
			title: t('template.edit'),
			key: 'view',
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
									time: row.time,
								},
							});
						},
					},
					{ default: () => t('template.edit') },
				);
			},
		},
		{
			title: t('template.remove'),
			key: 'remove',
			align: 'center',
			width: 100,
			render(row) {
				return h(
					NButton,
					{
						strong: true,
						tertiary: true,
						type: 'error',
						size: 'small',
						onClick: async () => {
							await templateInfo.removeTemplate(row.time);
							templateData.value = await templateInfo.getTemplatelist();
						},
					},
					{ default: () => t('tasks.remove') },
				);
			},
		},
	];
	const templateData = ref<TaskConstants.TemplateInfo[]>([]);

	async function initialize() {
		templateData.value = await templateInfo.getTemplatelist();
	}
	await initialize();
</script>
<template>
	<div style="height: 20px" />
	<n-h1 prefix="bar" align-text>
		{{ t('template.templateManagement') }}
	</n-h1>
	<n-data-table
		:bordered="false"
		:columns="templatesColumns"
		:data="templateData"
		style="margin-bottom: 20px"
	/>
	<div style="height: 20px" />
</template>
<style lang="css" scoped></style>
