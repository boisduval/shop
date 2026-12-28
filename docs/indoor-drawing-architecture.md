# 室内绘图架构与维护指南

> 对应代码版本 `e402c92`。范围为室内勘验页面与 `components/indoor-drawing/`，不涉及室外绘图。

页面只管理勘验流程。绘图组件负责户型、物件、交互、二维绘制和 3D 预览。**新增绘图能力时，优先在组件内部完成。** 只有页面需要新的输入、通知或导出结果时，才调整公开接口。

## 1. 从页面到画布

```mermaid
flowchart TD
    Page["业务页面 pages/index/index.uvue"] --> Entry["绘图入口 indoor-drawing.uvue"]
    Entry --> Drawing["useDrawing 调度操作"]
    Entry --> Standard["standard-canvas 规则户型"]
    Entry --> Free["free-canvas 自由绘图"]
    Entry --> Preview["three-d-preview 预览"]
    Drawing --> Commands["canvasCommands 读取当前画布"]
    Commands -.-> Standard
    Commands -.-> Free
    Standard --> Room["useRoom"]
    Free --> Polygon["useFreeDrawing 与 viewportGesture"]
    Standard --> Base["base-shape-canvas"]
    Free --> Base
    Base --> Services["drawingState / objectService / interactionService / exportService"]
    Room --> Domain["领域计算与数据类型 domain"]
    Polygon --> Domain
    Services --> Domain
    Base --> Render["renderer / threeAdapter"]
    Services --> Export["imageExporter"]
    Preview --> Three["three-d-renderer"]
```

实线表示组件组合或直接调用，虚线表示运行时按户型分发命令。图中省略面积、选中状态和导出结果的回传，详见第 2、5 节。

| 层次 | 主要职责 | 修改时应遵守的边界 |
| --- | --- | --- |
| 业务页面 | 模板、步骤、表单、报告和加载提示 | 只持有绘图入口引用，不访问内部画布或物件 |
| 绘图入口与 UI | 组合控件，绑定组件、画布节点、事件、弹窗和生命周期 | 把几何计算、操作规则交给内部模块 |
| 应用层 | 按实例维护状态，编排操作、手势、面积通知和导出 | 决定何时改变状态、何时重绘 |
| 领域层 | 计算户型、面积、吸附、命中、缩放和回焦，定义绘制数据 | 不依赖 Vue 生命周期、组件引用或微信画布节点 |
| 基础设施层 | 封装组件方法、Canvas 绘制、图片导出、3D 数据转换及模型加载 | 读取业务数据，处理平台细节，保留兼容字段 |

这是按职责划分的调用结构。领域计算和平台能力分别供上层使用。UI 直接绑定渲染器，应用层可调用命令与导出适配器。渲染器也复用领域类型和尺寸规则。无需为每一层增加只转发参数的包装方法。

## 2. 页面唯一接入点

入口为 `components/indoor-drawing/indoor-drawing.uvue`，返回值定义在同目录的 `types.ts`。实际调用见 `pages/index/index.uvue`。

```vue
<indoor-drawing ref="drawingRef" class="drawing-host"
    :active="activeStep === 0" @area-change="onAreaUpdate">
    <template #before><!-- 模板选择，由页面控制显示 --></template>
    <template #after><!-- 表单，由页面控制显示 --></template>
</indoor-drawing>
```

| 方向 | 接口 | 约定 |
| --- | --- | --- |
| 页面 → 组件 | `active: boolean` | 必传。页面步骤索引为 0 时激活绘图，切换步骤时保持组件挂载 |
| 组件 → 页面 | `area-change(area: number)` | 面积单位为平方米。页面更新表单使用的当前面积 |
| 页面 → 组件 | `before`、`after` | 两个具名插槽与绘图操作区共用滚动容器，画布位于滚动容器外 |
| 页面 → 组件 → 页面 | `exportDrawing(done)` | 唯一公开方法。异步回传面积和图片路径 |

```ts
export interface DrawingResult {
    calculatedArea: number
    image: string
}
```

