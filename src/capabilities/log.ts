/* 处理应用保存的数据，包括日志内容和任务相关 */

import { info, error, debug, warn } from '@tauri-apps/plugin-log';
import { exists, readTextFileLines, BaseDirectory } from '@tauri-apps/plugin-fs';
import { TimeConverter } from '../utils/timeConverter';
import { format } from '../utils/universal';

export class ApplicationLog {
	private logLines: Array<string> = [];

	static LogExistsException = class LogExistsException extends Error {
		constructor() {
			super('Log file not found.');
			this.name = 'LogExistsException';
		}
	};

	constructor(private logIterator: AsyncIterableIterator<string>) {}

	static async create() {
		try {
			await debug('Loading logs.');
			if (await exists('EasyPublish.log', { baseDir: BaseDirectory.AppLog })) {
				await debug('Log file exists.');
				let logIterator = await readTextFileLines('EasyPublish.log', {
					baseDir: BaseDirectory.AppLog,
				});
				await info('Log file loaded.');
				return new ApplicationLog(logIterator);
			} else {
				throw new this.LogExistsException();
			}
		} catch (err) {
			if (err instanceof ApplicationLog.LogExistsException) await warn('Log file not found.');
			else await error(format(err));
			throw err;
		}
	}

	public async readLog() {
		try {
			this.logLines = [];
			await debug('Reading logs.');
			do {
				const { value: line, done } = await this.logIterator.next();
				if (done) break;
				else this.logLines.push(line);
			} while (true);
			await debug('Logs updated.');
			return this.logLines;
		} catch (err) {
			await error(format(err));
			return [];
		}
	}

	public async filterLog(levels: string[], timestamp?: number) {
		try {
			let dateStr = '';
			let logStr = '';
			if (timestamp) dateStr = `[${new TimeConverter(timestamp).getDate()} `;
			this.logLines.forEach((line, index, lines) => {
				let filtered = false,
					matched = false;
				if (dateStr.length > 0) filtered = true;
				if (line.includes(dateStr)) {
					if (levels.length > 0) {
						filtered = true;
						levels.forEach(level => {
							if (line.includes(`[${level}]`)) {
								matched = true;
							}
						});
					} else {
						matched = true;
					}
				}
				if (matched) {
					logStr += `${line}\n`;
					if (filtered) {
						index++;
						while (lines[index] && lines[index].startsWith('    ')) {
							logStr += `${lines[index]}\n`;
							index++;
						}
					}
				}
			});
			return logStr;
		} catch (err) {
			await error(format(err));
			return '';
		}
	}
}
