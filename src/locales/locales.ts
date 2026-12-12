import { createI18n } from 'vue-i18n';

import message_en from './en-US';
import message_zh from './zh-CN';

//多语言
const i18n = createI18n({
	locale: 'zhCN',
	legacy: false,
	fallbackLocale: 'enUS',
	messages: {
		enUS: message_en,
		zhCN: message_zh,
	},
});

export default i18n;
