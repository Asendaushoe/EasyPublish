<!-- 二次封装codemirror -->

<script setup lang="ts">
	import { appConf } from '../capabilities/storage';
	import { Codemirror } from 'vue-codemirror';
	import { Extension } from '@codemirror/state';

	const { lang = 'text', placeholder = 'Empty' } = defineProps<{
		lang?: string;
		placeholder?: string;
	}>();
	defineEmits(['blur']);
	const extensions: Extension[] = [];
	const code = defineModel<string>('code');
	async function initialize() {
		if (lang === 'json') extensions.push((await import('@codemirror/lang-json')).json());
		else if (lang === 'html') extensions.push((await import('@codemirror/lang-html')).html());
		else if (lang === 'bbcode') extensions.push((await import('./codemirror')).bbcodeLanguage);
		else if (lang === 'markdown')
			extensions.push((await import('@codemirror/lang-markdown')).markdown({ addKeymap: false }));
		const darkTheme = await appConf.get<boolean>('theme');
		if (darkTheme) extensions.push((await import('@uiw/codemirror-theme-vscode')).vscodeDark);
		else extensions.push((await import('@uiw/codemirror-theme-vscode')).vscodeLight);
	}
	await initialize();
</script>
<template>
	<Codemirror
		v-model="code"
		:placeholder="placeholder"
		:extensions="extensions"
		@blur="$emit('blur')"
	/>
</template>
<style scoped>
	:deep(.cm-editor) {
		font-family: v-mono, SFMono-Regular, Menlo, Consolas, Courier, monospace !important;
		font-size: 14px;
	}

	:deep(.cm-scroller) {
		font-family: inherit;
	}
</style>
