# img2txt · 图片转字符画

把一张图片转换成等宽字符画，可以复制或下载为 `.txt`。纯前端实现，图片只在浏览器里处理，不会上传到任何地方。

**在线使用：<https://hemlockcl.github.io/img2txt/>**

## 本地使用

直接用浏览器（推荐 Chrome 或 Edge）打开 `index.html`，不需要安装任何东西。

## 功能

- 输入：点击选择、拖拽，或 Ctrl+V 粘贴；支持静态 JPG / PNG / WebP / BMP
- 宽度：60 / 100 / 150 / 200 个字符
- 字符集：短阶梯、长阶梯、方块
- 反转明暗（贴到深色背景时使用）、Floyd–Steinberg 抖动
- 自动增强对比度，另有亮度、对比度、伽马、锐化四个滑块可以微调，配有重置按钮
- 输出：复制，或下载 `原图名.txt`（粘贴的图片下载为 `ascii-art.txt`）；保留行尾空格，换行符用 LF
- 中英文界面切换（默认中文），不保存任何设置

## 部署到 GitHub Pages

1. 新建一个 GitHub 仓库（例如 `img2txt`），把 `index.html`、`style.css`、`app.js` 放在仓库根目录并推送
2. 打开仓库的 **Settings → Pages**
3. 在 **Build and deployment** 下，Source 选 **Deploy from a branch**，Branch 选 `main`，目录选 `/ (root)`，点击 Save
4. 一两分钟后，页面会出现在 `https://<你的用户名>.github.io/img2txt/`

不需要配置 GitHub Actions。

## 代码结构

- `index.html`：页面结构
- `style.css`：样式
- `app.js`：分为三部分
  - 图像处理纯函数：`autoStretch`、`sharpen`、`processGray`、`mapToChars`，输入输出都是数组，不依赖 DOM
  - Canvas 采样：`resizeTo`、`sampleImage`
  - 界面状态与事件

## 下一版计划

自定义字符集、手机端适配、边缘模式（沿轮廓使用 `/ \ | _`）、导出 PNG。