页面通过 `drawing.$callMethod('exportDrawing', callback)` 发起导出。图片是临时文件路径，可能为空字符串。组件不保存最终报告。新增物件、删除、回焦、重绘和获取 3D 数据均为内部操作。

## 3. 目录与文件职责

以下路径相对于仓库根目录。文件旁的说明可用于定位修改入口。

```text
pages/index/index.uvue                       勘验流程、表单、报告
components/indoor-drawing/
├── indoor-drawing.uvue                      对外入口、工具栏、画布路由与插槽
├── types.ts                                 页面导出结果 DrawingResult
├── ui/
│   ├── room-shape-selector.uvue             户型选择
│   ├── cabinet-style-selector.uvue          烟柜样式选择
│   ├── drawing-param-panel.uvue             规则户型参数输入
│   ├── standard-canvas.uvue                 矩形、梯形与 L 型的共用组件
│   ├── free-canvas.uvue                     自由绘图工具、边长弹窗、导出前隐藏顶点
│   ├── base-shape-canvas.uvue               画布上下文、触摸入口、回焦、重绘与生命周期
│   └── three-d-preview.uvue                 3D 预览窗口及交互
├── application/
│   ├── useDrawing.ts                        户型参数、工具栏调度、面积、预览和导出
│   ├── useRoom.ts                           规则户型尺寸、顶点、面积与 RoomFrame
│   ├── useFreeDrawing.ts                    顶点编辑、吸附、闭合、撤销、面积与 FreeFrame
│   ├── viewportGesture.ts                   自由画布平移、双指缩放和手势切换
│   ├── drawingState.ts                      每个基础画布独立的响应式状态
│   ├── objectService.ts                     初始化、增删物件、响应闭合与顶点变化
│   ├── interactionService.ts                触摸分发、物件操作和规则画布视口
│   └── exportService.ts                     清除选中、重绘、检查画布有效性并导出
├── domain/
│   ├── shapes.ts                            梯形预设与 L 型尺寸校验
│   ├── roomLayout.ts                        规则户型比例尺与顶点
│   ├── geometry.ts                          多边形面积、墙段、门吸附
│   ├── freeDrawing.ts                       自由绘图视口、点吸附、双击判断、修改边长
│   ├── viewport.ts                          规则和自由画布共用的回焦、缩放、平移计算
│   ├── objects.ts                           物件类型、选择与命中结果、门墙尺寸及货架摆放
│   ├── hitTest.ts                           只读命中查询
│   ├── controls.ts                          控制手柄对应的尺寸与位置变换
│   ├── focus.ts                             收集房间及物件的回焦范围
│   └── frames.ts                            RoomFrame、FreeFrame 单帧数据类型
└── infrastructure/
    ├── canvas/
    │   ├── canvasCommands.ts                按需读取组件实例并调用内部方法
    │   ├── renderer.ts                      计算门墙共用厚度，组合房间、物件、标注和图例
    │   ├── roomRenderer.ts                  矩形、梯形与 L 型轮廓、尺寸和面积
    │   ├── freeRenderer.ts                  自由轮廓、顶点、辅助线和标注
    │   ├── canvas.ts                        共用房间轮廓、大门、标注等绘制函数及物件样式
    │   └── controlIcon.ts                   操作手柄图标
    ├── export/imageExporter.ts              查询画布节点并生成 PNG 临时文件
    └── three/
        ├── threeAdapter.ts                  二维状态转换为 3D 预览数据
        ├── three-d-renderer.js              场景与模型渲染
        └── loaders/gltf-loader.js           glTF 模型加载
tests/indoor.test.mjs                        领域与适配器测试
tests/indoor.integration.mjs                 使用 Vue 的画布交互与状态测试
```

## 4. 实例与状态归属

### 4.1 四种户型如何共享画布

