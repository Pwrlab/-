import Foundation

struct CanopyResult: Equatable {
    var gcSimplifiedMs: Double?
    var gcPenmanMonteithMs: Double?
    var gcMol: Double?
    var canopyResistance: Double?
    var omegaJarvis: Double?
    var omegaMartin: Double?
    var equilibriumLE: Double?
    var imposedLE: Double?
    var priestleyTaylorAlpha: Double?
    var leafConductanceMs: Double?
    var couplingLabel: String?
    var notes: [String]
}

enum Canopy {
    static func latentHeatFromTranspiration(mmH: Double, tAirC: Double) -> Double {
        (mmH / 3600.0) * Meteorology.latentHeat(tAirC: tAirC)
    }

    static func msToMol(conductanceMs: Double, tAirC: Double, pressureKPa: Double) -> Double {
        let tK = tAirC + Meteorology.kelvin
        let rGas = 8.314462618
        return conductanceMs * (pressureKPa * 1000.0) / (rGas * tK)
    }

    /// Well-coupled canopy: Gc = γ λE / (ρ cp VPD)
    static func simplifiedConductance(
        latentHeatWm2: Double,
        vpdKPa: Double,
        gammaKPaPerK: Double,
        airDensity: Double
    ) throws -> Double {
        guard vpdKPa > 0 else { throw CalcError.invalid("简化冠层导度要求 VPD 大于 0。") }
        guard latentHeatWm2 >= 0 else { throw CalcError.invalid("潜热通量不能为负。") }
        return gammaKPaPerK * latentHeatWm2 / (airDensity * Meteorology.cp * vpdKPa)
    }

    /// Inverted Penman-Monteith surface/canopy conductance, m s⁻¹.
    static func penmanMonteithConductance(
        latentHeatWm2: Double,
        availableEnergyWm2: Double,
        vpdKPa: Double,
        gaMs: Double,
        delta: Double,
        gamma: Double,
        airDensity: Double
    ) throws -> Double {
        guard gaMs > 0 else { throw CalcError.invalid("空气动力学导度 Ga 必须大于 0。") }
        guard vpdKPa >= 0 else { throw CalcError.invalid("VPD 不能为负。") }
        let numerator = latentHeatWm2 * gaMs * gamma
        let denominator = delta * availableEnergyWm2
            + airDensity * Meteorology.cp * gaMs * vpdKPa
            - latentHeatWm2 * (delta + gamma)
        guard abs(denominator) > 1e-12 else {
            throw CalcError.invalid("Penman-Monteith 反演分母接近 0，无法得到稳定的冠层导度。")
        }
        let gs = numerator / denominator
        guard gs > 0 else {
            throw CalcError.invalid("反演得到的冠层导度不为正，请检查能量、VPD 与蒸腾是否匹配。")
        }
        return gs
    }

    static func omegaJarvisMcNaughton(epsilon: Double, gaMs: Double, gsMs: Double) throws -> Double {
        guard gaMs > 0, gsMs > 0 else { throw CalcError.invalid("Ga 与 Gs 必须大于 0 才能计算耦合系数。") }
        return (epsilon + 1.0) / (epsilon + 1.0 + gaMs / gsMs)
    }

    static func omegaMartin(epsilon: Double, gaMs: Double, gsMs: Double, grMs: Double) throws -> Double {
        guard gaMs > 0, gsMs > 0, grMs > 0 else {
            throw CalcError.invalid("Ga、Gs 与 Gr 必须大于 0 才能计算 Martin 耦合系数。")
        }
        return (epsilon + 1.0 + grMs / gaMs) / (epsilon + 1.0 + gaMs / gsMs + grMs / gsMs + grMs / gaMs)
    }

    static func equilibriumLatentHeat(availableEnergyWm2: Double, delta: Double, gamma: Double) -> Double {
        delta / (delta + gamma) * availableEnergyWm2
    }

    static func imposedLatentHeat(
        vpdKPa: Double,
        gsMs: Double,
        gamma: Double,
        airDensity: Double
    ) -> Double {
        airDensity * Meteorology.cp * vpdKPa * gsMs / gamma
    }

    static func priestleyTaylorAlpha(latentHeatWm2: Double, availableEnergyWm2: Double, delta: Double, gamma: Double) throws -> Double {
        let eq = equilibriumLatentHeat(availableEnergyWm2: availableEnergyWm2, delta: delta, gamma: gamma)
        guard abs(eq) > 1e-9 else { throw CalcError.invalid("平衡蒸发接近 0，无法计算 Priestley-Taylor α。") }
        return latentHeatWm2 / eq
    }

