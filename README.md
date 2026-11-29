# Kotisaari · 科蒂萨里岛

这是一个可以步行探索的 Three.js 场景，取景自芬兰罗瓦涅米的科蒂萨里岛。岛形、内塘和红色木屋按夏季航拍照片在 Blender 中重建。你可以先从空中看清岛的轮廓，再走进庭院，沿岸观察树影和云层在水面上的倒映。

![WebGPU 实时渲染。左侧为全岛航拍，右侧为树丛间的红色木屋和庭院。](docs/kotisaari-preview.webp)

## 本地运行

需要 Git、Node.js 和 npm。以下命令已在 Node.js 24 上验证。岛屿模型和贴图都随仓库提供。

```sh
git clone https://github.com/shaonianla1997/Kotisaari.git
cd Kotisaari
npm ci
npm start
```

启动后打开 [本地场景](http://127.0.0.1:4173/)。默认使用 WebGPU，浏览器也可以通过 WebGL 2 运行。要比较两种渲染效果，可打开 [WebGL 2 模式](http://127.0.0.1:4173/?backend=webgl)。

## 探索小岛

| 操作 | 控制方式 |
| --- | --- |
| 环绕观察 | 拖动旋转，滚轮缩放，按住右键拖动平移。底部可切换全岛、木屋庭院和内塘。 |
| 步行漫游 | 点击「步行漫游」，或直接按 W、A、S、D 进入。W/S 前进后退，A/D 左右平移，移动鼠标转向。 |
| 触屏漫游 | 点击「步行漫游」，按屏幕方向键移动，拖动画面转向。 |
| 返回观察视角 | 按 Esc 或点击「退出漫游」，回到进入漫游前的机位。 |

## 渲染实现

- **岛屿与植被**使用 Blender 导出的 GLB。WebGPU 模式用 Three.js r187 的 Meshlet 管线绘制地形、建筑和树冠，草簇与灌木使用实例化绘制。打开「渲染设置」可以显示几何簇并查看提交的三角形数。[模型加载](src/island.js)
- **水面**使用 Three.js Shading Language（TSL）编写。风力改变波纹对平面反射的扰动，河床深度控制浅滩与深水的颜色。可以在同一机位拖动风力滑块，观察倒影的变化。[水面着色器](src/water.js)
- **光照**从同一份全天空照片生成可见背景和 HDR 环境光，让天空中的太阳与木屋投影方向一致。WebGPU 模式下可以开关屏幕空间全局光照（SSGI），比较间接光对庭院阴影的影响。[光照与后处理](src/lighting.js)

## 素材与许可

- 天空取自 *Kloofendal 48d Partly Cloudy (Pure Sky)*，由 Greg Zaal 拍摄、Jarod Guest 编辑，采用 CC0。[Poly Haven 素材页](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)
- 岸边草簇 *Wet-bank Grass B* 的几何体改编自 Intel Sample Library 的 *Jungle Ruins*（2024）。原作署名为 Cristiano Siqueira、Charlene Teets、Sebastian Herholz、Anton Sochenov 和 Anton Kaplanyan。[Intel 素材库](https://www.intel.com/content/www/us/en/developer/topic-technology/graphics-research/samples.html) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Three.js 采用 MIT 许可证。[Three.js 许可证](https://github.com/mrdoob/three.js/blob/r187/LICENSE)

本仓库的项目代码与原创模型部分尚未指定许可证。
