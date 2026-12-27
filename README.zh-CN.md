# StillTally · 原片核对

[English](README.md) · 简体中文 · [参与贡献](CONTRIBUTING.md) · [MIT](LICENSE)

把相册从旧电脑搬到移动硬盘后，怎么知道哪张漏了？StillTally 会读取两边的文件内容，列出没找到的原件、同名冲突、改名后的位置和无法核实的文件。

**[在线体验示例相册](https://liuzhiqiang2024-maker.github.io/StillTally/?lang=zh#demo)**　·　[核对自己的文件夹](https://liuzhiqiang2024-maker.github.io/StillTally/?lang=zh)　·　[下载离线版](https://github.com/liuzhiqiang2024-maker/StillTally/releases/latest/download/StillTally.html)

示例相册无需授权读取个人文件。网页版从 GitHub Pages 加载，文件核对全程在本机完成。处理私人相册时，可以直接下载单个 HTML 文件，断网后双击使用。无需安装或注册。

示例里的 `Coast.png` 在两个相册里各有一份，备份盘只存了一份。[你希望看到提醒吗？在讨论区回一个字母就能告诉我们。](https://github.com/liuzhiqiang2024-maker/StillTally/discussions/1)

![两个独立目录的选择页面](docs/start.png)

## 用一分钟试试

1. 保存 [StillTally.html](https://github.com/liuzhiqiang2024-maker/StillTally/releases/latest/download/StillTally.html)，或在 [index.html](index.html) 的 GitHub 文件页点击 **Download raw file**。不要直接保存 GitHub 的代码展示页。
2. 用较新的桌面版 Edge / Chrome 打开下载的 HTML，点击 **试试示例相册**。这会在本地临时生成 11 个源文件和 10 个备份文件，实际跑一遍核对。
3. 在「待确认」里点击 `River.png`。两份文件同名但内容不同。另一条 `Dawn.png` 没有找到原件副本。

![两张文件名相同、内容不同的示例画面](docs/compare.png)

## 核对自己的照片

左侧选择已导出的原始相册，右侧选择独立的硬盘、另一份本地目录或电脑能访问的 NAS 目录，然后点击「开始核对」。支持的浏览器还可以拖入文件夹。部分浏览器会把目录选择称为“上传”，程序仅在本机读取文件。使用文件列表兼容模式时浏览器不提供完整路径，请自行确认两边没有指向同一目录或互相包含。

- 先解压相册，下载云端原件，保证磁盘可读。核对期间不要同步、移动、编辑文件或拔盘。
- 点任意记录查看相对路径、候选文件和依据。浏览器支持的部分照片与视频可直接预览。
- 点击「保存结果页」可离线重新打开和筛选，里面不含照片像素或视频流。点击「导出全部 CSV」保留详细清单。「复制摘要」只复制统计信息。
- **清单和保存的结果页含私人信息**，包括名称、相对路径、时间、指纹或配对标识。请勿提交到 GitHub。附带的所有项目截图都使用内置示例。

![示例核对结果](docs/results.png)

## 如何读懂结果

| 标记 | 含义 |
| --- | --- |
| 原位一致 | 相对路径、大小和内容指纹都相同 |
| 改名或移动 | 其他路径存在相同内容。原路径有另一份不同文件时另行提示 |
| 同名不同内容 | 没找到内容相同的文件，但有同名候选。补拷时注意避免覆盖 |
| 未找到原件 | 在本次列出的备份媒体中没有找到相同内容。转码或元数据改写也会导致差异 |
| 无法确认 | 空文件、文件变更、权限或读盘问题需要人工核实 |
| 备份侧另列 | 未与源内容匹配的备份，包括同名冲突的另一方。可能是唯一副本 |

文件按内容匹配。原目录有三份相同照片时，一份备份就能让这三条都匹配。因此界面还显示**去重后的内容数**和重复组详情。只想看需要补查的文件时，使用「待确认」或「未找到」并导出当前筛选。

## 边界

- 核对浏览器实际列出的支持媒体。包括 JPEG、PNG、HEIC、AVIF、RAW、MOV、MP4 等，[完整列表](src/core.js) 见 `photos` 和 `videos`。不含 AppleDouble 的 `._` 文件、归档内部、云端账户、JSON / XMP、相册关系、目录权限和编辑记录。
- 对两边的可读文件逐字节读完。8 MiB 以内计算 SHA-256。更大文件计算顺序排列的固定 8 MiB 原始分块摘要的 SHA-256。两种指纹有不同前缀，后者与常规整文件哈希不同。按文件数保存清单，大库可能受浏览器内存限制。
- 只检查部分格式的明显头部或长度异常。不能检测所有损坏，也无法证明文件一定能播放。压缩、重新编码或调整 EXIF 后的相似图片不做模糊合并。
- 尝试用 JPEG / HEIC 等图片与 MOV / MP4 视频的 [Apple 配对标识](https://developer.apple.com/documentation/avfoundation/avcapturephotosettings/livephotomoviemetadata) 关联实况照片。同目录同名推测单独标注。未识别的配对、被剥离的元数据或非标准布局可能遗漏，自动化配对测试使用合成元数据。
- 目录读取并非原子快照。支持文件句柄时会复查大小和修改时间。扫描中新增的文件可能看不到。使用文件列表兼容模式时，每次核对请重新选择两份目录。

**即使全部匹配，也不能据此删除原件。** 核对无法证明源端已完整导出、两份副本位于不同物理介质，或未来一定可恢复。请保留独立副本并实际抽查恢复。

## 分享使用体验

如果你用过手机导出的相册、移动硬盘或 NAS，[欢迎反馈最难核对的一步](https://github.com/liuzhiqiang2024-maker/StillTally/issues/new?template=feedback.yml)。尤其想了解实况照片配对、改名和整理目录时遇到的情况。请只使用虚构的文件名和数量，不要公开私人照片、真实路径、配对标识或结果页。

## 开发

运行应用无需 Node。改源码时建议使用 Node.js 24。构建与单元测试只使用标准库。

```sh
node tools/build.cjs
node tools/build.cjs --check
node --test tests/*.test.cjs
```

浏览器验收、CSV 字段和提交流程见 [CONTRIBUTING.md](CONTRIBUTING.md)。
