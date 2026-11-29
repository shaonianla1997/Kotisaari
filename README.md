# Kotisaari

Three.js r187 实时场景。岛屿模型位于 `assets/Kotisaari_Land.glb`，天空贴图和河床数据也在 `assets/`，随仓库一起提交。克隆后可在仓库根目录运行以下命令。

```sh
npm ci
npm start
```

打开 [本地场景](http://127.0.0.1:4173/)。可用环境变量 `PORT` 更改端口。

- 默认机位对齐 Blender 夏季航拍相机。底部可以切换庭院与内塘视角。
- 点击「步行漫游」或直接按 WASD，可从木屋庭院以第一人称行走。W 前进、S 后退、A 左移、D 右移，鼠标转向；未锁定鼠标时按住画面拖动转向。Esc 或「退出漫游」恢复进入前的机位。触屏可用屏幕上的 WASD 和拖动转向。
- WebGPU 路径用官方 `MeshletDrawingPipeline` 绘制地形、建筑、道具与树冠。GLB 的线性顶点色经 TSL 属性读取，共享树冠经过保覆盖率的叶片简化。低矮灌丛和草簇采用双面实例化绘制。
- 河面与内塘共用动态 TSL 水面，波面法线扰动实时平面反射。河床深度图取自配套 Blender 工程，控制近岸水色。
- 天空采用 Greg Zaal 拍摄、Jarod Guest 编辑的实拍全景（CC0）。4K 可见天空与 512 像素宽的 HDR 光照贴图由同一份原始 HDRI 转换，太阳方向与场景阴影对齐。[Kloofendal 48d Partly Cloudy (Pure Sky) · Poly Haven](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)
- 正常视图使用环境光照、方向光阴影、SSGI 和时域抗锯齿。渲染设置可独立比较 SSGI、查看 Meshlet 簇和 GPU 计数、调节风力。
- WebGL 2 兼容模式保留水面、阴影、环境光照和实例化植被。可访问 [兼容模式](http://127.0.0.1:4173/?backend=webgl) 进行检查。

[Three.js MeshletDrawingPipeline](https://threejs.org/docs/pages/MeshletDrawingPipeline.html) · [Three.js SSGINode](https://threejs.org/docs/pages/SSGINode.html)

