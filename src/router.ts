import { createMemoryHistory, createRouter, RouteRecordRaw } from 'vue-router';
import { taskInfo } from './capabilities/storage';
import { TaskConstants } from './utils/constants';

import Home from './components/Home.vue';
import Settings from './components/Settings.vue';
import Log from './components/Log.vue';
import Accounts from './components/Accounts.vue';
import Tasks from './components/Tasks.vue';
import Normal from './components/Task/Normal.vue';
import Publish from './components/Task/Publish.vue';
import Complete from './components/Task/Complete.vue';
import VCB from './components/Task/VCB.vue';
import Inspect from './components/Task/Inspect.vue';
import Update from './components/Task/Update.vue';
import Templates from './components/Templates.vue';
import Template from './components/Template.vue';
import TemplateEdit from './components/Task/Template.vue';
import Online from './components/Online.vue';

const TaskStatus = TaskConstants.TaskStage;
const TaskType = TaskConstants.TaskType;

function redirect(time: string, info: TaskConstants.TaskInfo | undefined) {
	if (info) {
		const status = info.stage;
		const type = info.type;
		if (status === TaskStatus.Complete) return { name: 'Complete', params: { time } };
		else if (status === TaskStatus.Inspecting) return { name: 'Inspect', params: { time } };
		else if (status === TaskStatus.Publishing) return { name: 'Publish', params: { time } };
		else if (status === TaskStatus.Updating) return { name: 'Update', params: { time } };
		else {
			if (type === TaskType.VCB) return { name: 'VCBEdit', params: { time } };
			else if (type === TaskType.Template) return { name: 'TemplateEdit', params: { time } };
			else return { name: 'NormalEdit', params: { time } };
		}
	} else return { name: 'Home' };
}

//路由
const routes: RouteRecordRaw[] = [
	{ name: 'Home', path: '/', component: Home },
	{ name: 'Settings', path: '/settings', component: Settings },
	{ name: 'Log', path: '/log', component: Log },
	{ name: 'Accounts', path: '/accounts', component: Accounts },
	{ name: 'Templates', path: '/templates', component: Templates },
	{ name: 'Tasks', path: '/tasks', component: Tasks },
	{ name: 'Template', path: '/template/:time', component: Template, props: true },
	{ name: 'Online', path: '/online', component: Online },
	{
		name: 'Task',
		path: '/task/:time',
		beforeEnter: async to => {
			if (to.name !== 'Task') return true;
			const info = await taskInfo.getTask(Number(to.params.time));
			return redirect(to.params.time as string, info);
		},
		children: [
			{
				name: 'Edit',
				path: 'edit',
				beforeEnter: async to => {
					if (to.name !== 'Edit') return true;
					const info = await taskInfo.getTask(Number(to.params.time));
					return redirect(to.params.time as string, info);
				},
				children: [
					{
						name: 'NormalEdit',
						path: 'normal',
						component: Normal,
						props: true,
					},
					{
						name: 'VCBEdit',
						path: 'vcb',
						component: VCB,
						props: true,
					},
					{
						name: 'TemplateEdit',
						path: 'template/:template?',
						component: TemplateEdit,
						props: true,
					},
				],
			},
			{
				name: 'Publish',
				path: 'publish',
				beforeEnter: async to => {
					const info = await taskInfo.getTask(Number(to.params.time));
					const stage = info?.stage;
					if (stage === TaskConstants.TaskStage.Publishing) return true;
					else return redirect(to.params.time as string, info);
				},
				component: Publish,
				props: true,
			},
			{
				name: 'Complete',
				path: 'complete',
				beforeEnter: async to => {
					const info = await taskInfo.getTask(Number(to.params.time));
					const stage = info?.stage;
					if (stage === TaskConstants.TaskStage.Complete) return true;
					else return redirect(to.params.time as string, info);
				},
				component: Complete,
				props: true,
			},
			{
				name: 'Inspect',
				path: 'inspect',
				beforeEnter: async to => {
					const info = await taskInfo.getTask(Number(to.params.time));
					const stage = info?.stage;
					if (stage === TaskConstants.TaskStage.Inspecting) return true;
					else return redirect(to.params.time as string, info);
				},
				component: Inspect,
				props: true,
			},
			{
				name: 'Update',
				path: 'update',
				beforeEnter: async to => {
					const info = await taskInfo.getTask(Number(to.params.time));
					const stage = info?.stage;
					if (stage === TaskConstants.TaskStage.Updating) return true;
					else return redirect(to.params.time as string, info);
				},
				component: Update,
				props: true,
			},
		],
	},
];

const router = createRouter({
	history: createMemoryHistory(),
	routes,
});

export default router;
