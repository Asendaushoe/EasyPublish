import { error, info, warn } from '@tauri-apps/plugin-log';
import { Client, networkConfig, ResponseType } from '../../capabilities/network';
import { TaskInfo, userCred } from '../../capabilities/storage';
import { VCBConstants } from '../../utils/constants';
import { format } from '../../utils/universal';
import { invoke } from '@tauri-apps/api/core';
import { globalMessage } from '../../capabilities/validation';

export function generateTitle(config: VCBConstants.VCBConfig): string {
	const teams = config.subteam.map(item => item.cn);
	teams.push('VCB-Studio');
	const team = `[${teams.join('&')}]`;
	const tags = (config.tags.title.length ? config.tags.title : config.tags.inner).join(' + ');
	let reseed = '';
	if (config.reseed) {
		reseed = 'Reseed ';
		if (config.rsVersion.trim()) {
			reseed += `v${config.rsVersion} `;
		}
	}
	const tag = `[${tags ? tags + ' ' : ''}${reseed}Fin]`;
	const validLength = 128 - team.length - tag.length - 2;
	const titles = [];
	if (config.titleCN) titles.push(config.titleCN);
	if (config.simplifiedTitleEN) titles.push(config.simplifiedTitleEN);
	else titles.push(config.titleEN);
	if (config.titleJP) titles.push(config.titleJP);
	let length = titles.reduce((sum, s) => sum + s.length + 3, -3);
	if (length > validLength) {
		titles.pop();
		length = titles.reduce((sum, s) => sum + s.length + 3, -3);
		if (length > validLength) titles.pop();
	}
	const title = titles.join(' / ');
	return `${team} ${title} ${config.depth} ${config.resolution} ${config.encoding} ${config.contentType} ${tag}`;
}

