# 影像扫描模拟器

给影像技师练习 X 线、CT 和 MRI 检查操作的网页模拟操作台，中英双语。正式网站：https://scan.biomedcloud.org

A bilingual (Chinese and English) practice console for radiographers, covering X-ray, CT and MRI.

从核对患者、摆位和定位，到设置参数、扫描和判断图像，每一步都有评分。有教学、练习和考核三种方式，可选 GE、西门子、飞利浦和联影四家的操作习惯。

> 仅用于教学，不能用于诊断，也不能指导真实患者的检查。病例均为虚构。各厂家的参数名称按公开资料整理，没有经过厂家核对。

## 目录
- `web/`：网页，不需要编译。`sim.js`、`ct-sim.js`、`xr-sim.js` 生成图像，`data.js`、`regions.js`、`vendors.js`、`ct-data.js`、`xr-data.js` 是部位、病例和厂家参数，`en.js` 是英文文字，`ph/` 是虚拟人体，`img/` 是图片。
- `server/`：账号、学习记录和成绩的接口（FastAPI 和 SQLite）。
- `tests/`：接口测试。

## 本地运行
只看网页（没有账号，记录存在浏览器里）：`python3 -m http.server 8000 -d web`，再打开 http://localhost:8000 。

## 首次部署
1. 在一台装好 Docker 的 Linux 主机上放好本仓库，开放 80 和 443 端口。
2. 把 `scan.biomedcloud.org` 的 A 记录指向主机的固定 IP。
3. `mkdir -p data && sudo chown 10001 data`
4. 复制 `.env.example` 为 `.env`，填入 `openssl rand -hex 24` 生成的安装口令，并 `chmod 600 .env`。
5. `docker compose up -d --build`，打开 https://网址/#/setup ，用安装口令建立管理员。
6. 清空 `.env` 里的 `SETUP_TOKEN`，再运行一次 `docker compose up -d`。

## 更新
替换文件后运行 `docker compose up -d --build`。`data/` 不要覆盖。

## 备份和恢复
程序每天在 `data/backups/` 留一份备份，保留 14 份。这些备份和数据库在同一块磁盘上，所以还要打开主机的自动快照。
恢复：`docker compose stop app`，用备份替换 `data/mri.db`，删除 `data/mri.db-wal` 和 `data/mri.db-shm`，再 `docker compose start app`。

## 权限和限制
- 默认只有本人和带教老师能看成绩。管理员可在“学员”页改为全科可见。
- 管理员能更改学员的带教老师，因此也能让自己看到成绩。
- 分数在浏览器里计算，懂技术的人可以伪造，不适合单独作为正式资质考试的依据。

## 测试
`pip install pytest httpx -r server/requirements.txt && pytest tests`

## 数据来源和许可
虚拟人体由以下公开影像经过重采样、组织分类等处理得到，均为 CC BY 4.0，使用时请保留署名：
- CT 和 X 线：[TotalSegmentator CT 数据集 2.0.1](https://zenodo.org/records/10047292)，Wasserthal J 等
- 腰椎 MRI：[SPIDER 腰椎 MRI 数据集](https://zenodo.org/records/10159290)
- 颈椎、膝、肩、上腹部、盆腔 MRI：[TotalSegmentator MRI 数据集](https://zenodo.org/records/22688334)
- 头部血管：[IXI TOF-MRA 影像及血管标注](https://zenodo.org/records/17100418)

头部 MRI 来自 ICBM 152 Nonlinear Asymmetrical template 2009c（Fonov V 等），许可以原发布方为准。参数依据的来源见网站的“数据来源”页。
