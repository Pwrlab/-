import SwiftUI

enum SapMethod: String, CaseIterable, Identifiable {
    case granier = "Granier TDP"
    case heatRatio = "热比率 HRM"
    case compensation = "补偿热脉冲"
    case scale = "尺度扩展"
    var id: String { rawValue }
}

struct SapFlowHomeView: View {
    @State private var method: SapMethod = .granier

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("方法", selection: $method) {
                    ForEach(SapMethod.allCases) { item in
                        Text(item.rawValue).tag(item)
                    }
                }
                .pickerStyle(.segmented)
                .padding()

                switch method {
                case .granier: GranierView()
                case .heatRatio: HeatRatioView()
                case .compensation: CompensationView()
                case .scale: ScaleView()
                }
            }
            .background(Palette.paper.ignoresSafeArea())
            .keyboardDoneToolbar()
            .navigationTitle("液流测算")
        }
    }
}

struct GranierView: View {
    @EnvironmentObject private var history: HistoryStore
    @State private var deltaT = "6"
    @State private var deltaTMax = "10"
    @State private var alpha = "119"
    @State private var beta = "1.231"
    @State private var useClearwater = false
    @State private var probeLength = "2.0"
    @State private var sapwoodDepth = "1.4"
    @State private var error: String?
    @State private var result: (k: Double, js: Double, usedDeltaT: Double)?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("热扩散法把加热探针与参考探针的温差转换成液流密度。默认使用 Granier 1985 原标定。")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                VStack(alignment: .leading, spacing: 12) {
                    FieldRow(title: "当前温差 ΔT", unit: "°C", text: $deltaT)
                    FieldRow(title: "零流速温差 ΔTmax", unit: "°C", text: $deltaTMax)
                    FieldRow(title: "系数 α", unit: "g m⁻² s⁻¹", text: $alpha)
                    FieldRow(title: "指数 β", unit: "—", text: $beta)
                    Toggle("Clearwater 边材深度校正", isOn: $useClearwater)
                    if useClearwater {
                        FieldRow(title: "探针长度", unit: "cm", text: $probeLength)
                        FieldRow(title: "边材深度", unit: "cm", text: $sapwoodDepth)
                    }
                    Button("计算液流密度") { calculate() }
                        .buttonStyle(.borderedProminent)
                }
                .sapCard()