export function generateContent(config: VCBConstants.VCBConfig): string {
	const content: string[] = [];
	const p1: string[] = [];
	p1.push(`<img src=${config.poster} />`);
	{
		const tags = config.tags.inner.join(' + ');
		let reseed = '';
		if (config.reseed) {
			reseed = 'Reseed';
			if (config.rsVersion.trim()) {
				reseed += ` v${config.rsVersion}`;
			}
		}
		const tag = `${tags ? tags + ' ' : ''}${reseed}`;
		if (config.titleCN.length + config.titleEN.length + config.titleEN.length > 100) {
			const content: string[] = [];
			if (config.titleCN) content.push(`${config.titleCN} ${tag} ${config.contentType}`);
			if (config.titleEN) content.push(`${config.titleEN} ${tag} ${config.contentType}`);
			if (config.titleJP) content.push(`${config.titleJP} ${tag} ${config.contentType}`);
			p1.push(content.join('<br />\n'));
		} else {
			const titles = [];
			if (config.titleCN) titles.push(config.titleCN);
			titles.push(config.titleEN);
			if (config.titleJP) titles.push(config.titleJP);
			p1.push(`${titles.join(' / ')} ${tag} ${config.contentType}`);
		}
	}
	{
		const content = [];
		if (config.pgs.length) {
			content.push(`内封原盘 ${config.pgs.join(' + ')} 字幕。`);
			content.push(`Embedded official ${config.pgs.join(' + ')} PGS.`);
		}
		let audio = '';
		if (config.embbedAudio.cn) audio += config.embbedAudio.cn;
		if (config.mka.cn) audio += config.mka.cn;
		if (audio) content.push(audio);
		audio = '';
		if (config.embbedAudio.en) audio += config.embbedAudio.en;
		if (config.mka.en) audio += config.mka.en;
		if (audio) content.push(audio);
		if (content.length > 0) p1.push(content.join('<br />\n'));
	}
	{
		if (config.nomination)
			p1.push(
				'本番由 <strong>组员提名</strong>，应要求制作。感谢他们为 VCB-Studio 发展做出的无私奉献。<br />\nThis project was <strong>nominated by our members</strong> and produced upon request. Thanks to them for their selfless dedication to the development of VCB-Studio.',
			);
	}
	{
		if (config.subteam.length) {
			const cn = `这个项目与 ${config.subteam.map(item => `<strong>${item.cn}</strong>`).join('&')} 合作，感谢他们精心制作的字幕。`;
			const en = `This project is in collaboration with ${config.subteam.map(item => `<strong>${item.en}</strong>`).join('&')}. Thanks to them for crafting Chinese subtitles.`;
			p1.push(`${cn}<br />\n${en}`);
		}
	}
	{
		const p = /(?<=[A-Za-z0-9_])(?=\p{Script=Han})|(?<=\p{Script=Han})(?=[A-Za-z0-9_])/gu;
		const cn = config.comment.cn.trim().replace(p, ' ').replaceAll('\n', '<br />\n');
		const en = config.comment.en.trim().replaceAll('\n', '<br />\n');
		p1.push(`${cn}<br />\n${en}`);
	}
	{
		if (config.nonsense) p1.push(config.nonsense.trim().replaceAll('\n', '<br />\n'));
	}
	content.push(`<p>\n${p1.map(item => item + '<br />\n<br />\n\n').join('')}</p>`);
	if (config.reseed) {
		const cn = config.rsComment.cn.trim().replaceAll('\n', '<br />\n');
		const en = config.rsComment.en.trim().replaceAll('\n', '<br />\n');
		content.push(`<p>\n重发修正：<br />\n${cn}<br />\n${en}<br />\n<br />\n\n\n</p>`);
	}
	const p2: string[] = [];
	{
		const content: string[] = [];
		if (config.member.script) content.push(`总监 / Script: ${config.member.script}`);
		if (config.member.encode) content.push(`压制 / Encode: ${config.member.encode}`);
		if (config.member.collate)
			content.push(`整理 / Collate: ${config.member.collate.split(',')[0]}`);
		if (config.member.upload) content.push(`发布 / Upload: ${config.member.upload.split(',')[0]}`);
		content.push('分流 / Seed: VCB-Studio CDN 分流成员');
		p2.push(
			`感谢所有参与制作者 / Thanks to our participating members:<br />\n${content.join('<br />\n')}`,
		);
	}
	{
		if (config.provider) {
			p2.push(
				`感谢所有资源提供者 / Thanks to all resource providers:<br />\n${config.provider.trim().replaceAll('\n', '<br />\n')}`,
			);
		}
	}
	content.push(`<p>\n${p2.map(item => item + '<br />\n<br />\n\n').join('')}</p>`);
	if (config.reseed)
		content.push(`<p>
            本次发布来自 VCB-Studio 旧作重发计划。我们会不定期重发过去发布过的合集，或为补充做种，或为修正制作错漏，或为整合系列合集。<br />
            This is a release of VCB-Studio Reseed Project. We would re-upload previous torrents from time to time, to resurrect old torrents with few seeders, to correct errors/omissions, or to batch separate releases that belong to a same series. <br />
            <br />
            
            </p>`);
	else
		content.push(`<p>
    VCB-Studio 已不再保证收集作品相关 CD 和扫图资源，详情请参见 <a href="https://vcb-s.com/archives/14331">https://vcb-s.com/archives/14331</a>。<br />
    Please refer to <a href="https://vcb-s.com/archives/14331">https://vcb-s.com/archives/14331</a> on VCB-Studio no longer guaranteeing the inclusion of relevant CDs and scans.<br />
    <br />

    本组（不）定期招募新成员。详情请参见 <a href="https://vcb-s.com/archives/16986">https://vcb-s.com/archives/16986</a>。<br />
    Please refer to <a href="https://vcb-s.com/archives/16986">https://vcb-s.com/archives/16986</a> for information on our (un)scheduled recruitment.<br />
    <br />

    播放器教程索引： <a href="https://vcb-s.com/archives/16639" target="_blank">VCB-Studio 播放器推荐</a><br />
    中文字幕分享区： <a href="https://bbs.acgrip.com/" target="_blank">Anime 分享论坛</a><br />
    项目计划与列表： <a href="https://vcb-s.com/archives/138" target="_blank">VCB-Studio 项目列表</a><br />
    特殊格式与说明： <a href="https://vcb-s.com/archives/7949" target="_blank">WebP 扫图说明</a><br />
    <br />
    
    </p>`);
	if (config.reseed)
		content.push(`<p>
    播放器教程索引： <a href="https://vcb-s.com/archives/16639" target="_blank">VCB-Studio 播放器推荐</a><br />
    中文字幕分享区： <a href="https://bbs.acgrip.com/" target="_blank">Anime 分享论坛</a><br />
    项目计划与列表： <a href="https://vcb-s.com/archives/138" target="_blank">VCB-Studio 项目列表</a><br />
    特殊格式与说明： <a href="https://vcb-s.com/archives/7949" target="_blank">WebP 扫图说明</a><br />
    <br />
    
    </p>`);
	else content.push(config.comparison.html);
	return content.join('\n<hr />\n\n');
}