| 户型 | 标识 | UI 组件 | 画布 ID |
| --- | --- | --- | --- |
| 矩形 | `rect` | `standard-canvas` | `rectCanvas` |
| 梯形 | `trap` | `standard-canvas` | `trapCanvas` |
| L 型 | `lShape` | `standard-canvas` | `lShapeCanvas` |
| 自由绘制 | `free` | `free-canvas` | `freeCanvas` |

- **切换步骤或打开预览**时，外层使用 `v-show` 隐藏画布，当前画布实例继续存在。重新激活绘图时会再次测量画布。
- **在矩形、梯形、L 型、自由绘制之间切换**时，内部使用 `v-if` 挂载相应实例。矩形、梯形和 L 型共用代码，分别持有状态。不能依赖已卸载实例保存编辑内容。
- **切换到梯形**时，恢复默认上底、下底和偏移，保留用户输入的高度。用户可以通过位置调节改变偏移。
- `resolveCanvas` 与模板采用相同的户型判断。`createCanvasCommands` 每次执行时读取当前引用，避免把操作发给旧画布。

### 4.2 修改数据前先确定归属

| 持有者 | 管理的数据 | 生命周期 |
| --- | --- | --- |
| 业务页面 | 步骤、模板、表单、当前面积、最近一次有效图片、导出请求编号 | 当前页面 |
| `useDrawing` | 户型、尺寸参数、烟柜样式、面积、是否可删除、预览数据 | 绘图入口实例 |
| `useRoom` | 画布逻辑宽高、比例尺、规则顶点、计算面积 | 当前规则画布 |
| `useFreeDrawing` | 顶点、临时端点、吸附线、闭合状态、自由视口、导出标志 | 当前自由画布 |
| `createDrawingState` | 物件、选中项、当前操作、门的放置与删除标志、规则视口及手势 | 每个基础画布独立创建 |

`objects.doors` 和 `objects.shelves` 是数组。烟柜单独保存位置与可见性，仓库和非经营区域各持有一个可空对象。`selection` 在松手后保留，`interaction` 只描述正在进行的操作。工具栏仅接收是否有选中项，具体对象由画布管理。

自由绘图解除闭合时，当前实现清空门、仓库、非经营区域和选择，隐藏烟柜并保留其位置。该分支不清空货架数组。重新闭合时会初始化烟柜、仓库和首扇门。修改撤销或清空逻辑时，应分别检查数据和画面。

## 5. 核心调用链

### 5.1 初次显示与重绘

1. 页面激活绘图。基础画布等待 150 ms，让步骤切换后的布局稳定，再调用 `uni.createCanvasContextAsync`。
2. 读取节点逻辑宽高，按设备像素比设置实际画布尺寸并缩放上下文。下一次定时任务执行物件初始化与绘制。
3. `renderScene` 应用视口变换，通过 `drawFn` 取得当前房间绘制结果。规则画布用 `useRoom.getFrame` 更新真实尺寸，自由画布用 `freeFrame` 组织顶点及编辑状态。
4. 闭合时按烟柜、仓库、货架、非经营区域、大门的顺序绘制物件。随后执行可选标注回调，恢复坐标系，最后为闭合的规则画布绘制图例。
5. 规则画布再等一次定时任务，让真实顶点传回后执行回焦。自由画布在缩放和平移属性更新后统一重绘。

初始化、异步上下文回调和延迟回焦都检查当前版本。步骤切换或组件卸载使旧任务失效。以上等待时间属于当前实现，调整前应在微信模拟器检查未触摸的首帧。

### 5.2 户型参数与面积

- **规则户型**由参数面板更新 `drawingParams`。`useRoom` 调用 `getCanvasScale`、`getRoomVertices` 和 `calculatePolygonArea`。面积监听立即执行，随后在计算值变化时通知上层。
- **自由绘图**按每米 40 个绘图坐标单位换算。闭合、结束顶点拖动和确认修改边长时发布面积。撤销与清空不主动发布零面积。
- 两条路径都把面积四舍五入至两位小数，经 `update:area` → `useDrawing.onAreaUpdate` → `area-change` 回传页面。视口缩放只影响显示，不应改变实际面积。

