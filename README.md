<div align="center">
<img alt="icon.png"  height="200" src="docs/assets/icon.png"/>
<h1 align="center">EasyPublish Neo</h1>

**实现更简单的发布工作**

[使用文档](docs/README.md) | [开发文档](docs/开发文档.md)

![screenshot](docs/assets/screenshot-light.png#gh-light-mode-only)
![screenshot](docs/assets/screenshot-dark.png#gh-dark-mode-only)

</div>

为多站发布而设计的发布应用，能够同时向多个站点发布种子，也支持同时修改已经发布的内容。此外，EasyPublish 还提供了用以简化同一动画的连续更新发布的模版功能，和基于 [VCB-Studio 发布规范](https://github.com/vcb-s/VCB-S_Publishing) 的标准化工作流。

## 支持情况

### 支持站点

| 站点         | 手动登录 |   自动登录   | 发布 | 修改 | API 支持 |
| ------------ | :------: | :----------: | :--: | :--: | :------: |
| 萌番组       |    ✅    |      ✅      |  ✅  |  ✅  |          |
| ACG.RIP      |    ✅    |      ✅      |  ✅  |  ✅  |    ✅    |
| Nyaa         |    ✅    | 部分支持[^1] |  ✅  |  ✅  |          |
| 动漫花园     |    ✅    | 部分支持[^1] |  ✅  |  ✅  |          |
| 末日动漫亚太 |    ✅    | 部分支持[^1] |  ✅  |  ✅  |    ✅    |
| 末日动漫国际 |    ✅    | 部分支持[^1] |  ✅  |  ✅  |    ✅    |

### 支持平台

| Windows |    Linux     |  MacOS   | Android | iOS |
| :-----: | :----------: | :------: | :-----: | :-: |
|   ✅    | 部分支持[^2] | 缺少测试 |   ✅    | ❌  |

[^1]: 需要手动通过弹出的人机验证或者验证码

[^2]: 受系统和版本影响，可能出现渲染错误

## 开发

### 技术栈

Tauri 2 + Vue 3, 前端使用 Naive UI 组件库。

### 开发与构建

开发环境配置详见[官方指南](https://v2.tauri.app/zh-cn/start/prerequisites/)。

```
# 桌面开发
npm run tauri dev
# 移动开发
npm run tauri android dev
# 桌面构建
npm run tauri build
# 移动构建
npm run tauri android build -- --apk --target aarch64 --split-per-abi
```

## 许可协议

完整第三方开源许可[见此](./THIRD-PARTY-NOTICES.txt)。

仅供学习与交流使用，请勿用于非法用途。  
本项目基于 [MIT License](./LICENSE) 发布。你可以自由使用、修改和分发，但需保留原始版权和许可声明。
