# Journal Info of Enterscholar

在 Zotero 7 中查询期刊详细信息的插件，由[恩特学术](https://enterscholar.com)提供数据支持。

## 功能

- 在右侧面板中自动根据当前条目的出版物名称查询期刊信息
- 显示 JCR 影响因子、SJR、H-Index、中科院分区等核心指标
- 展示来自 Crossref、OpenAlex、DOAJ、Scimago、JCR、中科院分区、SciRev 等多个数据源的详细信息
- 审稿周期、APC 费用等实用信息一览

## 安装

1. 从 [Releases](https://github.com/young-bo-i/zotero-enterscholar-journal/releases) 页面下载最新的 `enterscholar-journal.xpi`
2. 打开 Zotero 7 → 工具 → 插件
3. 点击齿轮图标 → 从文件安装插件
4. 选择下载的 `.xpi` 文件

## 使用

1. 安装后，在 Zotero 设置中找到「期刊信息 - 恩特学术」，登录恩特学术账号
2. 选中任意包含出版物信息的文献条目
3. 右侧面板的「期刊信息」区域将自动查询并展示该期刊的详细数据

## 开发

```bash
# 构建 XPI
bash build.sh
```

## License

MIT