#### L 型的尺寸与轮廓

L 型固定在右上角缺角。用户在参数面板修改尺寸，画布实时更新。切换户型后再选 L 型时，沿用本次绘图已填写的尺寸。

| 输入项 | 字段 | 默认值 | 有效范围 |
| --- | --- | --- | --- |
| 上边长 | `lTop` | 25 m | 大于 0 |
| 缺角竖边长 | `cutHeight` | 12 m | 大于 0 |
| 缺角横边长 | `cutWidth` | 15 m | 大于 0 |
| 右边长 | `lRight` | 18 m | 大于 0 |

表单从左上角开始按顺时针顺序排列。底边长为上边长加缺角横边长，左边长为缺角竖边长加右边长。修改任一短边时，另外三条输入边保持原值。

`useDrawing.ts` 设置初值。`drawing-param-panel.uvue` 在输入期间保留草稿，只有通过 `lShapeError` 校验的数值才更新画布。无效输入失焦时，面板提示原因并显示最近一次有效值。

`roomLayout.ts` 按完整外接矩形计算比例尺，从左上角开始顺时针生成六个顶点。下图以米为单位，向右、向下为正方向。

```text
(0,0) ┌────── 25 ──────┐ (25,0)
      │                │ 12
      │                └──── 15 ────┐ (40,12)
      │             (25,12)         │ 18
      │                             │
(0,30)└─────────────────────────────┘ (40,30)
```

`renderLShape` 仅标注上边、缺角竖边、缺角横边和右边。两条内凹边的标注位于缺角内。六条墙都参与门吸附，3D 预览沿用同一组顶点。默认面积可用 **40 × 30 − 15 × 12 = 1020 ㎡** 核对。

#### L 型物件摆放与已知限制

`objectService.ts` 将仓库和非经营区域放在内凹横墙下方，首个货架靠左摆放。当前有两种情况已通过模拟复现，导出前需检查物件位置。

- 修改缺角尺寸后，手动摆放的门可能离开原墙，仓库等物件可能落进缺角。可将门吸附到内凹竖墙，再把缺角改为 20 m × 24 m 复现。
- 后续货架沿前一个货架向右排列。在 480 × 380 逻辑像素画布上使用默认尺寸连续新增 8 个货架，第 7、8 个货架的中心会进入缺角。

还需在设备上检查首帧物件位置、窄边处物件是否越界，以及小缺角内两条尺寸标注是否重叠。初始化时物件可能使用 `useRoom` 的临时 300 × 300 尺寸，首次绘制后才取得实际轮廓。

### 5.3 新增物件与触摸编辑

以新增货架为例，工具栏 → `handleAddShelf` → `canvasCommands.addShelf` → 当前户型画布 → 基础画布 → `objectService.handleAddShelf` → `createNextShelf`。应用层将新货架加入数组、选中并重绘。选择变化再通知工具栏更新删除按钮。

触摸由基础画布交给 `interactionService`。闭合后单指按下只查询一次物件命中。自由画布通过 `freeTouchStart` 回调接收触摸和命中标志，优先处理顶点，再处理空白区域的平移或双指缩放。返回 `true` 表示已接管手势，返回 `false` 时由通用交互逻辑复用命中结果。移动和结束事件仍通过组件事件传递。

`hitTest` 只返回命中结果。是否改变选择、记录操作和更新位置由交互层决定。查询命中时不能写入拖动状态。修改物件尺寸时需同时检查绘制边界、手柄命中范围及回焦范围，三者用途不同。

### 5.4 自由绘图编辑

起点 → 从末点拖出线段 → 尝试吸附 → 添加端点或闭合。闭合判断使用实际端点，避免两条吸附参考线来自不同顶点时误闭合。至少三个顶点才可闭合。

墙边中点附近的单指操作在移动达到 5 个逻辑像素后取消点击判定，即使返回起点也按拖动处理。边长编辑由 `useFreeDrawing` 判断双击，`free-canvas` 显示弹窗并校验正数，`resizeEdge` 计算新顶点。修改普通边会平移后续顶点，修改闭合边时固定起点，仅移动末点。撤销已闭合图形先解除闭合，再次撤销才删除末点。

