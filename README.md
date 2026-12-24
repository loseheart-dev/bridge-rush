# 尸潮突围 · Bridge Rush

一座高架桥，一名队员，迎面而来的尸潮。点金门，队伍立刻从 1 人变成 100 人。到了红门，你愿意用 25 名队员换取 2.5 倍单发伤害吗？

**[下载离线试玩包](https://github.com/loseheart-dev/bridge-rush/raw/refs/heads/main/dist/bridge-rush.zip)** · 解压后用支持 WebGL 的浏览器打开 `index.html`。无需安装依赖或登录，首关约 45 秒。

| 开局选门 | 百人齐射 | 装甲巨人 |
| :---: | :---: | :---: |
| ![桥面上的加一与加九十九两扇门](screenshots/390-opening.png) | ![百人小队列队迎战尸潮](screenshots/390-army.png) | ![无人机配合剩余队员迎战首领](screenshots/390-boss.png) |

## 怎么玩

队伍自动开火。点选数字门决定走哪一侧，点补给箱集中火力，赶在箱子离开前打破它。最后要在装甲巨人冲破防线前击倒它。

- **点选模式**可以玩完整关。开局选 `+1` 也有机会靠救援车补兵。
- **继续突围**进入详情模式，按住左右拖动即可调整火力方向。Mac 触控板也支持双指横滑。点左上角返回，战况保留。
- **最后一道路障**要在减 25 人和人数减半之间选一边。减半后的人数向下取整。试试带 40 人和 61 人到这里，最划算的选项会变。

<details>
<summary>卡在首领战？展开查看两条通关路线</summary>

| 开局 | 补给 | 强化 | 重武器 | 路障 | 支援 |
| --- | --- | --- | --- | --- | --- |
| +1 | 救援车 | 射速 | 加特林 | 人数减半 | 无人机 |
| +99 | 冲锋枪 | 用 25 人换伤害 | 火箭筒 | 减 25 人 | 无人机 |

选择时机会影响结果。两条路线的完整输入时间见 [战斗回放](tests/combat/replay.js)。

</details>

## 本地开发

项目使用原生 JavaScript 模块和 Three.js r160。仓库已包含 [Three.js 源码与许可](vendor/three/LICENSE)，无需执行 `npm install`。

从仓库根目录运行以下命令，需要 Node.js、npm 和 Python 3。

```sh
npm run dev
```

打开 [本地试玩页](http://127.0.0.1:4173/)。根目录的 `index.html` 通过 HTTP 加载模块，双击试玩请用 [dist/index.html](dist/index.html)。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行战斗、输入和生命周期测试 |
| `npm run test:shell` | 只检查宿主与场景切换 |
| `npm run build` | 使用 Bun 和系统 zip 生成离线单页及压缩包 |

## 修改关卡

- [core/level.js](core/level.js) 定义敌人、武器、出怪批次和选择时点。[core/index.js](core/index.js) 处理命中、奖励和胜负。
- [world/](world/) 绘制桥梁、角色、武器和弹道。[controls/](controls/) 负责控件绘制与输入命中。
- [scenes/](scenes/) 分别处理推荐页和详情页。[shell/](shell/) 负责切页、暂停与恢复。[contracts/](contracts/) 定义共享数据和操作。

## 平台进度

当前提供静音浏览器 Demo，支持离线游玩。推荐页和详情页在浏览器中模拟。项目预留了[抖音宿主适配器](shell/host-dy.js)，官方模板与 SDK 接入、官方模拟器和抖音真机验证仍待完成。下载包用于浏览器试玩，尚未通过抖音小站投稿校验。