    static func couplingLabel(_ omega: Double) -> String {
        switch omega {
        case ..<0.2: return "强耦合：蒸腾主要受冠层导度控制"
        case ..<0.5: return "中等耦合：冠层导度与辐射共同控制"
        case ..<0.8: return "偏解耦：辐射对蒸腾影响增强"
        default: return "强解耦：蒸腾接近平衡蒸发"
        }
    }

    static func evaluate(
        meteorology: MeteorologyResult,
        latentHeatWm2: Double?,
        netRadiationWm2: Double?,
        soilHeatWm2: Double?,
        storageWm2: Double?,
        lai: Double?
    ) throws -> CanopyResult {
        var notes: [String] = []
        var result = CanopyResult(notes: [])

        guard let le = latentHeatWm2 else {
            notes.append("尚未提供蒸腾或潜热通量，冠层导度暂不计算。")
            result.notes = notes
            return result
        }

        result.gcSimplifiedMs = try simplifiedConductance(
            latentHeatWm2: le,
            vpdKPa: meteorology.vpdKPa,
            gammaKPaPerK: meteorology.gammaKPaPerK,
            airDensity: meteorology.airDensity
        )

        let available: Double?
        if let rn = netRadiationWm2 {
            available = rn - (soilHeatWm2 ?? 0) - (storageWm2 ?? 0)
        } else {
            available = nil
            notes.append("未提供净辐射，完整 Penman-Monteith 反演、平衡蒸发和 Priestley-Taylor α 暂不计算。")
        }

        if let ga = meteorology.gaMs, let available {
            do {
                let gs = try penmanMonteithConductance(
                    latentHeatWm2: le,
                    availableEnergyWm2: available,
                    vpdKPa: meteorology.vpdKPa,
                    gaMs: ga,
                    delta: meteorology.deltaKPaPerK,
                    gamma: meteorology.gammaKPaPerK,
                    airDensity: meteorology.airDensity
                )
                result.gcPenmanMonteithMs = gs
                result.gcMol = msToMol(conductanceMs: gs, tAirC: meteorology.tAirC, pressureKPa: meteorology.pressureKPa)
                result.canopyResistance = 1.0 / gs
                let omega = try omegaJarvisMcNaughton(epsilon: meteorology.epsilon, gaMs: ga, gsMs: gs)
                result.omegaJarvis = omega
                result.couplingLabel = couplingLabel(omega)
                let gr = Meteorology.longwaveConductance(tAirC: meteorology.tAirC, airDensity: meteorology.airDensity)
                result.omegaMartin = try omegaMartin(epsilon: meteorology.epsilon, gaMs: ga, gsMs: gs, grMs: gr)
                result.imposedLE = imposedLatentHeat(
                    vpdKPa: meteorology.vpdKPa,
                    gsMs: gs,
                    gamma: meteorology.gammaKPaPerK,
                    airDensity: meteorology.airDensity
                )
                if let lai, lai > 0 {
                    result.leafConductanceMs = gs / lai
                }
            } catch {
                notes.append(error.localizedDescription)
            }
        } else if meteorology.gaMs == nil {
            notes.append("未提供风速或摩擦风速，无法估计 Ga，因此不算完整冠层导度和耦合系数。")
        }

        if let available {
            result.equilibriumLE = equilibriumLatentHeat(
                availableEnergyWm2: available,
                delta: meteorology.deltaKPaPerK,
                gamma: meteorology.gammaKPaPerK
            )
            result.priestleyTaylorAlpha = try? priestleyTaylorAlpha(
                latentHeatWm2: le,
                availableEnergyWm2: available,
                delta: meteorology.deltaKPaPerK,
                gamma: meteorology.gammaKPaPerK
            )
        }

        if result.gcPenmanMonteithMs == nil, let simplified = result.gcSimplifiedMs {
            result.gcMol = msToMol(conductanceMs: simplified, tAirC: meteorology.tAirC, pressureKPa: meteorology.pressureKPa)
            result.canopyResistance = simplified > 0 ? 1.0 / simplified : nil
            notes.append("当前冠层导度使用强耦合简化式，适用于森林等 Ga 较大的冠层。")
        }

        result.notes = notes
        return result
    }
}
