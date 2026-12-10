<script setup lang="ts">
	import { computed, h, onMounted, ref } from 'vue';
	import { useI18n } from 'vue-i18n';
	import { Filter20Regular, DocumentSync20Regular, ArrowUpload20Regular } from '@vicons/fluent';
	import { AdaptorConstants } from '../utils/constants';
	import { DataTableColumn, NButton, SelectOption, useMessage } from 'naive-ui';
	import { openUrl } from '@tauri-apps/plugin-opener';
	import { appConf, userConf, userCred } from '../capabilities/storage';
	import { loadIntroduction } from '../capabilities/fsopt';
	import { RichTextDocument } from '../utils/introConverter';
	import { adaptors, format } from '../capabilities/adaptor';
	import { error } from '@tauri-apps/plugin-log';

	const { t } = useI18n();
	const message = useMessage();

	const credential = ref(userConf.defaultCredential);
	const credentials = ref<SelectOption[]>([]);
	const searchTitle = ref('');
	const activeTab = ref(t('online.composite'));
	const selectedSites = ref<string[]>([]);
	const currentSite = ref('');
	const currentId = ref('');
	const currentFormat = ref('html');
	const currentData = ref<CompositeData>();
	const showUniversalModal = ref(false);
	const showCompositeModal = ref(false);
	const title = ref('');
	const universalContent = ref('');
	const compositeContent = ref({ html: '', markdown: '', bbcode: '' });
	const currentCount = ref(0);
	const totalCount = ref(6);
	const loading = ref(true);

	type CompositeData = {
		title: string;
		list: {
			key: string;
			link: string;
			id: string;
		}[];
	};
	type Data = {
		key: string;
		name: string;
		list: AdaptorConstants.TorrentListItem[] | CompositeData[];
	};
	const data = ref<Data[]>([]);
	const filteredData = computed<Data[]>(() => {
		return data.value.map(item => {
			return {
				key: item.key,
				name: item.name,
				list: item.list.filter(item => item.title.includes(searchTitle.value)) as
					AdaptorConstants.TorrentListItem[] | CompositeData[],
			};
		});
	});

	const universalColumns: DataTableColumn<AdaptorConstants.TorrentListItem>[] = [
		{
			key: 'title',
			title: t('online.title'),
			minWidth: 200,
			fixed: 'left',
		},
		{
			key: 'open',
			title: t('online.open'),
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
							openUrl(row.link);
						},
					},
					{ default: () => t('online.open') },
				);
			},
		},
		{
			key: 'modify',
			title: t('online.modify'),
			align: 'center',
			fixed: 'right',
			width: 100,
			render(row) {
				return h(
					NButton,
					{
						strong: true,
						tertiary: true,
						size: 'small',
						onClick: async () => {
							await getContent(currentSite.value, row.id);
							title.value = row.title;
							currentId.value = row.id;
							showUniversalModal.value = true;
						},
					},
					{ default: () => t('online.modify') },
				);
			},
		},
	];
	const compositeColumns: DataTableColumn<CompositeData>[] = [
		{
			key: 'title',
			title: t('online.title'),
			minWidth: 300,
			fixed: 'left',
		},
		{
			key: 'modify',
			title: t('online.modify'),
			align: 'center',
			fixed: 'right',
			width: 100,
			render(row) {
				return h(
					NButton,
					{
						strong: true,
						tertiary: true,
						size: 'small',
						onClick: async () => {
							title.value = row.title;
							currentData.value = row;
							showCompositeModal.value = true;
						},
					},
					{ default: () => t('online.modify') },
				);
			},
		},
	];

	const activeIntroduction = ref('introductionHtml');
	async function importIntroduction() {
		const result = await loadIntroduction();
		for (const { path, intro } of result) {
			if (path.endsWith('.html')) compositeContent.value.html = intro;
			else if (path.endsWith('.md')) compositeContent.value.markdown = intro;
			else if (path.endsWith('.bbcode')) compositeContent.value.bbcode = intro;
		}
	}
	async function handleIntroduction(e: DragEvent) {
		for (const file of e.dataTransfer?.files ?? []) {
			const intro = await file.text();
			if (file.name.endsWith('.html')) compositeContent.value.html = intro;
			else if (file.name.endsWith('.md')) compositeContent.value.markdown = intro;
			else if (file.name.endsWith('.bbcode')) compositeContent.value.bbcode = intro;
		}
	}
	function syncIntroduction() {
		let intro: RichTextDocument;
		if (activeIntroduction.value === 'introductionHtml')
			intro = new RichTextDocument(compositeContent.value.html, 'html');
		else if (activeIntroduction.value === 'introductionMarkdown')
			intro = new RichTextDocument(compositeContent.value.markdown, 'markdown');
		else intro = new RichTextDocument(compositeContent.value.bbcode, 'bbcode');
		compositeContent.value.html = intro.toHTML();
		compositeContent.value.markdown = intro.toMarkdown();
		compositeContent.value.bbcode = intro.toBBCode();
	}

	async function retrieveList() {
		currentCount.value = 0;
		loading.value = true;
		totalCount.value = Object.keys(adaptors).length;
		const limit = (await appConf.get<number>('torrentLimit'))!;
		await userCred.read();
		data.value = [];
		const compositeList: CompositeData[] = [];
		const composite: Data = { key: 'composite', name: t('online.composite'), list: compositeList };
		data.value.push(composite);
		await Promise.all(
			Object.keys(adaptors).map(async site => {
				const config = await userConf.get(site, credential.value);
				if (!config.enabled) return;
				const cookie = await userCred.loadSiteCookies(site, credential.value);
				const secret = userCred.get(site, credential.value);
				const adaptor = await adaptors[site].create(config.config, cookie, secret);
				try {
					const torrents: AdaptorConstants.TorrentListItem[] = [];
					for (let i = 1; torrents.length < limit; i++) {
						const list = await adaptor.retrieveList(i);
						if (list.length) torrents.push(...list);
						else break;
					}
					if (!torrents.length) return;
					data.value.push({ key: site, name: t(`adaptor.${site}.name`), list: torrents });
					for (const torrent of torrents) {
						const index = compositeList.findIndex(item => item.title === torrent.title);
						if (index === -1)
							compositeList.push({
								title: torrent.title,
								list: [{ key: site, link: torrent.link, id: torrent.id }],
							});
						else compositeList[index].list.push({ key: site, link: torrent.id, id: torrent.id });
					}
				} catch (err) {
					await error(`Failed to retrieve torrent list from ${site}.`);
					await error(format(err));
					message.warning(t('online.listError', { site: t(`adaptor.${site}.name`) }));
				} finally {
					adaptor.dispose();
					currentCount.value++;
				}
			}),
		);
		loading.value = false;
	}
	async function getContent(site: string, id: string) {
		const config = await userConf.get(site, credential.value);
		if (!config.enabled) return;
		const cookie = await userCred.loadSiteCookies(site, credential.value);
		const secret = userCred.get(site, credential.value);
		currentFormat.value = adaptors[site].format;
		const adaptor = await adaptors[site].create(config.config, cookie, secret);
		try {
			const content = await adaptor.retrieveContent(id);
			if (content) universalContent.value = content;
		} catch (err) {
			await error(`Failed to retrieve content from "${site}"."`);
			await error(format(err));
		} finally {
			adaptor.dispose();
		}
	}

	async function update() {
		const config = await userConf.get(currentSite.value, credential.value);
		if (!config.enabled) return;
		const cookie = await userCred.loadSiteCookies(currentSite.value, credential.value);
		const secret = userCred.get(currentSite.value, credential.value);
		const adaptor = await adaptors[currentSite.value].create(config.config, cookie, secret);
		try {
			const result = await adaptor.updateContent(
				currentId.value,
				title.value,
				universalContent.value,
			);
			if (result === AdaptorConstants.UpdateResult.Success)
				message.success(
					t('online.updateSuccess', { site: t(`adaptor.${currentSite.value}.name`) }),
				);
			else if (result === AdaptorConstants.UpdateResult.Forbidden)
				message.warning(t('online.forbbiden', { site: t(`adaptor.${currentSite.value}.name`) }));
			else if (result === AdaptorConstants.UpdateResult.Failed)
				message.warning(t('online.failed', { site: t(`adaptor.${currentSite.value}.name`) }));
			else {
				await error(`Failed to update content for "${credential.value}"."`);
				message.error(t('online.updateError', { site: t(`adaptor.${currentSite.value}.name`) }));
			}
		} catch (err) {
			await error(`Failed to update content for "${credential.value}"."`);
			await error(format(err));
			message.error(t('online.updateError', { site: t(`adaptor.${currentSite.value}.name`) }));
		} finally {
			adaptor.dispose();
		}
		showUniversalModal.value = false;
	}
	async function updateAll() {
		for (const key of selectedSites.value) {
			const config = await userConf.get(key, credential.value);
			if (!config.enabled) return;
			const cookie = await userCred.loadSiteCookies(key, credential.value);
			const secret = userCred.get(key, credential.value);
			const adaptorFormat = adaptors[key].format;
			const adaptor = await adaptors[key].create(config.config, cookie, secret);
			try {
				const result = await adaptor.updateContent(
					currentData.value!.list.find(item => item.key === key)!.id,
					title.value,
					compositeContent.value[adaptorFormat],
				);
				if (result === AdaptorConstants.UpdateResult.Success)
					message.success(t('online.updateSuccess', { site: t(`adaptor.${key}.name`) }));
				else if (result === AdaptorConstants.UpdateResult.Forbidden)
					message.warning(t('online.forbbiden', { site: t(`adaptor.${key}.name`) }));
				else if (result === AdaptorConstants.UpdateResult.Failed)
					message.warning(t('online.failed', { site: t(`adaptor.${key}.name`) }));
				else {
					await error(`Failed to update content for "${key}"."`);
					message.error(t('online.updateError', { site: t(`adaptor.${key}.name`) }));
				}
			} catch (err) {
				await error(`Failed to update content for "${key}"."`);
				await error(format(err));
				message.error(t('online.updateError', { site: t(`adaptor.${key}.name`) }));
			} finally {
				adaptor.dispose();
			}
		}
		showCompositeModal.value = false;
	}

	async function initialize() {
		credentials.value = (await userConf.list()).map(value => {
			return { label: value, value };
		});
	}
	await initialize();
	onMounted(retrieveList);
