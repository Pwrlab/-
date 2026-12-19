import SwiftUI

struct CanopyView: View {
    @State private var tAir = "25"
    @State private var rh = "50"
    @State private var pressure = "101.3"
    @State private var le = "180"
    @State private var rn = "420"
    @State private var soil = "20"
    @State private var ga = "0.035"
    @State private var lai = "3.5"
    @State private var error: String?
    @State private var met: MeteorologyResult?
    @State private var canopy: CanopyResult?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("若已有蒸腾潜热和空气动力学导度，可直接反演冠层导度，并计算 Jarvis-McNaughton 耦合系数。")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    VStack(alignment: .leading, spacing: 12) {
                        FieldRow(title: "气温", unit: "°C", text: $tAir)
                        FieldRow(title: "相对湿度", unit: "%", text: $rh)
                        FieldRow(title: "气压", unit: "kPa", text: $pressure)
                        FieldRow(title: "潜热通量 λE", unit: "W m⁻²", text: $le)
                        FieldRow(title: "净辐射 Rn", unit: "W m⁻²", text: $rn)
                        FieldRow(title: "土壤热通量 G", unit: "W m⁻²", text: $soil)
                        FieldRow(title: "空气动力学导度 Ga", unit: "m s⁻¹", text: $ga)
                        FieldRow(title: "叶面积指数 LAI", unit: "m² m⁻²", text: $lai)
                        Button("计算冠层指标") { calculate() }
                            .buttonStyle(.borderedProminent)
                    }
                    .sapCard()
                    if let error { ErrorBanner(message: error) }
                    if let canopy {
                        VStack(alignment: .leading, spacing: 8) {
                            if let met {
                                ResultRow(name: "VPD", value: Format.sci(met.vpdKPa), unit: "kPa")
                            }
                            if let gc = canopy.gcSimplifiedMs {
                                ResultRow(name: "简化 Gc", value: Format.sci(gc), unit: "m s⁻¹")
                            }
                            if let gc = canopy.gcPenmanMonteithMs {
                                ResultRow(name: "Penman-Monteith Gc", value: Format.sci(gc), unit: "m s⁻¹", emphasize: true)
                            }
                            if let mol = canopy.gcMol {
                                ResultRow(name: "Gc", value: Format.sci(mol), unit: "mol m⁻² s⁻¹")
                            }
                            if let rc = canopy.canopyResistance {
                                ResultRow(name: "rc", value: Format.sci(rc, digits: 1), unit: "s m⁻¹")
                            }
                            if let omega = canopy.omegaJarvis {
                                ResultRow(name: "Ω", value: Format.sci(omega), unit: "—", emphasize: true)
                            }
                            if let label = canopy.couplingLabel {
                                Text(label).font(.footnote).foregroundStyle(Palette.moss)
                            }
                            if let alpha = canopy.priestleyTaylorAlpha {
                                ResultRow(name: "Priestley-Taylor α", value: Format.sci(alpha), unit: "—")
                            }
                            NoteList(notes: canopy.notes)
                        }
                        .sapCard()
                    }
                }
                .padding(16)
            }
            .background(Palette.paper.ignoresSafeArea())
            .keyboardDoneToolbar()
            .navigationTitle("冠层指标")
        }
    }

    private func calculate() {
        error = nil
        met = nil
        canopy = nil
        do {
            var meteo = try Meteorology.evaluate(
                tAirC: try NumberParse.require(tAir, name: "气温"),
                relativeHumidityPercent: try NumberParse.require(rh, name: "相对湿度"),
                pressureKPa: try NumberParse.require(pressure, name: "气压")
            )
            meteo.gaMs = try NumberParse.require(ga, name: "Ga")
            met = meteo
            canopy = try Canopy.evaluate(
                meteorology: meteo,
                latentHeatWm2: try NumberParse.require(le, name: "潜热通量"),
                netRadiationWm2: NumberParse.optional(rn),
                soilHeatWm2: NumberParse.optional(soil),
                storageWm2: 0,
                lai: NumberParse.optional(lai)
            )
        } catch {
            self.error = error.localizedDescription
        }
    }
}
