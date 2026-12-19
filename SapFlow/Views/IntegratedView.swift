import SwiftUI

struct IntegratedView: View {
    @EnvironmentObject private var history: HistoryStore

    @State private var tAir = "25"
    @State private var rh = "50"
    @State private var pressure = "101.3"
    @State private var wind = "2.0"
    @State private var canopyHeight = "12"
    @State private var measureHeight = "16"
    @State private var rn = "420"
    @State private var soilHeat = "20"
    @State private var lai = "3.5"

    @State private var deltaT = "6.0"
    @State private var deltaTMax = "10.0"
    @State private var sapwoodArea = "180"
    @State private var groundArea = "12"
    @State private var jsDirect = ""

    @State private var error: String?
    @State private var savedMessage: String?
    @State private var met: MeteorologyResult?
    @State private var sap: SapFluxResult?
    @State private var canopy: CanopyResult?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    header
                    inputCard
                    actionRow
                    if let error { ErrorBanner(message: error) }
                    if let savedMessage { SuccessBanner(message: savedMessage) }
                    if let sap { sapCard(sap) }
                    if let met { metCard(met) }
                    if let canopy { canopyCard(canopy) }
                }
                .padding(16)
            }
            .background(Palette.paper.ignoresSafeArea())
            .keyboardDoneToolbar()
            .navigationTitle("综合计算")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("示例") { fillSample() }
                }
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("从液流到冠层")
                .font(.title2.weight(.semibold))
                .foregroundStyle(Palette.ink)
            Text("输入 Granier 温差、样木边材和同步气象，一次得到液流密度、林分蒸腾、冠层导度与耦合系数。")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }

    private var inputCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("液流观测").font(.headline).foregroundStyle(Palette.pine)
            FieldRow(title: "当前温差 ΔT", unit: "°C", text: $deltaT)
            FieldRow(title: "零流速温差 ΔTmax", unit: "°C", text: $deltaTMax)
            FieldRow(title: "直接输入 Js（可选）", unit: "g m⁻² s⁻¹", text: $jsDirect, hint: "填写后将跳过 Granier 换算")
            FieldRow(title: "边材面积 As", unit: "cm²", text: $sapwoodArea)
            FieldRow(title: "投影或样地面积", unit: "m²", text: $groundArea)

            Divider()
            Text("同步气象").font(.headline).foregroundStyle(Palette.pine)
            FieldRow(title: "气温", unit: "°C", text: $tAir)
            FieldRow(title: "相对湿度", unit: "%", text: $rh)
            FieldRow(title: "气压", unit: "kPa", text: $pressure)
            FieldRow(title: "风速", unit: "m s⁻¹", text: $wind)
            FieldRow(title: "冠层高度", unit: "m", text: $canopyHeight)
            FieldRow(title: "风速测量高度", unit: "m", text: $measureHeight)
            FieldRow(title: "净辐射 Rn", unit: "W m⁻²", text: $rn)
            FieldRow(title: "土壤热通量 G", unit: "W m⁻²", text: $soilHeat)
            FieldRow(title: "叶面积指数 LAI", unit: "m² m⁻²", text: $lai)
        }
        .sapCard()
    }

    private var actionRow: some View {
        HStack {
            Button("计算全部指标") { calculate() }
                .buttonStyle(.borderedProminent)
            Button("保存记录") { save() }
                .buttonStyle(.bordered)
                .disabled(canopy == nil && sap == nil)
        }
    }

    private func sapCard(_ sap: SapFluxResult) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("液流与蒸腾").font(.headline).foregroundStyle(Palette.pine)
            if let k = sap.k { ResultRow(name: "无量纲指数 K", value: Format.sci(k), unit: "—") }
            ResultRow(name: "液流密度 Js", value: Format.sci(sap.jsGm2s), unit: "g m⁻² s⁻¹", emphasize: true)
            ResultRow(name: "液流密度", value: Format.sci(sap.jsCmH), unit: "cm h⁻¹")
            if let tree = sap.treeFlowKgH {
                ResultRow(name: "单株液流", value: Format.sci(tree), unit: "kg h⁻¹")
            }
            if let stand = sap.standTranspirationMmH {
                ResultRow(name: "林分蒸腾 Ec", value: Format.sci(stand), unit: "mm h⁻¹", emphasize: true)
            }
            if let le = sap.standLatentHeatWm2 {
                ResultRow(name: "潜热通量 λE", value: Format.sci(le, digits: 2), unit: "W m⁻²")
            }
            NoteList(notes: sap.notes)
        }
        .sapCard()
    }

    private func metCard(_ met: MeteorologyResult) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("气象中间量").font(.headline).foregroundStyle(Palette.pine)
            ResultRow(name: "饱和水汽压 es", value: Format.sci(met.esKPa), unit: "kPa")
            ResultRow(name: "实际水汽压 ea", value: Format.sci(met.eaKPa), unit: "kPa")
            ResultRow(name: "水汽压亏缺 VPD", value: Format.sci(met.vpdKPa), unit: "kPa", emphasize: true)
            ResultRow(name: "斜率 Δ", value: Format.sci(met.deltaKPaPerK), unit: "kPa K⁻¹")
            ResultRow(name: "干湿表常数 γ", value: Format.sci(met.gammaKPaPerK), unit: "kPa K⁻¹")
            ResultRow(name: "空气密度 ρ", value: Format.sci(met.airDensity, digits: 3), unit: "kg m⁻³")
            if let ga = met.gaMs {
                ResultRow(name: "空气动力学导度 Ga", value: Format.sci(ga), unit: "m s⁻¹")
            }
        }
        .sapCard()
    }

    private func canopyCard(_ canopy: CanopyResult) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("冠层指标").font(.headline).foregroundStyle(Palette.pine)
            if let gc = canopy.gcPenmanMonteithMs {
                ResultRow(name: "冠层导度 Gc", value: Format.sci(gc), unit: "m s⁻¹", emphasize: true)
            } else if let gc = canopy.gcSimplifiedMs {
                ResultRow(name: "冠层导度 Gc（简化）", value: Format.sci(gc), unit: "m s⁻¹", emphasize: true)
            }
            if let mol = canopy.gcMol {
                ResultRow(name: "冠层导度", value: Format.sci(mol), unit: "mol m⁻² s⁻¹")
            }
            if let rc = canopy.canopyResistance {
                ResultRow(name: "冠层阻力 rc", value: Format.sci(rc, digits: 1), unit: "s m⁻¹")
            }
            if let leaf = canopy.leafConductanceMs {
                ResultRow(name: "叶片尺度导度", value: Format.sci(leaf), unit: "m s⁻¹")
            }
            if let omega = canopy.omegaJarvis {
                ResultRow(name: "耦合系数 Ω", value: Format.sci(omega), unit: "—", emphasize: true)
            }
            if let omega = canopy.omegaMartin {
                ResultRow(name: "Martin Ω", value: Format.sci(omega), unit: "—")
            }
            if let label = canopy.couplingLabel {
                Text(label).font(.footnote).foregroundStyle(Palette.moss)
            }
            if let eq = canopy.equilibriumLE {
                ResultRow(name: "平衡潜热 λEeq", value: Format.sci(eq, digits: 2), unit: "W m⁻²")
            }
            if let alpha = canopy.priestleyTaylorAlpha {
                ResultRow(name: "Priestley-Taylor α", value: Format.sci(alpha), unit: "—")
            }
            NoteList(notes: canopy.notes)
        }
        .sapCard()
    }

    private func fillSample() {
        tAir = "25"; rh = "50"; pressure = "101.3"; wind = "2.0"
        canopyHeight = "12"; measureHeight = "16"; rn = "420"; soilHeat = "20"; lai = "3.5"
        deltaT = "6.0"; deltaTMax = "10.0"; sapwoodArea = "180"; groundArea = "12"; jsDirect = ""
        calculate()
    }

    private func calculate() {
        error = nil
        savedMessage = nil
        do {
            let t = try NumberParse.require(tAir, name: "气温")
            let humidity = try NumberParse.require(rh, name: "相对湿度")
            let p = try NumberParse.require(pressure, name: "气压")
            let u = NumberParse.optional(wind)
            let h = NumberParse.optional(canopyHeight)
            let z = NumberParse.optional(measureHeight)
            met = try Meteorology.evaluate(
                tAirC: t,
                relativeHumidityPercent: humidity,
                pressureKPa: p,
                windSpeedMs: u,
                canopyHeightM: h,
                measurementHeightM: z
            )

            let js: Double
            var kValue: Double?
            var notes: [String] = []
            if let direct = NumberParse.optional(jsDirect) {
                js = direct
                notes.append("本次使用直接输入的液流密度。")
            } else {
                let dT = try NumberParse.require(deltaT, name: "ΔT")
                let dTmax = try NumberParse.require(deltaTMax, name: "ΔTmax")
                let granier = try SapFlow.granierJs(deltaT: dT, deltaTMax: dTmax)
                kValue = granier.k
                js = granier.js
            }

            let asArea = NumberParse.optional(sapwoodArea)
            let ag = NumberParse.optional(groundArea)
            let scaled = try SapFlow.scale(jsGm2s: js, sapwoodAreaCm2: asArea, groundAreaM2: ag, tAirC: t)
            sap = SapFluxResult(
                k: kValue,
                jsGm2s: js,
                jsCmH: SapFlow.convertJsToCmH(js),
                jsKgDm2h: SapFlow.convertJsToKgDm2h(js),
                treeFlowKgH: scaled.treeKgH,
                standTranspirationMmH: scaled.standMmH,
                standLatentHeatWm2: scaled.leWm2,
                notes: notes
            )

            canopy = try Canopy.evaluate(
                meteorology: met!,
                latentHeatWm2: scaled.leWm2,
                netRadiationWm2: NumberParse.optional(rn),
                soilHeatWm2: NumberParse.optional(soilHeat),
                storageWm2: 0,
                lai: NumberParse.optional(lai)
            )
        } catch {
            self.error = error.localizedDescription
            sap = nil
            met = nil
            canopy = nil
        }
    }

    private func save() {
        guard let sap, let met else { return }
        var lines = [
            "Js = \(Format.sci(sap.jsGm2s)) g m⁻² s⁻¹",
            "VPD = \(Format.sci(met.vpdKPa)) kPa"
        ]
        if let stand = sap.standTranspirationMmH {
            lines.append("Ec = \(Format.sci(stand)) mm h⁻¹")
        }
        if let gc = canopy?.gcPenmanMonteithMs ?? canopy?.gcSimplifiedMs {
            lines.append("Gc = \(Format.sci(gc)) m s⁻¹")
        }
        if let omega = canopy?.omegaJarvis {
            lines.append("Ω = \(Format.sci(omega))")
        }
        history.add(
            CalculationRecord(
                title: "综合计算",
                summary: lines.joined(separator: " · "),
                detail: lines.joined(separator: "\n")
            )
        )
        savedMessage = "已保存到手册与记录。"
    }
}