</script>
<template>
	<n-spin :show="loading" size="large">
		<template #description>
			{{ t('online.loading', { current: currentCount, total: totalCount }) }}
		</template>
		<div style="height: 20px" />
		<n-flex justify="center" style="margin-top: 5%">
			<n-h1 align-text>
				{{ t('online.modifyOnline') }}
			</n-h1>
		</n-flex>
		<n-flex justify="center">
			<span>
				<n-input-group>
					<n-input-group-label>{{ t('online.credential') }}</n-input-group-label>
					<n-select
						v-model:value="credential"
						@update:value="retrieveList"
						:options="credentials"
						style="max-width: 150px"
					/>
				</n-input-group>
			</span>
			<span>
				<n-input-group>
					<n-input-group-label>
						<n-icon><Filter20Regular /></n-icon>
					</n-input-group-label>
					<n-input v-model:value="searchTitle" autosize style="min-width: 300px" />
				</n-input-group>
			</span>
		</n-flex>
		<n-tabs
			v-model:value="activeTab"
			size="large"
			justify-content="center"
			@update:value="(value: string) => (currentSite = data.find(item => item.name === value)!.key)"
		>
			<n-tab-pane v-for="site in filteredData" :name="site.name" display-directive="show">
				<n-data-table
					v-if="site.key === 'composite'"
					:columns="compositeColumns"
					:data="site.list"
				/>
				<n-data-table v-else :columns="universalColumns" :data="site.list" />
			</n-tab-pane>
			<div style="height: 20px" />
		</n-tabs>
	</n-spin>
	<n-modal
		v-model:show="showUniversalModal"
		preset="card"
		:title="t('online.edit')"
		style="max-width: 90%"
	>
		<n-form>
			<n-form-item :label="t('online.title')">
				<n-input v-model:value="title" />
			</n-form-item>
			<n-form-item :label="t('online.introduction')">
				<n-scrollbar x-scrollable>
					<Codemirror
						style="min-height: 150px"
						:lang="currentFormat"
						v-model:code="universalContent"
						:placeholder="t('task.empty')"
					/>
				</n-scrollbar>
			</n-form-item>
		</n-form>
		<n-flex justify="center">
			<n-button @click="update" size="large" type="primary" style="width: 200px">
				{{ t('online.update') }}
			</n-button>
		</n-flex>
	</n-modal>
	<n-modal
		v-model:show="showCompositeModal"
		preset="card"
		:title="t('online.edit')"
		style="max-width: 90%"
	>
		<n-form>
			<n-form-item :label="t('online.title')">
				<n-input v-model:value="title" />
			</n-form-item>
			<n-form-item :label="t('online.edit')">
				<n-card @drop.prevent="handleIntroduction" @dragover.prevent>
					<n-tabs type="line" animated v-model:value="activeIntroduction">
						<n-tab-pane display-directive="show" name="introductionHtml" :tab="t('task.html')">
							<n-scrollbar x-scrollable>
								<Codemirror
									style="min-height: 150px"
									lang="html"
									v-model:code="compositeContent.html"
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
									v-model:code="compositeContent.markdown"
									:placeholder="t('task.empty')"
								/>
							</n-scrollbar>
						</n-tab-pane>
						<n-tab-pane display-directive="show" name="introductionBBCode" :tab="t('task.bbcode')">
							<n-scrollbar x-scrollable style="max-height: 800px">
								<Codemirror
									style="min-height: 150px"
									lang="bbcode"
									v-model:code="compositeContent.bbcode"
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
			<n-form-item :label="t('online.site')">
				<n-checkbox-group v-model:value="selectedSites">
					<n-flex>
						<n-checkbox
							v-for="{ key } in currentData?.list"
							:value="key"
							:label="t(`adaptor.${key}.name`)"
						/>
					</n-flex>
				</n-checkbox-group>
			</n-form-item>
		</n-form>
		<n-flex justify="center">
			<n-button @click="updateAll" size="large" type="primary" style="width: 200px">
				{{ t('online.update') }}
			</n-button>
		</n-flex>
	</n-modal>
</template>
<style lang="css" scoped></style>
