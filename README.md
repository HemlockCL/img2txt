# img2txt · 图片转字符画

把一张图片或一段视频转换成等宽字符画，可以复制、下载为 `.txt`、导出黑白或彩色图片，或导出字符画视频。纯前端实现，图片和视频只在浏览器里处理，不会上传到任何地方。

**在线使用：<https://hemlockcl.github.io/img2txt/>**

## 本地使用

直接用浏览器（推荐 Chrome 或 Edge）打开 `index.html`，不需要安装任何东西。

## 功能

- 输入：点击选择、拖拽，或 Ctrl+V 粘贴图片；支持静态 JPG / PNG / WebP / BMP（HEIC 会提示先转换为 JPG），以及 MP4 / WebM 视频（浏览器能解码时也支持 MOV）
- 宽度：预设 60 / 100 / 150 / 200 / 300 / 400 个字符，或用滑块在 20～400 之间任选（拖动时实时更新）；宽度 300 以上导出视频时字符会比较小
- 字符集：短阶梯、长阶梯、方块，或自定义（按从浅到深输入，至少 2 个字符，不能含全角字符）
- 反转明暗（贴到深色背景时使用）、Floyd–Steinberg 抖动
- 彩色：每个字符用原图对应格子的平均颜色绘制，背景跟随反转开关；字符本身与黑白模式相同，复制和 `.txt` 仍是纯文本
- 边缘模式：在轮廓处用 `_` `|` `/` `\` 沿方向描线，可调边缘阈值，可选“仅轮廓”线稿风格
- 自动增强对比度，另有亮度、对比度、伽马、锐化四个滑块可以微调，配有重置按钮
- 查看方式：适应窗口，或原始大小（100% / 200% / 300% / 400% 缩放，可滚动查看细节）；预览画在 canvas 上，每个格子对齐设备像素，与导出的图片字形一致
- 输出：复制，下载 `原图名.txt`，或下载图片 `原图名.png` / `.jpg` / `.webp`（1× / 2× / 3×，与预览一致，过大时自动降低倍数）；粘贴的图片文件名为 `ascii-art`；`.txt` 保留行尾空格，换行符用 LF
- 视频：载入后直接播放字符画版本（静音、循环），可播放 / 暂停 / 拖动，调参实时生效；复制、`.txt`、下载图片作用于当前画面
- 导出视频：浏览器支持时输出 MP4，否则 WebM，可选 12 / 24 / 30 fps；实时录制，可取消，最长 60 秒，最长边不超过 1920 像素，不含声音
- 手机端可用：窄屏下控制面板在上、字符画在下
- 中英文界面切换（默认中文），不保存任何设置

## 部署到 GitHub Pages

1. 新建一个 GitHub 仓库（例如 `img2txt`），把 `index.html`、`style.css`、`core.js`、`app.js` 放在仓库根目录并推送
2. 打开仓库的 **Settings → Pages**
3. 在 **Build and deployment** 下，Source 选 **Deploy from a branch**，Branch 选 `main`，目录选 `/ (root)`，点击 Save
4. 一两分钟后，页面会出现在 `https://<你的用户名>.github.io/img2txt/`

不需要配置 GitHub Actions。

## 代码结构

- `index.html`：页面结构
- `style.css`：样式
- `core.js`：转换核心，纯函数、不依赖 DOM。作为普通 `<script>` 引入（挂到 `window.Img2txtCore`，保证直接打开 `index.html` 也能用），在 Node 中通过 `module.exports` 加载
  - `convertGrid(sample, opts, range?)`：采样网格 `{ gray, alpha, r?, g?, b?, cols, rows }` + 选项 → 字符行；`range` 是可选的自动对比度区间
  - `stretchRange` / `smoothRange`：自动对比度区间的计算和视频帧间平滑
  - `cellColors(sample, opts)`：彩色模式下每格的颜色
  - `classifyMedia(file)`：判断文件是图片、视频、HEIC 还是不支持
  - `imageFormat`、`framePlan`、`videoLayout`、`pickRecorderFormat`：图片格式、视频导出的帧计划、画布尺寸和录制格式
  - `validateRamp(text)`：校验自定义字符集
  - `pngLayout(...)`：计算导出图片（PNG / JPG / WebP）的画布尺寸、格子大小和颜色
  - `previewLayout(...)`：计算页面预览画布的尺寸和格子大小（适应窗口 / 原始大小与缩放，按设备像素取整，超出画布上限时降级）
  - `atlasChars(lines)`、`blockRect(ch, cellW, cellH)`：字形图集需要的字符，以及方块字符在格子里的整像素矩形
  - `normalizeWidth(value)`、`WIDTH_MIN` / `WIDTH_MAX` / `WIDTH_PRESETS` / `WIDTH_DEFAULT`：宽度的范围、预设和规整（任意输入 → 20～400 的整数）
- `app.js`：Canvas 采样、图片与视频绘制、视频播放与录制、界面状态与事件
- `test/`：转换核心的测试

## 测试

需要 Node 18 以上，不需要安装依赖：

```
node --test "test/*.test.js"
```
