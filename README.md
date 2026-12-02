# img2txt · 图片转字符画

把一张图片转换成等宽字符画，可以复制、下载为 `.txt` 或导出 PNG 图片。纯前端实现，图片只在浏览器里处理，不会上传到任何地方。

**在线使用：<https://hemlockcl.github.io/img2txt/>**

## 本地使用

直接用浏览器（推荐 Chrome 或 Edge）打开 `index.html`，不需要安装任何东西。

## 功能

- 输入：点击选择、拖拽，或 Ctrl+V 粘贴；支持静态 JPG / PNG / WebP / BMP（HEIC 会提示先转换为 JPG）
- 宽度：60 / 100 / 150 / 200 个字符
- 字符集：短阶梯、长阶梯、方块，或自定义（按从浅到深输入，至少 2 个字符，不能含全角字符）
- 反转明暗（贴到深色背景时使用）、Floyd–Steinberg 抖动
- 边缘模式：在轮廓处用 `_` `|` `/` `\` 沿方向描线，可调边缘阈值，可选“仅轮廓”线稿风格
- 自动增强对比度，另有亮度、对比度、伽马、锐化四个滑块可以微调，配有重置按钮
- 查看方式：适应窗口，或原始大小（可滚动查看细节）
- 输出：复制，下载 `原图名.txt`，或下载 `原图名.png`（1× / 2× / 3×，颜色跟随反转开关，过大时自动降低倍数）；粘贴的图片文件名为 `ascii-art`；`.txt` 保留行尾空格，换行符用 LF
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
  - `convertGrid(sample, opts)`：采样网格 `{ gray, alpha, cols, rows }` + 选项 → 字符行
  - `validateRamp(text)`：校验自定义字符集
  - `pngLayout(...)`：计算导出 PNG 的画布尺寸、格子大小和颜色
- `app.js`：Canvas 采样、PNG 绘制、界面状态与事件
- `test/`：转换核心的测试

## 测试

需要 Node 18 以上，不需要安装依赖：

```
node --test "test/*.test.js"
```
