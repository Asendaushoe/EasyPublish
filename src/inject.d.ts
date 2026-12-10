import type { Ref } from 'vue';

declare global {
	namespace AppFunc {
		type Theme = {
			changeTheme: (changedTheme: boolean) => Promise<void>;
			changeThemeColor: (color: string) => Promise<void>;
			changeLanguage: (language: string) => Promise<void>;
		};
	}
}
