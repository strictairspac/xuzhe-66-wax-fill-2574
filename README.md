# 烛屿手作·蜡牌接浇排程

烛屿手作的接浇台 9 点迎来两盘凝好底蜡的蜡牌：云纹长牌 6 件做 3 分钟、最晚 09:04 收工，冬青方牌 1 件做 2 分钟、最晚 09:02 收工。一张台一次做一盘、中途不停，晚于最晚收工的盘整盘都要修边。工作台帮师傅排出接浇顺序：先让要修边的件数最少，再让最迟那盘少晚几分钟。

## 业务模块

1. 接浇排程
2. 蜡盘清册
3. 接浇工作台
4. 交接班

核心数据包括 蜡盘批次、接浇顺序、修边清单。

## 浏览器计算

一张台同一时刻只浇一盘，开工后中途不停。对未开工的盘枚举先后次序：先比整盘修边的总件数，再比最迟盘晚收工的分钟数，取最优开工。已开工的盘占住台位，其余盘照实际收工时刻重排。

排程、台位时钟与记件都保存在当前站点的浏览器存储。开工时刻一经锁定，断网恢复后沿用原开工时刻；收工上报可重试，记件按已收盘的盘数汇总，不重复计件。每次开工、收工和手动重排都会留下排程快照，交接班页把预计要修和已做完要修的盘分开列，签发后可导出 JSON 凭证。首次打开时装载样例，刷新时保留浏览器状态。

## 使用方式

```sh
docker compose up -d --build --wait
```

访问 http://localhost:18850。可在命令前添加 `FRONTEND_PORT=其他端口`。容器运行生产版静态页面，NGINX 对前端路由做回落。结束使用后执行 `docker compose down`。

本地开发使用 Node.js 22.23.4。执行 `npm ci` 和 `npm run dev`，生产构建执行 `npm run build`。

| 演示身份 | 维护蜡盘清册 | 开工/收工 | 重排 | 签发 | 导出签发凭证 |
|---|---|---|---|---|---|
| 录入员 | 是 | 是 | 是 | 否 | 是 |
| 复核员 | 否 | 否 | 是 | 是 | 是 |
| 访客 | 否 | 否 | 否 | 否 | 否 |

这些身份用于离线演示流程和页面权限。同一浏览器站点上的人可通过页面切换身份，生产部署需要另行引入身份验证才能强制实施访问控制。

## 业务演练

1. 09:00 两盘底蜡凝好：云纹长牌 6 件、冬青方牌 1 件登记入册。
2. 排出顺序：长牌先浇 3 分钟，方牌 09:03 接上。
3. 长牌 09:00 开工占台，开工时刻锁定，断网恢复后沿用。
4. 09:03 长牌收工记 6 件，方牌照实际收工时刻重排。
5. 方牌 09:05 收工，晚 3 分钟，整盘 1 件转修边。
6. 交接班分清预计要修与已做完要修的盘。

## 技术栈

Vue 3.5.47, Vue Router 5.6.1, Pinia 4.1.0, Element Plus 2.14.9, Vite 8.4.1, TypeScript 6.0.3, Node.js 22.23.4, Web Storage, NGINX, Docker Compose

## 目录结构

```text
src/                         浏览器端应用
  main.ts                    挂载 Vue、Pinia、路由和 Element Plus 组件
  Shell.vue                  全局导航与演示身份切换
  router.ts                  四个业务页面的路由与默认跳转
  store.ts                   Pinia 工作区状态与更新订阅
  library.ts                 Element Plus 按钮与状态标签封装
  library-components.d.ts    全局组件的模板类型声明
  domain/                    本项目的业务数据和计算
    records.ts               「蜡盘清册」的录入字段与初始样例
    plan.ts                  单台排程、照实际收工重排与修边清单演算
  pages/                     路由页面
    Overview.vue             「接浇排程」的时序图与当前进度
    Records.vue              「蜡盘清册」的维护、检索和分组筛选
    Workbench.vue            「接浇工作台」的台钟、开工收工与重排
    Handoff.vue              「交接班」的修边清单、签发与凭证下载
  components/                跨页面的界面组件
    FieldInput.vue           按字段类型显示数值、文本或选项输入
    MetricsStrip.vue         显示关键指标及读数口径
    PlotPanel.vue            把计算结果绘制成条形图或几何图
    RecordEditor.vue         编辑记录与确认删除
    RecordTable.vue          显示业务明细并进入编辑
    ResultPanel.vue          组织计算结论、指标、图表与逐项发现
    SectionHead.vue          统一页面标题与操作区
  core/                      共享数据模型与本地工作流
    types.ts                 录入记录、计算结果、快照、台位和身份类型
    workspace.ts             项目信息、路由路径、角色权限与数字显示
    state.ts                 协调记录更新、开工收工、重排与交接签发
    storage.ts               站点隔离存储、样例装载与读写保护
    validation.ts            字段范围、时刻格式、选项和输入转换规则
    records.ts               记录查找、分组与选样
    exports.ts               创建和下载交接 JSON
  styles/                    界面样式
    base.css                 配色、字体、表单元素与通用样式
    layout.css               导航、页面栅格和响应式布局
    results.css              指标、分析图、接浇顺序和复核结果的样式
brief.json                   场景信息、页面标题、主题色与演示流程
index.html                   Vite 应用入口文档
package.json                 运行脚本与锁定的直接依赖
package-lock.json            npm ci 使用的完整依赖锁
vite.config.ts               Vue 插件及生产构建配置
tsconfig.json                TypeScript 和 Vue 模板类型检查配置
Dockerfile                   Node.js 构建与 NGINX 静态发布
compose.yaml                 前端服务、监听端口与健康检查
nginx.conf                   静态资源缓存、健康检查和前端路由回落
.env.example                 前端端口 FRONTEND_PORT 的配置样例
```