                if let error { ErrorBanner(message: error) }
                if let result {
                    VStack(alignment: .leading, spacing: 8) {
                        ResultRow(name: "校正后 ΔT", value: Format.sci(result.usedDeltaT), unit: "°C")
                        ResultRow(name: "K", value: Format.sci(result.k), unit: "—")
                        ResultRow(name: "液流密度 Js", value: Format.sci(result.js), unit: "g m⁻² s⁻¹", emphasize: true)
                        ResultRow(name: "体积液流密度", value: Format.sci(SapFlow.convertJsToCmH(result.js)), unit: "cm h⁻¹")
                        ResultRow(name: "质量液流密度", value: Format.sci(SapFlow.convertJsToKgDm2h(result.js)), unit: "kg dm⁻² h⁻¹")
                        Button("保存记录") {
                            history.add(.init(
                                title: "Granier 液流密度",
                                summary: "Js = \(Format.sci(result.js)) g m⁻² s⁻¹",
                                detail: "K = \(Format.sci(result.k))\nJs = \(Format.sci(result.js)) g m⁻² s⁻¹"
                            ))
                        }
                    }
                    .sapCard()
                }
            }
            .padding(16)
        }
    }

    private func calculate() {
        error = nil
        result = nil
        do {
            var dT = try NumberParse.require(deltaT, name: "ΔT")
            let dTmax = try NumberParse.require(deltaTMax, name: "ΔTmax")
            if useClearwater {
                dT = try SapFlow.clearwaterDeltaT(
                    measuredDeltaT: dT,
                    deltaTMax: dTmax,
                    probeLengthCm: try NumberParse.require(probeLength, name: "探针长度"),
                    sapwoodDepthCm: try NumberParse.require(sapwoodDepth, name: "边材深度")
                )
            }
            let computed = try SapFlow.granierJs(
                deltaT: dT,
                deltaTMax: dTmax,
                alpha: try NumberParse.require(alpha, name: "α"),
                beta: try NumberParse.require(beta, name: "β")
            )
            result = (computed.k, computed.js, dT)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct HeatRatioView: View {
    @State private var down = "0.40"
    @State private var up = "0.25"
    @State private var spacing = "0.6"
    @State private var diffusivity = "0.0025"
    @State private var density = "0.48"
    @State private var water = "0.80"
    @State private var error: String?
    @State private var vh: Double?
    @State private var vs: Double?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("热比率法根据加热后上下游温升比估算热脉冲速度，再按 Marshall 公式换成液流速度。可识别低流速和反向流。")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                VStack(alignment: .leading, spacing: 12) {
                    FieldRow(title: "下游温升 v1", unit: "°C", text: $down)
                    FieldRow(title: "上游温升 v2", unit: "°C", text: $up)
                    FieldRow(title: "探针间距 x", unit: "cm", text: $spacing)
                    FieldRow(title: "热扩散率 κ", unit: "cm² s⁻¹", text: $diffusivity)
                    FieldRow(title: "木材基本密度", unit: "g cm⁻³", text: $density)
                    FieldRow(title: "边材含水率 mc", unit: "g g⁻¹", text: $water)
                    Button("计算热比率液流") { calculate() }
                        .buttonStyle(.borderedProminent)
                }
                .sapCard()
                if let error { ErrorBanner(message: error) }
                if let vh, let vs {
                    VStack(alignment: .leading, spacing: 8) {
                        ResultRow(name: "热脉冲速度 Vh", value: Format.sci(vh), unit: "cm h⁻¹")
                        ResultRow(name: "液流速度 Vs", value: Format.sci(vs), unit: "cm h⁻¹", emphasize: true)
                        ResultRow(name: "液流密度 Js", value: Format.sci(SapFlow.jsFromSapVelocityCmH(vs)), unit: "g m⁻² s⁻¹")
                    }
                    .sapCard()
                }
            }
            .padding(16)
        }
    }

    private func calculate() {
        error = nil
        vh = nil
        vs = nil
        do {
            let heat = try SapFlow.heatRatioVelocity(
                downstreamRise: try NumberParse.require(down, name: "下游温升"),
                upstreamRise: try NumberParse.require(up, name: "上游温升"),
                spacingCm: try NumberParse.require(spacing, name: "探针间距"),
                diffusivityCm2S: try NumberParse.require(diffusivity, name: "热扩散率")
            )
            vh = heat
            vs = try SapFlow.sapVelocityFromHeatVelocity(
                heatVelocityCmH: heat,
                basicDensityGCm3: try NumberParse.require(density, name: "木材密度"),
                waterContent: try NumberParse.require(water, name: "含水率")
            )
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct CompensationView: View {
    @State private var spacing = "0.6"
    @State private var seconds = "80"
    @State private var density = "0.48"
    @State private var water = "0.80"
    @State private var error: String?
    @State private var vh: Double?
    @State private var vs: Double?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("补偿热脉冲法用上下游温度回到相等所需时间估计热脉冲速度，适合中高流速。")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                VStack(alignment: .leading, spacing: 12) {
                    FieldRow(title: "探针间距", unit: "cm", text: $spacing)
                    FieldRow(title: "平衡时间 t0", unit: "s", text: $seconds)
                    FieldRow(title: "木材基本密度", unit: "g cm⁻³", text: $density)
                    FieldRow(title: "边材含水率 mc", unit: "g g⁻¹", text: $water)
                    Button("计算补偿热脉冲") { calculate() }
                        .buttonStyle(.borderedProminent)
                }
                .sapCard()
                if let error { ErrorBanner(message: error) }
                if let vh, let vs {
                    VStack(alignment: .leading, spacing: 8) {
                        ResultRow(name: "热脉冲速度 Vh", value: Format.sci(vh), unit: "cm h⁻¹")
                        ResultRow(name: "液流速度 Vs", value: Format.sci(vs), unit: "cm h⁻¹", emphasize: true)
                        ResultRow(name: "液流密度 Js", value: Format.sci(SapFlow.jsFromSapVelocityCmH(vs)), unit: "g m⁻² s⁻¹")
                    }
                    .sapCard()
                }
            }
            .padding(16)
        }
    }

    private func calculate() {
        error = nil
        vh = nil
        vs = nil
        do {
            let heat = try SapFlow.compensationVelocity(
                spacingCm: try NumberParse.require(spacing, name: "探针间距"),
                equilibrationSeconds: try NumberParse.require(seconds, name: "平衡时间")
            )
            vh = heat
            vs = try SapFlow.sapVelocityFromHeatVelocity(
                heatVelocityCmH: heat,
                basicDensityGCm3: try NumberParse.require(density, name: "木材密度"),
                waterContent: try NumberParse.require(water, name: "含水率")
            )
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct ScaleView: View {
    @State private var js = "20"
    @State private var dbh = "18"
    @State private var bark = "1.2"
    @State private var sapwoodDepth = "3.5"
    @State private var ground = "12"
    @State private var tAir = "25"
    @State private var error: String?
    @State private var area: Double?
    @State private var scaled: (treeKgH: Double?, standMmH: Double?, leWm2: Double?)?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("由胸径、树皮厚度和边材深度估算边材面积，再把液流密度扩展到单株和林分。")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                VStack(alignment: .leading, spacing: 12) {
                    FieldRow(title: "液流密度 Js", unit: "g m⁻² s⁻¹", text: $js)
                    FieldRow(title: "胸径 DBH", unit: "cm", text: $dbh)
                    FieldRow(title: "树皮厚度", unit: "cm", text: $bark)
                    FieldRow(title: "边材深度", unit: "cm", text: $sapwoodDepth)
                    FieldRow(title: "投影或样地面积", unit: "m²", text: $ground)
                    FieldRow(title: "气温", unit: "°C", text: $tAir)
                    Button("扩展到单株与林分") { calculate() }
                        .buttonStyle(.borderedProminent)
                }
                .sapCard()
                if let error { ErrorBanner(message: error) }
                if let area, let scaled {
                    VStack(alignment: .leading, spacing: 8) {
                        ResultRow(name: "边材面积 As", value: Format.sci(area, digits: 2), unit: "cm²", emphasize: true)
                        if let tree = scaled.treeKgH {
                            ResultRow(name: "单株液流", value: Format.sci(tree), unit: "kg h⁻¹")
                        }
                        if let stand = scaled.standMmH {
                            ResultRow(name: "林分蒸腾", value: Format.sci(stand), unit: "mm h⁻¹")
                        }
                        if let le = scaled.leWm2 {
                            ResultRow(name: "潜热通量", value: Format.sci(le, digits: 2), unit: "W m⁻²")
                        }
                    }
                    .sapCard()
                }
            }
            .padding(16)
        }
    }

    private func calculate() {
        error = nil
        area = nil
        scaled = nil
        do {
            let dbhValue = try NumberParse.require(dbh, name: "胸径")
            let barkValue = try NumberParse.require(bark, name: "树皮厚度")
            let depth = try NumberParse.require(sapwoodDepth, name: "边材深度")
            let underBark = dbhValue - 2 * barkValue
            guard underBark > 0, depth > 0, depth < underBark / 2 else {
                throw CalcError.invalid("边材深度必须小于去皮半径。")
            }
            let outer = underBark / 2
            let inner = outer - depth
            let asArea = Double.pi * (outer * outer - inner * inner)
            area = asArea
            scaled = try SapFlow.scale(
                jsGm2s: try NumberParse.require(js, name: "Js"),
                sapwoodAreaCm2: asArea,
                groundAreaM2: try NumberParse.require(ground, name: "面积"),
                tAirC: try NumberParse.require(tAir, name: "气温")
            )
        } catch {
            self.error = error.localizedDescription
        }
    }
}
