# 设计、来源与验证

## 球路与操控

以米、秒为单位，场地纵向为 Z 轴，正方向朝向玩家。球网位于 Z = 0。双打边线外宽 6.10 米，单打外宽 5.18 米，全长 13.40 米。网高由中央 1.524 米逐渐升至两侧 1.55 米。参阅 [Laws of Badminton 2025](https://worldbadminton.com/laws/rules_2025.htm)。本作自定单局短赛制，简化了发球裁判、换边、触网违例、压线与重发争议。

[羽毛球飞行轨迹研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC3761540/) 和 [The physics of badminton](https://doi.org/10.1088/1367-2630/17/6/063001) 为速度衰减与末端陡降提供依据。实现选用重力加速度 9.81 m/s²，简化空气阻力加速度为 −k|v|v，其中 k = 0.192 m⁻¹ 是游戏调校值。用水平距离作自变量，按目标落点、速度上限和过网高度迭代求发射角与速度。极限角度先搜索可行解，再适当收短超出射程的目标。省略风、湿度、球裙变形和复杂翻滚。球速为模拟初速，难度减速不改变该读数。

比赛逻辑按 144 Hz 推进。每拍预估拦截位置，角色通过加速度、体力及反应时间约束到位。选手挥拍时间相对触球时刻对齐。近场手部按动作曲线驱动，拍头受触球位置约束。远端对手以骨骼蒙皮、支撑脚相位和逆运动学求姿势。极端跨步会出现短暂臂长修正，拍面和球心也可能在两次显示刷新之间相遇。判定采用几何可达窗口，未逐根模拟拍线或用真人动捕复原某一场比赛。

## 参考与实现取舍

在 [开源游戏目录](https://github.com/bobeff/open-source-games) 检索体育类实现后，阅读 [Open Golf](https://github.com/mgerdes/Open-Golf/tree/b9029f1e80c3110ae3d4fc9300854bdaeef96508) 的两处源码。

- [src/golf/main.c](https://github.com/mgerdes/Open-Golf/blob/b9029f1e80c3110ae3d4fc9300854bdaeef96508/src/golf/main.c) 提供画面刷新与游戏更新的入口。
- [src/golf/game.c](https://github.com/mgerdes/Open-Golf/blob/b9029f1e80c3110ae3d4fc9300854bdaeef96508/src/golf/game.c) 中关于瞄准、击球、物理时间累计与插值的处理启发了这里的输入与时间分离。本作的羽毛球轨迹、拦截计划和双方连续回球逻辑独立实现。阅读了该仓库的 MIT 许可与 Nature Kit 中的 CC0 说明，未运行该游戏，未移植代码或资源。

[2K 的玩法介绍](https://newsroom.2k.com/news/topspin-2k25-gameplay-showcase-and-full-list-of-tournaments-and-venues-revealed-including-all-four-grand-slamr-tournaments)和[训练模式说明](https://newsroom.2k.com/news/topspin-2k25-game-mode-details-revealed)介绍了球类游戏的时机指导与分项教学。这里用收缩环、可选辅助跑位与三种陪练线路分开练习时机、方向、跑位。所有界面独立设计。

## 验证

运行 `npm test` 可重复以下无画面测试。

1. 比分、平分加分与封顶，双方的奇偶发球区及长短发球。
2. 固定随机种子的 7,000 条轨迹，检查时间单调、数值有限、触网和地面终点。
3. 同起点、同目标下高远和杀球的速度差，手动移动与失分。
4. 训练蓄力、回放隔离，以及三档共 12 场从 0 比 0 开始的完整模拟比赛。

浏览器检查覆盖离线文件加载、发球、鼠标与键盘回击、蓄力、暂停、设置、训练、慢放和结算。巡回赛晋级测试使用测试构建设定的赛点。截图取自游戏渲染器。界面与渲染检查采用后台自动化，未开展多人手感盲测。电脑性能不足时可将「画质」切到「流畅」，晕动敏感时可调低「镜头动感」。
