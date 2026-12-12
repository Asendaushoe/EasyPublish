import hljs from 'highlight.js/lib/core';
import hljs_html from 'highlight.js/lib/languages/xml';
import hljs_markdown from 'highlight.js/lib/languages/markdown';
import hljs_json from 'highlight.js/lib/languages/json';

hljs.registerLanguage('html', hljs_html);
hljs.registerLanguage('markdown', hljs_markdown);
hljs.registerLanguage('json', hljs_json);
hljs.registerLanguage('bbcode', function (_hljs) {
	return {
		case_insensitive: true,
		contains: [
			{
				className: 'name',
				begin: /\[[^=\s\]]*/,
			},
			{
				className: 'name',
				begin: ']',
			},
			{
				className: 'attribute',
				begin: /(?<==)[^\]\s]*/,
			},
			{
				className: 'attr',
				begin: /(?<=\[[^\]]* )[^\s=\]]*/,
			},
			{
				className: 'string',
				begin: /[=;:8]'?\-?[\)\(3SPDO>@$|/]/,
			},
			{
				className: 'string',
				begin: /:[\w]*:/,
			},
		],
	};
});
hljs.registerLanguage('log', function (_hljs) {
	return {
		contains: [
			{ className: 'log-datetime', begin: /\[\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3}\]/ },
			{ className: 'log-info', begin: /\[INFO\]/ },
			{ className: 'log-debug', begin: /\[DEBUG\]/ },
			{ className: 'log-trace', begin: /\[TRACE\]/ },
			{ className: 'log-warn', begin: /\[WARN\]/ },
			{ className: 'log-error', begin: /\[ERROR\]/ },
			{ className: 'log-fatal', begin: /\[FATAL\]/ },
			{ className: 'log-message', begin: /\[.*?\]/ },
		],
	};
});

export default hljs;
