import Foundation

enum GranierCalibration: String, CaseIterable, Identifiable {
    case original = "Granier 1985 原标定"
    case custom = "自定义系数"

    var id: String { rawValue }
}

struct SapFluxResult: Equatable {
    var k: Double?
    var jsGm2s: Double
    var jsCmH: Double
    var jsKgDm2h: Double
    var treeFlowKgH: Double?
    var standTranspirationMmH: Double?
    var standLatentHeatWm2: Double?
    var notes: [String]
}

enum SapFlow {
    /// Clearwater et al. 1999 correction when the probe is longer than sapwood.
    static func clearwaterDeltaT(
        measuredDeltaT: Double,
        deltaTMax: Double,
        probeLengthCm: Double,
        sapwoodDepthCm: Double
    ) throws -> Double {
        guard probeLengthCm > 0, sapwoodDepthCm > 0 else {
            throw CalcError.invalid("探针长度和边材深度必须大于 0。")
        }
        guard sapwoodDepthCm < probeLengthCm else { return measuredDeltaT }
        let a = sapwoodDepthCm / probeLengthCm
        let b = 1.0 - a
        let corrected = (measuredDeltaT - b * deltaTMax) / a
        guard corrected > 0 else {
            throw CalcError.invalid("Clearwater 校正后的 ΔT 无效，请检查边材深度与温度差。")
        }
        return corrected
    }

    static func granierK(deltaT: Double, deltaTMax: Double) throws -> Double {
        guard deltaT > 0 else { throw CalcError.invalid("当前温差 ΔT 必须大于 0。") }
        guard deltaTMax > 0 else { throw CalcError.invalid("零流速温差 ΔTmax 必须大于 0。") }
        guard deltaTMax + 1e-12 >= deltaT else {
            throw CalcError.invalid("ΔTmax 应大于或等于当前 ΔT。")
        }
        return (deltaTMax - deltaT) / deltaT
    }

    /// Granier sap flux density in g m⁻² s⁻¹.
    static func granierJs(
        deltaT: Double,
        deltaTMax: Double,
        alpha: Double = 119.0,
        beta: Double = 1.231
    ) throws -> (k: Double, js: Double) {
        let k = try granierK(deltaT: deltaT, deltaTMax: deltaTMax)
        let js = alpha * pow(k, beta)
        return (k, js)
    }

    /// Burgess et al. 2001 heat-pulse velocity, cm h⁻¹.
    static func heatRatioVelocity(
        downstreamRise: Double,
        upstreamRise: Double,
        spacingCm: Double,
        diffusivityCm2S: Double
    ) throws -> Double {
        guard downstreamRise > 0, upstreamRise > 0 else {
            throw CalcError.invalid("上下游温升都必须大于 0。")
        }
        guard spacingCm > 0, diffusivityCm2S > 0 else {
            throw CalcError.invalid("探针间距和热扩散率必须大于 0。")
        }
        return 3600.0 * (diffusivityCm2S / spacingCm) * log(downstreamRise / upstreamRise)
    }

    /// Marshall 1958 conversion from heat velocity to sap velocity, cm h⁻¹.
    static func sapVelocityFromHeatVelocity(
        heatVelocityCmH: Double,
        basicDensityGCm3: Double,
        waterContent: Double,
        dryWoodSpecificHeat: Double = 1200.0
    ) throws -> Double {
        guard basicDensityGCm3 > 0 else { throw CalcError.invalid("木材基本密度必须大于 0。") }
        guard waterContent >= 0 else { throw CalcError.invalid("边材含水率不能为负。") }
        let cw = 4186.0
        let rhoS = 1.0
        return heatVelocityCmH * basicDensityGCm3 * (cw + waterContent * dryWoodSpecificHeat) / (rhoS * cw)
    }

    /// Compensation heat-pulse velocity for equal upstream/downstream spacing, cm h⁻¹.
    static func compensationVelocity(spacingCm: Double, equilibrationSeconds: Double) throws -> Double {
        guard spacingCm > 0 else { throw CalcError.invalid("探针间距必须大于 0。") }
        guard equilibrationSeconds > 0 else { throw CalcError.invalid("平衡时间必须大于 0。") }
        return spacingCm / equilibrationSeconds * 3600.0
    }

    static func jsFromSapVelocityCmH(_ velocityCmH: Double) -> Double {
        // 1 cm h⁻¹ = 2.777... g m⁻² s⁻¹
        velocityCmH / 0.36
    }

    static func scale(
        jsGm2s: Double,
        sapwoodAreaCm2: Double?,
        groundAreaM2: Double?,
        tAirC: Double
    ) throws -> (treeKgH: Double?, standMmH: Double?, leWm2: Double?) {
        var tree: Double?
        var stand: Double?
        var le: Double?
        if let sapwoodAreaCm2 {
            guard sapwoodAreaCm2 > 0 else { throw CalcError.invalid("边材面积必须大于 0。") }
            // Js g m-2 s-1 * As m2 * 3.6 = kg h-1
            tree = jsGm2s * (sapwoodAreaCm2 / 10000.0) * 3.6
            if let groundAreaM2 {
                guard groundAreaM2 > 0 else { throw CalcError.invalid("样地或冠层投影面积必须大于 0。") }
                let kgPerM2PerH = (tree ?? 0) / groundAreaM2
                stand = kgPerM2PerH // 1 kg m-2 h-1 = 1 mm h-1
                let kgPerM2PerS = kgPerM2PerH / 3600.0
                le = kgPerM2PerS * Meteorology.latentHeat(tAirC: tAirC)
            }
        }
        return (tree, stand, le)
    }

    static func convertJsToCmH(_ jsGm2s: Double) -> Double { jsGm2s * 0.36 }
    static func convertJsToKgDm2h(_ jsGm2s: Double) -> Double { jsGm2s * 0.036 }
}