### 5.5 导出平面图与填写表单

```mermaid
sequenceDiagram
    participant P as 业务页面
    participant D as 绘图入口
    participant C as 当前画布
    participant E as 导出服务与平台适配器
    P->>D: exportDrawing(done)
    D->>C: exportImage(callback)
    opt 自由绘图
        C->>C: 隐藏顶点并重绘，等待 50 ms
    end
    C->>E: exportImageAfterRedraw
    E->>E: 清除选中，检查画布，等待 100 ms
    E->>E: 查询节点并生成 PNG
    E-->>C: 临时路径或空字符串
    C-->>D: 自由画布恢复编辑显示后回传路径
    D-->>P: DrawingResult
    P->>P: 有效请求更新面积与图片，进入模板选择
```

- 页面防止重复提交。返回上一步、回首页或卸载会取消当前请求，迟到的结果不能推动新步骤。
- 画布不可用、查询不到节点或平台导出失败时返回空路径。对于仍有效的请求，页面保留上一次图片并进入模板选择。页面没有绘图入口引用时也沿用此行为。
- 画布使用组件作用域内的节点查询。PNG 目标宽高为节点逻辑尺寸乘以设备像素比再乘以 2。最终报告由页面调用 `generateAndSaveReport` 生成。

### 5.6 3D 预览

`open3dPreview` → `get3dData` → `toThreeData` → `activeRoomData` → `three-d-preview` → `three-d-renderer.js`。预览读取二维顶点、画布尺寸和物件信息。关闭后恢复原二维画布。

适配器保留像素坐标，同时输出多门、多货架数组与首扇门、首个货架的兼容字段。调整模型数据时先核对渲染器的读取逻辑。新增二维物件不会自动出现在 3D 场景。

### 5.7 四种户型如何保持门墙等厚

**调整所有二维画布的门墙厚度，只改 `domain/objects.ts` 的 `WALL_WIDTH`。** 当前值为 3.5 个屏幕逻辑像素。矩形、梯形、L 型和闭合后的自由户型共用这一配置。门对象只保存位置、角度和门长 `width`，不再单独保存厚度。

```text
renderScene 每帧计算 wallWidth = WALL_WIDTH / viewport.zoom
├── drawFn(ctx, width, height, wallWidth)
│   ├── renderRect / renderTrap → drawRoomOutline
│   └── renderFree（闭合后）    → drawRoomOutline
└── drawDoor 使用同一份 wallWidth
```

画布已经应用视口缩放。以放大 2 倍为例，渲染器传入 1.75 个画布单位，屏幕上的门和墙都显示为 3.5 个逻辑像素。门长随户型同比缩放。新增户型时，直接把 `drawFn` 的第四个参数传给 `drawRoomOutline`，避免重复换算。

| 关联项 | 当前规则 |
| --- | --- |
| 移动和旋转手柄 | `DOOR_HANDLE_DISTANCE = WALL_WIDTH / 2 + HANDLE_GAP`。绘制时使用屏幕距离，`hitTest.ts` 除以缩放倍数后在画布坐标中判断命中 |
| 回焦范围 | `focus.ts` 中的 `DOOR_FOCUS_HEIGHT = 6` 只用于计算门的包围盒，保持原有回焦范围，不参与绘制 |
| 自由绘制预览 | 未闭合的蓝色线段和拖动虚线由 `freeRenderer.ts` 的 `PREVIEW_WIDTH` 控制，固定为 2 个逻辑像素 |
| 自由绘制边长 | `renderFreeLabels` 抵消视口缩放并保留平移，`drawSegmentLabel` 使用 10px 常规字重和紧凑白底。规则户型保留各自的尺寸标注样式 |

## 6. 后续扩展从哪里开始

