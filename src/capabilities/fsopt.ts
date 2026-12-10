/* 处理文件系统相关操作 */

import {
	writeTextFile,
	readTextFile,
	readDir,
	readFile,
	writeFile,
	mkdir,
} from '@tauri-apps/plugin-fs';
import { save, open } from '@tauri-apps/plugin-dialog';
import { info, error, debug } from '@tauri-apps/plugin-log';
import { format } from '../utils/universal';
import { type as getOS } from '@tauri-apps/plugin-os';
import JSZip from 'jszip';

import { TimeConverter } from '../utils/timeConverter';
import { TaskConstants } from './adaptor';
import { BaseDirectory, join } from '@tauri-apps/api/path';

const mobile = getOS() === 'android';

export async function saveLogToFile(content: string) {
	try {
		await debug('Saving logs.');
		const name = `EasyPublish2_${new TimeConverter(Date.now()).getDate()}.log`;
		await debug('Opening save file dialog.');
		const path = await save({
			defaultPath: name,
			filters: [
				{
					name: 'Log File',
					extensions: ['log'],
				},
			],
		});
		if (path) {
			await debug(`Path selected: "${path}".`);
			await writeTextFile(path, content);
			await info(`Logs saved to "${path}".`);
			return true;
		} else {
			await debug('No path selected.');
			return false;
		}
	} catch (err) {
		await error(format(err));
	}
}
export async function saveCookiesToFile(content: string, credential: string) {
	try {
		await debug(`Saving cookies for "${credential}"`);
		const name = `EasyPublish2_${credential}.json`;
		await debug('Opening save file dialog.');
		const path = await save({
			defaultPath: name,
			filters: [
				{
					name: 'Cookies JSON',
					extensions: ['json'],
				},
			],
		});
		if (path) {
			await debug(`Path selected: "${path}".`);
			await writeTextFile(path, content);
			await info(`Cookies for "${credential}" saved to "${path}".`);
			return true;
		} else {
			await debug('No path selected.');
			return false;
		}
	} catch (err) {
		await error(format(err));
		return false;
	}
}
export async function loadCookiesFromFile(credential: string) {
	try {
		await debug(`Loading cookies for "${credential}"`);
		const name = `EasyPublish2_${credential}.json`;
		await debug('Opening open file dialog.');
		const path = await open({
			defaultPath: name,
			filters: mobile
				? undefined
				: [
						{
							name: 'Cookies JSON',
							extensions: ['json'],
						},
					],
		});
		if (path) {
			await debug(`Path selected: "${path}".`);
			const cookie = await readTextFile(path);
			await info(`Cookies for "${credential}" loaded from "${path}".`);
			return cookie;
		} else {
			await debug('No path selected.');
		}
	} catch (err) {
		await error(format(err));
	}
}

export async function loadIntroduction() {
	try {
		await debug(`Loading introduction.`);
		await debug('Opening open file dialog.');
		const paths = await open({
			filters: mobile
				? undefined
				: [
						{
							name: 'Torrent Indroduction',
							extensions: ['html', 'md', 'bbcode'],
						},
					],
			multiple: true,
		});
		const result = [];
		if (paths) {
			for (const path of paths) {
				await debug(`Path selected: "${path}".`);
				const intro = await readTextFile(path);
				await debug(`Introduction loaded from "${path}".`);
				result.push({ path, intro });
			}
		} else {
			await debug('No path selected.');
		}
		return result;
	} catch (err) {
		await error(format(err));
		return [];
	}
}

export async function loadComparison() {
	try {
		await debug(`Loading comparison.`);
		await debug('Opening open file dialog.');
		const path = await open({
			filters: [
				{
					name: 'Comparison',
					extensions: ['txt'],
				},
			],
		});
		if (path) {
			await debug(`Path selected: "${path}".`);
			const content = await readTextFile(path);
			await info(`"url.txt" loaded from "${path}".`);
			return content;
		} else {
			await debug('No path selected.');
		}
	} catch (err) {
		await error(format(err));
	}
}

export async function saveIntroduction(name: string, content: string, ext: string) {
	try {
		await debug('Saving introduction.');
		await debug('Opening save file dialog.');
		const path = await save({
			defaultPath: name,
			filters: [
				{
					name: 'Introduction File',
					extensions: [ext],
				},
			],
		});
		if (path) {
			await debug(`Path selected: "${path}".`);
			await writeTextFile(path, content);
			await info(`Introduction saved to "${path}".`);
			return true;
		} else {
			await debug('No path selected.');
			return false;
		}
	} catch (err) {
		await error('Error saving introduction.');
		await error(format(err));
	}
}

export async function exportTask(taskinfo: TaskConstants.TaskInfo) {
	try {
		await debug(`Exporting task "${taskinfo.name}"`);
		await debug('Opening save file dialog.');
		const path = await save({
			defaultPath: `${taskinfo.name}.zip`,
			filters: [
				{
					name: 'Task Zip',
					extensions: ['zip'],
				},
			],
		});
		if (path) {
			await debug(`Path selected: "${path}".`);
			const zip = new JSZip();
			zip.file('info.json', JSON.stringify(taskinfo));
			const dir = zip.folder('config');
			const basePath = await join('tasks', taskinfo.time.toString());
			const files = await readDir(basePath, { baseDir: BaseDirectory.AppData });
			for (const file of files) {
				const content = await readFile(await join(basePath, file.name), {
					baseDir: BaseDirectory.AppData,
				});
				dir?.file(file.name, content);
			}
			await writeFile(path, await zip.generateAsync({ type: 'uint8array' }));
			await info(`Task saved to "${path}".`);
		} else {
			await debug('No path selected.');
		}
	} catch (err) {
		await error('Error exporting task.');
		await error(format(err));
	}
}

export async function importTask() {
	try {
		await debug(`Importing task.`);
		await debug('Opening open file dialog.');
		const path = await open({
			filters: [
				{
					name: 'Task Zip',
					extensions: ['zip'],
				},
			],
		});
		if (path) {
			await debug(`Path selected: "${path}".`);
			const zip = await JSZip.loadAsync(await readFile(path));
			const taskinfo: TaskConstants.TaskInfo = JSON.parse(
				await zip.file('info.json')!.async('string'),
			);
			const basePath = await join('tasks', taskinfo.time.toString());
			await mkdir(basePath, { baseDir: BaseDirectory.AppData });
			const dir = zip.folder('config');
			dir?.forEach(async (_path, file) => {
				const splited = file.name.split('/');
				await writeFile(
					await join(basePath, splited[splited.length - 1]),
					await file.async('uint8array'),
					{ baseDir: BaseDirectory.AppData },
				);
			});
			await info(`Task imported from "${path}".`);
			return taskinfo;
		} else {
			await debug('No path selected.');
		}
	} catch (err) {
		await error(format(err));
	}
}