const baseUrl = 'https://vcb-s.com/wp-json/wp/v2/';
export async function searchBlog(query: string, credential: string): Promise<VCBConstants.Post[]> {
	await userCred.read();
	const cookie = await userCred.loadSiteCookies('vcb', credential);
	const cred = userCred.get('vcb', credential);
	const client = await Client.create(baseUrl, cookie, {
		username: cred.username,
		password: cred.password,
	});
	if (!client) return [];
	let result: VCBConstants.Post[] = [];
	try {
		const { status, response } = await client.get(
			`posts?context=edit&search=${query}`,
			ResponseType.Json,
		);
		if (status === 200) {
			result = (response as any[]).map(item => {
				return {
					id: item.id,
					title: item.title.raw,
					content: (item.content.rendered as string).split('<!--more-->')[0],
					raw: item.content.raw,
				};
			});
		} else {
			await handleHttpError(status, response, credential);
		}
	} catch (err) {
		await error(format(err));
	} finally {
		client.dispose();
		return result;
	}
}

async function handleHttpError(status: number, response: any, credential: string) {
	if (status === 403) {
		await info('Request to VCB is forbidden.');
		globalMessage?.warning('防火墙阻止');
		invoke('open_login_window', {
			key: 'vcb',
			urlStr: 'https://vcb-s.com',
			credential: credential,
			ua: networkConfig.ua,
			// proxy: networkConfig.proxy,
		});
	} else if (status === 401) {
		await info('VCB account is unauthorized.');
		globalMessage?.warning('主站认证失败');
	} else {
		globalMessage?.warning('请求失败，详见日志');
		await error(`Request to VCB failed with status code: ${status}.`);
		await error(format(response));
	}
}

export async function generatePost(config: VCBConstants.VCBConfig, credential?: string) {
	const p1: string[] = [],
		p2: string[] = [],
		p3: string[] = [];
	let raw = '';
	let reseedTag = '';
	if (config.reseed) {
		await userCred.read();
		const cookie = await userCred.loadSiteCookies('vcb', credential);
		const cred = userCred.get('vcb', credential);
		const client = await Client.create(baseUrl, cookie, {
			username: cred.username,
			password: cred.password,
		});
		if (client) {
			try {
				const { status, response } = await client.get(
					`posts/${config.rsID}?context=edit`,
					ResponseType.Json,
				);
				if (status === 200) {
					raw = response.content.raw;
				} else {
					await handleHttpError(status, response, credential!);
				}
			} catch (err) {
				await error(format(err));
				await warn(`Error retrieving post ${config.rsID}`);
			} finally {
				client.dispose();
			}
		} else {
			await warn(`Error retrieve post ${config.rsID}`);
		}
		if (config.rsVersion) reseedTag = ` (Reseed v${config.rsVersion})`;
		else reseedTag = ` (Reseed)`;
	}
	if (config.nomination)
		p1.push(
			'本番由 <strong>组员提名</strong>，应要求制作。感谢他们为 VCB-Studio 发展做出的无私奉献。',
		);
	if (config.subteam.length)
		p1.push(
			`这个项目与 ${config.subteam.map(item => `<strong>${item.cn}</strong>`).join('&')} 合作，感谢他们精心制作的字幕。`,
		);
	p1.push(config.comment.cn.trim());
	{
		const content: string[] = [];
		if (config.pgs.length > 0) content.push(`内封原盘 ${config.pgs.join(' + ')} 字幕。`);
		let audio = '';
		if (config.embbedAudio.cn) audio += config.embbedAudio.cn;
		if (config.mka.cn) audio += config.mka.cn;
		if (audio) content.push(audio);
		if (content.length) p1.push(content.join('\n'));
	}
	if (config.nonsense) p1.push(config.nonsense.trim());
	{
		const content: string[] = [];
		content.push('感谢所有参与制作者:');
		content.push(`总监: ${config.member.script}`);
		content.push(`压制: ${config.member.encode}`);
		content.push(`整理: ${config.member.collate}`);
		content.push(`发布: ${config.member.upload}`);
		content.push('分流: VCB-Studio CDN 分流成员');
		p2.push(content.join('\n'));
	}
	if (config.reseed) {
		p2.push(`[box style="info"]
重发修正：

${config.rsComment.cn.trim()}
[/box]`);
	}
	p2.push(`[box style="download"]
${config.depth} ${config.resolution} ${config.encoding}${reseedTag}

{{links}}
[/box]`);
	if (config.reseed) {
		p3.push('<hr />');
		const preRSComment = raw.matchAll(/\[box style="info"\]\s*?重发修正.*?\[\/box\]/gs).toArray();
		p3.push(...preRSComment.map(item => item[0]));
		const boxRe = /^\[box style="download"\][\s\S]*?^\[\/box\]/gm;
		const aRe = /<a href="[^"]+"[^>]*>[\s\S]*?<\/a>/g;
		p3.push(...(raw.match(boxRe) || []).map(box => box.replace(aRe, '<del>$&</del>')));
		const credit = raw.match(/^Image Credit:.*$/gm);
		if (credit) p3.push(credit[0]);
		p3.push(
			'<label for="medie-info-switch" class="btn btn-inverse-primary" title="展开MediaInfo">MediaInfo</label>',
		);
		const mediainfo = raw.match(/<pre[\s\S]*?<\/pre>/g);
		if (mediainfo) p3.push(mediainfo[0]);
	} else {
		if (config.imageCredit)
			p3.push(
				`Image Credit: <a href="${config.imageSource}" rel="noopener" target="_blank">${config.imageCredit}</a>`,
			);
		p3.push(
			'<label for="medie-info-switch" class="btn btn-inverse-primary" title="展开MediaInfo">MediaInfo</label>',
		);
		p3.push(
			`<pre class="js-medie-info-detail medie-info-detail" style="display: none;">\n${config.mediainfo}\n</pre>`,
		);
	}
	return `${p1.join('\n\n')}\n\n<!--more-->\n\n${p2.join('\n\n')}\n\n${p3.join('\n\n')}`;
}

