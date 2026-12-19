# 液流指标

面向树木液流与冠层水热研究的 iOS 计算工具。把野外常用的液流、气象和冠层指标放在同一套可核对的公式里，便于现场核算和教学演示。

## 能算什么

- **液流**：Granier 热扩散、Clearwater 边材校正、热比率法、补偿热脉冲、边材面积与林分蒸腾扩展
- **气象**：饱和水汽压、VPD、Δ、γ、潜热、空气密度、空气动力学导度
- **冠层**：简化冠层导度、Penman-Monteith 反演冠层导度、冠层阻力、Jarvis-McNaughton 耦合系数 Ω、Martin 耦合系数、平衡蒸发、Priestley-Taylor α
- **综合流程**：从 Granier 温差和同步气象一次算出 Js、Ec、Gc 与 Ω

## 打开工程

```bash
xcodegen generate
open SapFlow.xcodeproj
```

iOS：用 Xcode 选择 iPhone 或 iPad 模拟器，运行 `SapFlow`。

macOS：选择 My Mac，运行 `SapFlowMac`。安装到本机：

```bash
xcodebuild -scheme SapFlowMac -configuration Release -destination 'platform=macOS' -derivedDataPath /tmp/SapFlowMacDerived
cp -R "/tmp/SapFlowMacDerived/Build/Products/Release/液流指标.app" "/Applications/液流指标.app"
open "/Applications/液流指标.app"
```

命令行测试：

```bash
xcodebuild test -scheme SapFlow -destination 'platform=iOS Simulator,name=iPhone 17'
xcodebuild test -scheme SapFlowMac -destination 'platform=macOS'
```

## 公式来源

- Granier A. 1985. 热扩散液流密度标定
- Clearwater et al. 1999. 探针长于边材时的温差校正
- Burgess et al. 2001. 热比率法
- Marshall 1958. 热脉冲速度到液流速度
- Allen et al. 1998, FAO-56. 水汽压与斜率
- Monteith / Penman-Monteith. 冠层导度反演
- Jarvis & McNaughton 1986. 耦合系数 Ω
- Martin 1989. 含长波辐射导度的耦合系数

简化冠层导度假定冠层与大气强耦合，适用于多数森林液流研究。正式分析仍应回到完整时间序列处理。
