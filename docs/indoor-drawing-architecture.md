# 室内绘图模块维护指南

室内勘验页面负责模板、步骤、表单与报告。绘图模块位于 `components/indoor-drawing/`。本次保留原有五种户型、三套画布及其生命周期。室外绘图独立。

## 页面接口

```vue
<indoor-drawing ref="drawingRef" class="drawing-host"
    :active="activeStep === 1" @area-change="onAreaUpdate">
    <template #before><!-- 模板选择 --></template>
    <template #after><!-- 表单 --></template>
</indoor-drawing>
```

- `active` 控制绘图步骤是否可见。切换步骤时保持挂载，切换户型时按原有条件创建和销毁各自画布。
- `area-change` 传递实时面积，保留表单原有的自动回填时机。前后两个插槽共享滚动区，画布留在滚动区外。
- 唯一公开方法为 `exportDrawing(done)`，回调接收 `DrawingResult`，包含 `calculatedArea` 和 `image`。空路径时页面沿用上次图片并进入表单。页面负责加载提示和报告保存。

## 分层与调用

| 层 | 入口 | 责任 |
| --- | --- | --- |
| 业务页面 | pages/index/index.uvue | 选择模板、切换步骤、接收面积和图片、调用报告生成 |
| 绘图组件 | indoor-drawing.uvue、ui/ | 组合工具栏、选择器、参数面板、规则画布、自由画布和预览。绑定节点、组件事件与生命周期 |
| 应用 | application/ | useDrawing 调度操作，useRoom 和 useFreeDrawing 管理户型，drawingState 为每张画布创建独立状态，objectService 管理对象，interactionService 分发物件手势，viewportGesture 处理自由画布缩放和平移，exportService 组织导出 |
| 领域 | domain/ | shapes 和 roomLayout 计算规则户型，geometry 处理面积、墙段和门吸附，freeDrawing 处理视口、吸附和边长计算，frames 描述单帧数据，hitTest 只查询命中结果，focus 收集回焦点，controls 计算手柄变换，objects 定义门、货架和摆放规则 |
| 基础设施 | infrastructure/ | canvas 下的 canvasCommands 封装组件方法，renderer 组合房间、物件和标注。export 封装微信画布导出，three 适配原 3D 数据和模型加载 |

应用层按操作调用领域函数或平台适配器。领域函数不读写 Vue 状态，不依赖画布节点。渲染器读取当前状态和视口，绘制时不改变物件。房间尺寸由画布测量后传给应用层。

### 常见调用链

- 新增货架经过工具栏 → useDrawing → canvasCommands → 当前画布 → objectService → createNextShelf → 更新选中项与重绘。
- 触摸事件由基础画布交给 interactionService。自由绘图先处理顶点和视口手势，未消费的事件继续做物件命中。命中手柄时记录对角锚点。
- 平面图导出经过 exportDrawing → 当前户型画布 → exportService → imageExporter。自由绘图在导出前临时隐藏顶点。页面防止重复提交，返回上一步时忽略已取消的导出回调。
- 3D 预览经过 get3dData → threeAdapter → three-d-preview → three-d-renderer。保留原像素坐标、比例尺和首扇门、首个货架兼容字段。

## 扩展与验证

- 新增规则户型时先看 domain/shapes.ts 与 roomLayout.ts，再按需接入选择器、参数面板、画布路由和 roomRenderer。矩形和梯形共用 standard-canvas 和 useRoom，分别挂载。三种梯形切换时保留同一个实例。
- 新增物件时先定义对象数据与摆放规则，再接入 objectService、命中和操作逻辑、渲染及回焦范围。按需求单独接入 3D。
- 新增工具栏动作时在模块内部绑定，页面无需增加画布引用。
- 使用支持 TypeScript 类型擦除的 Node 运行 `node --test tests/indoor.test.mjs tests/outdoor.test.mjs`。
- 每次修改组件挂载、视口或输出逻辑后，使用 HBuilderX 编译微信小程序。进入绘图后先检查未触摸的首帧，再验证五种户型、物件增删、自由绘制闭合与撤销、预览返回、表单回填与再次编辑。仅验证计算函数无法覆盖首次绘制时机。