export function generateBlogTitle(config: VCBConstants.VCBConfig) {
	const tags = (config.tags.title.length ? config.tags.title : config.tags.inner).join(' + ');
	let reseed = '';
	if (config.reseed) {
		reseed = 'Reseed ';
		if (config.rsVersion.trim()) {
			reseed += `v${config.rsVersion} `;
		}
	}
	const tag = `[${tags ? tags + ' ' : ''}${reseed}Fin]`;
	return `${config.titleEN}${config.titleCN ? ' / ' + config.titleCN : ''} ${config.depth} ${config.resolution} ${config.encoding} ${config.contentType} ${tag}`;
}

export async function upload(config: VCBConstants.VCBConfig, time: number, credential?: string) {
	await userCred.read();
	const cookie = await userCred.loadSiteCookies('vcb', credential);
	const cred = userCred.get('vcb', credential);
	const client = await Client.create(baseUrl, cookie, {
		username: cred.username,
		password: cred.password,
	});
	if (client) {
		try {
			if (config.reseed) {
				const data = {
					date: new Date().toISOString(),
					title: config.blogTitle,
					content: config.post,
				};
				const { status, response } = await client.patch(
					`posts/${config.rsID}`,
					data,
					ResponseType.Json,
				);
				if (status === 200) {
					return response.link as string;
				} else {
					await handleHttpError(status, response, credential!);
				}
			} else {
				const imageName = config.image;
				const file = await TaskInfo.loadFile(time, imageName);
				const formData = new FormData();
				formData.append('file', file);
				const { status, response } = await client.post('media', { formData }, ResponseType.Json);
				if (status === 201) {
					const data = {
						title: config.blogTitle,
						content: config.post,
						status: 'publish',
						format: 'standard',
						categories: config.category,
						featured_media: response.id,
					};
					const { status, response: result } = await client.post(
						`posts`,
						{ jsonObject: data },
						ResponseType.Json,
					);
					if (status === 201) {
						return response.link as string;
					} else {
						await handleHttpError(status, result, credential!);
					}
				} else {
					await handleHttpError(status, response, credential!);
				}
			}
		} catch (err) {
			await error(format(err));
			await warn(`Error updating post ${config.rsID}`);
		} finally {
			client.dispose();
		}
	} else {
		await error('Error creating client for VCB.');
	}
	globalMessage?.error('发布失败');
}
