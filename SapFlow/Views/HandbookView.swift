import SwiftUI

struct HandbookView: View {
    @EnvironmentObject private var history: HistoryStore

    var body: some View {
        NavigationStack {
            List {
                Section("计算记录") {
                    if history.records.isEmpty {
                        Text("还没有保存的计算。")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(history.records) { record in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(record.title).font(.headline)
                                Text(record.summary).font(.footnote).foregroundStyle(.secondary)
                                Text(record.date.formatted(date: .abbreviated, time: .shortened))
                                    .font(.caption2)
                                    .foregroundStyle(.tertiary)
                            }
                            .padding(.vertical, 4)
                        }
                        .onDelete(perform: history.delete)
                    }
                }

                Section("液流") {
                    formula("Granier 热扩散", "K = (ΔTmax − ΔT) / ΔT\nJs = 119 K^1.231   (g m⁻² s⁻¹)")
                    formula("Clearwater 校正", "当探针长于边材时：ΔTsw = (ΔT − b ΔTmax) / a")
                    formula("热比率法", "Vh = 3600 (κ / x) ln(v1 / v2)")
                    formula("Marshall 转换", "Vs = Vh ρb (cw + mc cs) / (ρs cw)")
                    formula("补偿热脉冲", "Vh = x / t0")
                    formula("尺度扩展", "F = Js As\nEc = F / Ag")
                }

                Section("气象") {
                    formula("饱和水汽压", "es = 0.6108 exp(17.27 T / (T + 237.3))")
                    formula("VPD", "VPD = es (1 − RH/100)")
                    formula("斜率 Δ", "Δ = 4098 es / (T + 237.3)²")
                    formula("干湿表常数", "γ = cp P / (ε λ)\ncp = 1004.834 J kg⁻¹ K⁻¹")
                    formula("空气动力学导度", "Ga = k² u / [ln((z−d)/z0m) ln((z−d)/z0h)]")
                }

                Section("冠层") {
                    formula("简化冠层导度", "Gc = γ λE / (ρ cp VPD)")
                    formula("Penman-Monteith 反演", "Gs = λE Ga γ / [Δ(Rn−G−S) + ρ cp Ga VPD − λE(Δ+γ)]")
                    formula("耦合系数", "Ω = (ε + 1) / (ε + 1 + Ga/Gs)")
                    formula("Martin 耦合系数", "Ω = (ε + 1 + Gr/Ga) / (ε + 1 + Ga/Gs + Gr/Gs + Gr/Ga)")
                    formula("Priestley-Taylor", "α = λE / [Δ/(Δ+γ) (Rn−G−S)]")
                }

                Section("使用说明") {
                    Text("简化冠层导度假定冠层与大气强耦合，常见于森林液流研究。若已有净辐射和 Ga，优先看 Penman-Monteith 反演结果。")
                    Text("Granier 原标定并非对所有树种都无偏。若已有种特异标定，可改 α 与 β。")
                    Text("本应用用于野外记录后的即时核算与教学演示，正式分析仍应回到完整时间序列处理流程。")
                }
            }
            .scrollContentBackground(.hidden)
            .background(Palette.paper.ignoresSafeArea())
            .navigationTitle("手册与记录")
            .toolbar {
                if !history.records.isEmpty {
                    Button("清空") { history.clear() }
                }
            }
        }
    }

    private func formula(_ title: String, _ body: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.headline)
            Text(body)
                .font(.footnote.monospaced())
                .foregroundStyle(.secondary)
        }
        .padding(.vertical, 4)
    }
}