| 需求 | 优先修改 | 联动检查 |
| --- | --- | --- |
| 增加梯形预设 | `shapes.ts`、户型选择器 | 是否沿用现有梯形实例，参数面板和高度保留规则 |
| 增加全新规则户型 | `roomLayout.ts`、`useRoom.ts`、`roomRenderer.ts` | 选择器、参数、模板挂载、`resolveCanvas`、面积和导出 |
| 增加物件 | `objects.ts`、`drawingState.ts`、`objectService.ts` | 工具栏、命令、命中、手柄、绘制、回焦、删除及 3D 适配 |
| 调整吸附或边长 | `geometry.ts`、`freeDrawing.ts` | 不同缩放下的触摸范围、闭合判断、面积及撤销 |
| 修改门墙厚度 | `domain/objects.ts` 的 `WALL_WIDTH` | 四种户型的门墙接缝、缩放、手柄命中和导出，详见第 5.7 节 |
| 修改标注和图例 | `roomRenderer.ts`、`freeRenderer.ts`、`canvas.ts` | 绘制顺序、重叠、缩放、导出结果 |
| 修改导出分辨率 | `imageExporter.ts` | 节点尺寸、设备像素比、图片清晰度和内存 |
| 修改表单或报告 | `pages/index/index.uvue`、`utils/exportUtils.ts` | 面积与图片回填、空路径和返回编辑 |

## 7. 验证清单

在仓库根目录使用支持 TypeScript 类型擦除的 Node.js 运行以下命令。

```sh
node --test tests/indoor.test.mjs
```

应用层交互测试使用 HBuilderX 自带的 Vue 和 Node.js 的 `registerHooks`。在 PowerShell 中将环境变量指向本机安装目录后执行，以下路径为示例。

```powershell
$env:HBUILDERX_HOME = "C:\Tools\HBuilderX"
node --test tests/indoor.test.mjs tests/indoor.integration.mjs
```

仓库测试覆盖梯形预设、货架摆放、门吸附、命令引用切换、3D 兼容字段、视口、手柄、边长、双指转单指、删除默认门后修改尺寸、梯形切换和触摸优先级。

L 型集成测试覆盖尺寸校验、六个顶点、四项尺寸标注与六边吸附、首个货架位置、3D 数据和面积回传。导出测试使用模拟图片路径，实际 PNG 内容需在设备上核对。

门墙专项集成测试遍历四种户型和 0.25、1、1.55、2、4 倍缩放，检查门墙等厚、门长随视口缩放及旋转手柄命中。

使用 HBuilderX 编译微信小程序后，在开发者工具或真机中完成以下检查。

- [ ] 首次进入绘图，不触摸即可看到完整矩形、物件和标注。默认 40 m × 30 m，面积 1200 ㎡。
- [ ] 将门拖到水平墙和斜墙，缩放后检查门墙接缝是否齐平、手柄能否准确操作。对照导出图片，确认门墙等厚，边长标注仍在墙边中点。
- [ ] 切换四种户型。重新进入梯形时保留输入高度，跨画布切换时工具栏指向当前实例。
- [ ] 选择 L 型，按顺时针核对 25 m、12 m、15 m、18 m 四条短边和 1020 ㎡ 面积。把缺角横边长改为 12.5 m，总宽应为 37.5 m，面积应为 975 ㎡。输入 0，确认失焦时提示并恢复有效值。
- [ ] 将门分别吸附到两条内凹墙，核对预览和导出图片中的缺角方向、门位置及尺寸文字。
- [ ] 增删、拖动、旋转和缩放物件，检查门吸附、选中手柄、回焦范围及删除按钮状态。
- [ ] 自由绘制检查吸附、自动和手动闭合、顶点拖动、修改边长、撤销、清空及双指转单指。
- [ ] 打开并关闭 3D 预览，确认二维画布仍可编辑。
- [ ] 导出规则与自由户型，确认图片不带编辑手柄或自由顶点，面积与图片正确回填。
- [ ] 连续点击下一步、导出中返回再进入、模拟空路径，确认不会重复跳转或被旧回调覆盖。
