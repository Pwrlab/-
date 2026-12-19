import SwiftUI

struct MeteorologyView: View {
    @State private var tAir = "25"
    @State private var rh = "50"
    @State private var pressure = "101.3"
    @State private var elevation = ""
    @State private var wind = "2.0"
    @State private var canopyHeight = "12"
    @State private var measureHeight = "16"
    @State private var ustar = ""
    @State private var error: String?
    @State private var result: MeteorologyResult?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("先把气温、湿度和气压换成 VPD、Δ、γ 和空气密度。若给出风速与冠层高度，同时估计空气动力学导度。")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    VStack(alignment: .leading, spacing: 12) {
                        FieldRow(title: "气温", unit: "°C", text: $tAir)
                        FieldRow(title: "相对湿度", unit: "%", text: $rh)
                        FieldRow(title: "气压", unit: "kPa", text: $pressure)
                        FieldRow(title: "海拔（可选，用于估算气压）", unit: "m", text: $elevation)
                        FieldRow(title: "风速", unit: "m s⁻¹", text: $wind)
                        FieldRow(title: "冠层高度", unit: "m", text: $canopyHeight)
                        FieldRow(title: "测量高度", unit: "m", text: $measureHeight)
                        FieldRow(title: "摩擦风速 u*（可选）", unit: "m s⁻¹", text: $ustar)
                        Button("计算气象参数") { calculate() }
                            .buttonStyle(.borderedProminent)
                    }
                    .sapCard()
                    if let error { ErrorBanner(message: error) }
                    if let result {
                        VStack(alignment: .leading, spacing: 8) {
                            ResultRow(name: "es", value: Format.sci(result.esKPa), unit: "kPa")
                            ResultRow(name: "ea", value: Format.sci(result.eaKPa), unit: "kPa")
                            ResultRow(name: "VPD", value: Format.sci(result.vpdKPa), unit: "kPa", emphasize: true)
                            ResultRow(name: "Δ", value: Format.sci(result.deltaKPaPerK), unit: "kPa K⁻¹")
                            ResultRow(name: "γ", value: Format.sci(result.gammaKPaPerK), unit: "kPa K⁻¹")
                            ResultRow(name: "ε = Δ/γ", value: Format.sci(result.epsilon), unit: "—")
                            ResultRow(name: "λ", value: Format.sci(result.lambdaJPerKg / 1e6, digits: 4), unit: "MJ kg⁻¹")
                            ResultRow(name: "ρ", value: Format.sci(result.airDensity, digits: 3), unit: "kg m⁻³")
                            if let ga = result.gaMs {
                                ResultRow(name: "Ga", value: Format.sci(ga), unit: "m s⁻¹", emphasize: true)
                            }
                        }
                        .sapCard()
                    }
                }
                .padding(16)
            }
            .background(Palette.paper.ignoresSafeArea())
            .keyboardDoneToolbar()
            .navigationTitle("气象参数")
        }
    }

    private func calculate() {
        error = nil
        result = nil
        do {
            var p = try NumberParse.require(pressure, name: "气压")
            if let z = NumberParse.optional(elevation) {
                p = Meteorology.pressureFromElevation(meters: z)
                pressure = Format.sci(p, digits: 2)
            }
            result = try Meteorology.evaluate(
                tAirC: try NumberParse.require(tAir, name: "气温"),
                relativeHumidityPercent: try NumberParse.require(rh, name: "相对湿度"),
                pressureKPa: p,
                windSpeedMs: NumberParse.optional(wind),
                canopyHeightM: NumberParse.optional(canopyHeight),
                measurementHeightM: NumberParse.optional(measureHeight),
                ustar: NumberParse.optional(ustar)
            )
        } catch {
            self.error = error.localizedDescription
        }
    }
}
