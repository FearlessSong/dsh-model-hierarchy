# 技术细节与已知限制

README 里放不下的实现说明、依赖项清单和开发检查都集中在这里。普通使用只需要看 [README](../README.md)。

## 工作原理

### 用到的 DSH 扩展点

- 客户端入口 `client.js`：通过 `ctx.slots.inject` 注册到模型菜单的两个槽位
  - `conversation.input.model.options`（`order: -100`，菜单首行入口）
  - `conversation.input.model.pane`（来源/模型列表面板，经 `openPane` 打开）
- 模型目录与选择：`ctx.modelDirectories.directoryFor(sessionId)`，读取 `directory.store` 的 `groups` / `current` / `pending` / `failures` / `status`，调用 `directory.select({ provider, model, reasoningEffort })` 与 `directory.load()`。
- 文案：`ctx.locale.register('dsh-model-hierarchy', messages)`，同时提供中文与英文。
- 打包入口 `index.js` 为空操作（`apply() {}`），模型目录与选择完全由宿主负责；`cordis.patch.yml` 只负责把插件挂进 bundle。

### 分组规则

来源列表由两份数据合成：

- 模型目录里每个 `group`（提供商）默认对应一个来源，名称取 `group.name`，缺省用 `group.id`。
- 仅当 `group.id === 'xdpool'` 时，模型 ID 匹配 `/^([^/]+)\/.+/` 的模型按第一个路径段（`vendor`）拆成子来源，标签形如 `XD Pool · vendor`；不匹配前缀的模型仍留在提供商本身的分组下。提交时保留完整模型 ID，`vendor/` 前缀不会被截掉。

### 隐藏原生模型行与排序

原「模型」行不会删除，只在插件入口存在时由注入的样式隐藏：

- `[data-model-menu][role="menu"]` 内同时存在 `[data-model-menu-pane="dsh-model-hierarchy"]` 时，隐藏 `button[role="menuitem"]` 中包含 `[data-provider-id][data-model-id]` 的行。
- 插件入口通过 `order: -1` 排在菜单最前，触发器、推理等级行不会受影响。

### 键盘导航

DSH 根菜单的方向键处理按 DOM 顺序移动且包含 `display:none` 的行。插件在捕获阶段监听 `keydown`，把菜单触发器上的 `Tab` 以及菜单内的 `ArrowUp` / `ArrowDown` 改为只遍历当前可见（`checkVisibility()`）的菜单项，并阻止事件继续传播，避免焦点落到已隐藏的模型行上。面板内的方向键、`Home` / `End`、`Esc` / `ArrowLeft` 由面板自己处理。

### 选择与推理等级

选中模型时提交 `{ provider, model, reasoningEffort }`：仍在当前模型上时沿用当前 `reasoningEffort`（缺省取模型默认值），换模型时取该模型的 `reasoning.defaultEffort`。

## 兼容性与已知限制

插件有一部分逻辑依赖 DSH 的界面实现细节，属于 workaround，**DSH 升级后可能失效**。

| 依赖 | 类型 | 失效时的表现 |
| --- | --- | --- |
| 槽位 `conversation.input.model.options` / `.pane`、`openPane`、`ctx.modelDirectories`、目录 store 字段、`data-provider-id` / `data-model-id` | 公开扩展点（见 `@deepseek-ai/dsh-client-ui-model-selection` 文档） | 若被改名或删除，插件入口可能不出现或无法切换模型 |
| `[data-model-menu][role="menu"]`、`[data-model-menu-pane=...]`、`button[role="menuitem"]` 等 DOM 结构与属性 | 实现细节 | 原生「模型」行可能不再隐藏，或插件入口不再排在最前 |
| CSS `:has()` 与 `order: -1` | 实现细节 | 同上；需要支持 `:has()` 的浏览器 |
| 捕获阶段 `keydown` 监听覆盖根菜单方向键/Tab 行为 | 实现细节（workaround） | 方向键可能把焦点移到隐藏行，或与 DSH 新的快捷键逻辑冲突 |
| `group.id === 'xdpool'` 与 `/^([^/]+)\/.+/` 前缀规则 | 硬编码约定 | 若上游模型池 ID 或命名规则变化，该池的模型会退化为按提供商整体分组，仍可正常选择，只是不再按前缀细分 |
| `engines.dsh: ^0.3.0-rc.4` | 兼容范围 | 只允许 DSH 0.3.x；升级到 0.4 及以上会被拒绝安装，需回归测试后放宽范围 |

其他说明：

- 仅在 web 客户端注册（`dsh.client.platform: "web"`），在 DSH 0.3.0-rc.4 上开发与验证。
- 出问题时禁用或移除插件即可回到原生菜单，插件不保存任何状态。
- 本仓库目前没有自动化测试与 CI；提交前至少执行下面的检查命令。

## 项目结构

```
client.js         全部界面逻辑（纯 JS 组件，无构建步骤）
index.js          打包入口，apply 为空操作
cordis.patch.yml  bundle 挂载声明
locale/zh.json    插件市场里显示的标题与描述（中文）
locale/en.json    英文标题与描述
icon.svg          插件图标
docs/DETAIL.md    本文档
LICENSE           MIT 许可
```

## 开发与验证

无构建、无运行时依赖，改完 `client.js` 后做静态检查与打包检查即可：

```bash
node --check index.js
node --check client.js
npm pack --dry-run
```

本地安装验证 tarball：

```bash
npm pack
dsh plugin add ./dsh-model-hierarchy-1.0.0.tgz
```

## 版本策略

- 版本号遵循 semver，Git 发布 tag 使用 `v1.0.0` 形式。
- `engines.dsh` 只放行当前验证过的 DSH 次版本；DSH 升级后先回归测试以下行为，再调整范围：入口出现、原生模型行隐藏、来源与模型列表、切换、键盘导航、禁用后恢复。
- 1.x 期间不保证兼容非 0.3.x 的 DSH。
