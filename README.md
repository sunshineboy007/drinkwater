<p align="center">
  <img src="assets/yinshan-icon.png" width="96" alt="饮山应用图标">
</p>

<h1 align="center">饮山</h1>

<p align="center">在桌面轻点一下，记一杯水。每周一，收一封狐狸从山里寄来的信。</p>

<p align="center">
  <strong><a href="https://github.com/sunshineboy007/YinShan/releases/download/v1.8.3/YinShan-v1.8.3.apk">下载 Android 安装包 v1.8.3</a></strong>　｜
  <a href="https://github.com/sunshineboy007/YinShan/releases/tag/v1.8.3">本版更新与文件校验</a>　｜
  <a href="docs/guide.md">使用指南</a>　｜　
  <a href="https://github.com/sunshineboy007/YinShan/issues">反馈问题</a>
</p>

<p align="center">无需注册　｜　离线记水　｜　<a href="LICENSE"><strong>源码公开，仅限非商业使用</strong></a></p>

**未经相关权利人事先书面许可，源码、APK、原创素材及修改版均不可用于商业用途。**

不得出售源码或安装包、付费上架、接入广告或内购变现，也不得用于商业产品或有偿交付。修改、换名或重新打包后仍须遵守[非商业使用许可](LICENSE)。

![饮山日景，从左至右为我的、饮山记、山野图鉴和喝水提醒](docs/preview/day.png)

饮山是一款 Android 喝水提醒应用。平时用桌面小组件就能记录，想歇一会儿时，可以打开湖边的山水，听溪流、看鱼群游过，或者翻翻上周的明信片。

*A local-first Android water tracker with a home screen widget, smart reminders, nature sounds and weekly postcards.*

## v1.8.3 ｜ 翻页与手势

在「我的」里打开一项设置，详情会从右侧滑入。从屏幕左侧向右滑，或按系统返回键，就能回到刚才读到的位置。只想看一眼上一页，轻轻拖开一点再松手，详情就会回到原位。

「饮山记」切换周、月时，旧图先淡出，新图再显示，日均饮水量随之变化。初次打开「山野图鉴」时，山水画卷展开，动植物逐行出现。进入静境，按钮和数字渐渐隐去，湖边的场景仍在继续。

想少看一些动画，可以在「我的 → 场景动效」选择「轻柔」或「静止」。省电模式只保留短暂淡化，开启系统减弱动态效果后会关闭页面过渡。

## 第一次用饮山

使用 Android 7.0 及以上的 ARM 手机，下载上方的 APK，打开文件安装。第一次进入时，给狐狸取个名字，设好每天的目标和常用杯量。长按桌面空白处，在小组件里找到「饮山 · 喝水」，把 4×2 小组件拖到桌面。

| 想做什么 | 在哪里操作 |
| --- | --- |
| 记一杯水 | 轻点桌面或首页的水滴。杯量用错了可以撤销 |
| 换个杯子 | 长按首页水滴，选择半杯、大杯、自定义容量或保存好的杯子 |
| 补记昨天喝的水 | 打开「饮山记」，点选日期，补录或修改明细 |
| 从刚喝完这杯开始计时 | 在「我的 → 喝水提醒」选择智能提醒，设置间隔和勿扰时间 |
| 只在桌面提醒 | 单独打开小组件提醒，到点时水滴会变成暖金色 |
| 读狐狸的信 | 轻点桌面或首页的信封。往期明信片都在「饮山记 → 山间来信」 |

**从旧版升级**　建议先在「我的 → 本地数据」导出 JSON 备份。从本仓库安装的 v1.8.2 和 v1.7.4 可直接覆盖升级，无需卸载。遇到签名冲突请保留旧应用，卸载会清除本机数据。不同包名的应用需通过备份迁移，导入会替换当前数据。

## 一天有四种光，山里有自己的天气

<p align="center">
  <img src="assets/oasis-dawn.webp" width="24%" alt="清晨">
  <img src="assets/oasis-day.png" width="24%" alt="白天">
  <img src="assets/oasis-dusk.webp" width="24%" alt="黄昏">
  <img src="assets/oasis-night.png" width="24%" alt="夜晚">
</p>

一早有鸟鸣，傍晚天色转暖，入夜后狐狸在湖边睡着。轻点水面，附近的小鱼会散开。手指停一会儿，它们又会慢慢靠近。进入全屏「静境」后，还能试听不同天气下的山间声音。

「我的 → 环境与天气」提供自然、自由和现实三种模式。前两种离线可用，也可以选择自己的城市，让画面跟随当地天气。声音默认关闭，在「我的 → 山间声音」可试听 10 秒，调节各层音量，或只在静境里播放。锁屏或切到后台时，声音会暂停。

![饮山夜景，夜色中的狐狸、统计、图鉴和提醒设置](docs/preview/night.png)

*日夜界面为使用示例数据渲染的预览，四时段插画展示场景原画。*

## 今天的水位归零，山里的发现留下来

水滴里的液面表示今天喝了多少。每天的饮水量相对当天目标折算为生命力，达标后当天的贡献封顶。漏记几天，已经发现的动植物依然留在图鉴里。

每周一，狐狸会寄来一张双面明信片。翻到背面，可以看见上一周的饮水记录。即使没有达标，也会收到信。几周没打开应用，回来时会补齐来信，等你有空再拆。

## 数据与权限

记录、杯子和明信片保存在手机上。换机或卸载前，请在「我的 → 本地数据」导出备份，并把文件保存在应用之外。

只有选择现实天气时，应用才需要向 [Open-Meteo](https://open-meteo.com/) 查询城市或天气。可以手动选城市，也可以主动授权单次大致定位。饮水记录不随天气请求发送。城市信息来自 [GeoNames](https://www.geonames.org/)，气象数据按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 转换为场景效果。

定时通知受手机的通知权限、准时提醒权限和省电策略影响。若测试通知正常、定时提醒却没出现，请查看[提醒规则与排查方法](docs/guide.md#提醒规则)。

## 本地开发

项目使用 React Native、Expo SDK 56 和 TypeScript。场景由 Skia 和 Reanimated 绘制，环境音使用 Expo Audio，Android 桌面小组件和闹钟实现在 [water-alarms](modules/water-alarms) 中。

准备好 Node.js（推荐 24.3 或更高的 24.x 版本）、JDK 和 Android SDK 后，在项目根目录运行以下命令。要测试小组件和定时提醒，请使用原生 Android 构建。

```sh
npm ci
npm run typecheck
npm test
npx expo run:android
```

GitHub 发布包使用 `com.drinkwater.app.preview`。源码默认配置为 `com.drinkwater.app`，自行编译的应用与发布包各自保存数据。

## 使用许可

自 v1.7.4 起，原创代码、文档和美术素材遵循[非商业使用许可](LICENSE)。欢迎个人使用、学习、修改和非商业分享。分享时请保留来源、版权和许可声明，修改版需注明改动。

第三方内容保留各自的许可，详见 [Expo 模板](LICENSE-Expo.txt)、[山间声音来源](assets/audio/SOURCES.md)和[马善政字体许可](assets/journal/MaShanZheng-OFL.txt)。
