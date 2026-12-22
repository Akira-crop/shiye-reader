# 拾页 · AI 阅读器

拾页是一款在本机运行的中文阅读器，支持 **EPUB、TXT 和 Markdown**。读到有疑问的句子，可以选中原文直接提问，也可以划线、写笔记，读完后把摘录和对话一起导出。无需配置 AI 就能阅读和做笔记。

![暖杏主题下的三栏阅读界面，左侧为目录，中间为正文，右侧为 AI 伴读](docs/screenshots/reader.png)

## 快速开始

安装 Node.js 24 和 npm。Windows 用户可以下载仓库 ZIP，解压后双击 **启动拾页.cmd**。首次运行会安装依赖并构建应用。也可在终端执行以下命令。

```sh
git clone https://github.com/Akira-crop/shiye-reader.git
cd shiye-reader
npm ci
npm run build
npm start
```

打开 [本机阅读器](http://127.0.0.1:4173/)，点击「导入书籍」或把文件拖入窗口。书架保存导入时的副本，原文件保持不变。默认书架为空，若希望首次启动时导入指定 EPUB，可在本地 `.env` 中设置 `READER_BOOK`。按 Ctrl + C 停止服务。

## 功能预览

截图使用专为演示编写的《城市观鸟手记》片段，书籍和示例对话未预装。

### 选中原文，接着问

选中一句话，点击「问 AI」。伴读面板会引用这句话，并在问题上方显示使用的原文范围。可以继续追问，也可以让 AI 总结章节或出题自测。

![选中关于鸟鸣节奏的句子，伴读面板用短鸣和停顿解释比喻](docs/screenshots/companion.png)

### 划线和笔记

选中正文后点击「划线」或「笔记」。点击左侧的摘录可以跳回原文。「导出笔记与对话」会将本书的摘录、想法和问答保存为 Markdown 文件。

![豆绿主题下的高亮选文、读书笔记和导出按钮](docs/screenshots/notes.png)

### 专注阅读和排版

专注模式可收起两侧面板。点「Aa」切换暖杏、豆绿、素白和雾蓝四种浅色主题，调整字体、字号、行距和正文宽度。插图可点击放大，脚注支持跳转和返回。

![雾蓝主题的专注阅读界面与字号、行距、宽度设置](docs/screenshots/appearance.png)

## 阅读快捷键

| 操作 | 快捷键 |
| --- | --- |
| 搜索全书 | Ctrl + F |
| 上一章、下一章 | ←、→ |
| 上下滚屏 | Page Up、Page Down |
| 退出专注阅读或关闭阅读弹层 | Esc |
| 发送、换行 | Enter、Shift + Enter |

左下角表示全书按正文长度估算的位置，底部滑块表示本章滚动位置。字号和窗口尺寸变化时，恢复位置可能有小幅偏差。

## 本地数据与 AI 服务

浏览器在这个地址的 IndexedDB 中存放书籍、书签、笔记和对话，在 localStorage 中保存进度与偏好。建议固定浏览器和地址，避免无痕模式。清理站点数据会丢失本地记录。导出文件适合查阅，暂不支持还原为书签和笔记。

默认调用已登录的 Codex CLI，沿用账号额度。阅读、搜索、划线和写笔记不请求模型。发送问题或点击快捷提问时，会将书名、章节名、问题、节选、选文和本书最近最多 6 轮对话的部分内容发送给选定服务。选文最多取 4500 字符，另取约 2200 字符上下文。普通问答使用阅读位置附近最多 6500 字符，章节概览最多约 16000 字符，长章分 10 段取样。回答可能有误，请以原文为准。

服务器以临时目录、只读沙箱和临时会话调用 Codex，禁用 shell、插件、子代理和搜索，跳过用户配置。换电脑后可运行 `codex login status` 检查登录，必要时使用 `codex login`。若未被识别，可配置 READER_CODEX 指向 codex.exe 的绝对路径。

要切换服务，可在项目根目录复制 `.env.example` 为 `.env` 并修改，重启服务后在输入框底部切换。密钥只填在本机 `.env` 中。不要在示例文件、截图、问题报告或提交记录中放入密钥、私人路径、原书或阅读记录。

| 服务 | 配置 |
| --- | --- |
| Ollama | 先启动本地服务，默认连接 127.0.0.1 的 11434 端口，模型由 OLLAMA_MODEL 指定，默认 qwen3:4b |
| 自定义 API | AI_BASE_URL 填兼容服务的基础地址，程序追加 /chat/completions。另填 AI_MODEL 和所需的 AI_API_KEY |

## 开发与测试

开发模式和正式模式使用相同端口，请先关闭现有服务。完成快速开始中的依赖安装后，可以运行测试并启动开发服务器。

```powershell
npm test
npm run dev
```

修改源码后需运行 `npm run build` 重新构建正式版本。

- src/books.ts 负责解包、目录、正文清理、本地存储和学习记录导出。
- src/main.tsx 负责书架、阅读位置、正文、搜索与标注。src/Companion.tsx 和 src/context.ts 负责伴读界面及文本选取。
- server.mjs 和 teacher.mjs 提供本机服务及模型适配。自动化测试使用模拟接口，运行测试不会请求云端模型。

EPUB 按 spine 顺序与正文标题重排，支持常见图片、表格、代码和书内链接。为统一阅读样式会过滤出版方脚本、样式和外链图片。固定版式、复杂公式和互动内容可能无法正确还原。解压内容合计上限 320 MB。TXT 按中文章标题切分，Markdown 按一级标题切分。

## 设计参考

调研了 [Readest](https://github.com/readest/readest) 的阅读样式和专注阅读功能、[Koodo Reader](https://github.com/koodo-reader/koodo-reader) 的书架与标注体验，以及 [Foliate JS](https://github.com/johnfactotum/foliate-js) 的解析和渲染分层。项目使用 React、TypeScript、fflate、DOMPurify 和 IndexedDB 自行实现阅读界面与数据处理。
