import Foundation

enum Meteorology {
    static let kelvin = 273.15
    /// Specific heat of dry air, J kg⁻¹ K⁻¹. Matches common bigleaf / micromet defaults.
    static let cp = 1004.834
    static let epsilon = 0.622
    static let rd = 287.058
    static let vonKarman = 0.41
    static let stefanBoltzmann = 5.670367e-8

    /// FAO-56 / Allen et al. 1998 saturation vapour pressure, kPa.
    static func saturationVaporPressure(tAirC: Double) -> Double {
        0.6108 * exp(17.27 * tAirC / (tAirC + 237.3))
    }

    /// Slope of the saturation vapour pressure curve, kPa K⁻¹.
    static func vaporPressureSlope(tAirC: Double) -> Double {
        let es = saturationVaporPressure(tAirC: tAirC)
        return 4098.0 * es / pow(tAirC + 237.3, 2)
    }

    static func actualVaporPressure(tAirC: Double, relativeHumidityPercent: Double) throws -> Double {
        guard relativeHumidityPercent >= 0, relativeHumidityPercent <= 100 else {
            throw CalcError.invalid("相对湿度应在 0–100% 之间。")
        }
        return saturationVaporPressure(tAirC: tAirC) * relativeHumidityPercent / 100.0
    }

    static func vaporPressureDeficit(tAirC: Double, relativeHumidityPercent: Double) throws -> Double {
        let es = saturationVaporPressure(tAirC: tAirC)
        let ea = try actualVaporPressure(tAirC: tAirC, relativeHumidityPercent: relativeHumidityPercent)
        return max(es - ea, 0)
    }

    /// Latent heat of vaporisation, J kg⁻¹.
    static func latentHeat(tAirC: Double) -> Double {
        (2.501 - 0.002361 * tAirC) * 1.0e6
    }

    /// Psychrometric constant from cp, P, λ and ε, kPa K⁻¹.
    static func psychrometricConstant(tAirC: Double, pressureKPa: Double) throws -> Double {
        guard pressureKPa > 0 else { throw CalcError.invalid("气压必须大于 0。") }
        return cp * pressureKPa / (epsilon * latentHeat(tAirC: tAirC))
    }

    /// FAO-56 elevation to pressure, kPa.
    static func pressureFromElevation(meters: Double) -> Double {
        101.3 * pow((293.0 - 0.0065 * meters) / 293.0, 5.26)
    }

    /// Moist-air density, kg m⁻³.
    static func airDensity(tAirC: Double, pressureKPa: Double, actualVaporPressureKPa: Double) throws -> Double {
        guard pressureKPa > 0 else { throw CalcError.invalid("气压必须大于 0。") }
        let tK = tAirC + kelvin
        let dry = (pressureKPa * 1000.0) / (rd * tK)
        return dry * (1.0 - 0.378 * actualVaporPressureKPa / pressureKPa)
    }

    /// Neutral logarithmic aerodynamic conductance, m s⁻¹.
    static func aerodynamicConductance(
        windSpeedMs: Double,
        canopyHeightM: Double,
        measurementHeightM: Double
    ) throws -> Double {
        guard windSpeedMs > 0 else { throw CalcError.invalid("风速必须大于 0。") }
        guard canopyHeightM > 0 else { throw CalcError.invalid("冠层高度必须大于 0。") }
        let d = 0.67 * canopyHeightM
        let z0m = 0.123 * canopyHeightM
        let z0h = 0.1 * z0m
        guard measurementHeightM > d else {
            throw CalcError.invalid("风速测量高度必须高于零平面位移 d = 0.67h。")
        }
        let momentum = log((measurementHeightM - d) / z0m)
        let heat = log((measurementHeightM - d) / z0h)
        guard momentum > 0, heat > 0 else {
            throw CalcError.invalid("粗糙度参数导致对数项无效，请检查高度设置。")
        }
        return pow(vonKarman, 2) * windSpeedMs / (momentum * heat)
    }

    /// Aerodynamic conductance from friction velocity, Thom (1972) form, m s⁻¹.
    static func aerodynamicConductance(windSpeedMs: Double, ustar: Double) throws -> Double {
        guard windSpeedMs > 0, ustar > 0 else {
            throw CalcError.invalid("风速和摩擦风速都必须大于 0。")
        }
        let resistance = windSpeedMs / pow(ustar, 2) + 6.2 * pow(ustar, -0.67)
        return 1.0 / resistance
    }

    static func longwaveConductance(tAirC: Double, airDensity: Double) -> Double {
        let tK = tAirC + kelvin
        return 4.0 * 0.97 * stefanBoltzmann * pow(tK, 3) / (airDensity * cp)
    }
}

struct MeteorologyResult: Equatable {
    var tAirC: Double
    var relativeHumidityPercent: Double
    var pressureKPa: Double
    var esKPa: Double
    var eaKPa: Double
    var vpdKPa: Double
    var deltaKPaPerK: Double
    var gammaKPaPerK: Double
    var epsilon: Double
    var lambdaJPerKg: Double
    var airDensity: Double
    var gaMs: Double?
}

extension Meteorology {
    static func evaluate(
        tAirC: Double,
        relativeHumidityPercent: Double,
        pressureKPa: Double,
        windSpeedMs: Double? = nil,
        canopyHeightM: Double? = nil,
        measurementHeightM: Double? = nil,
        ustar: Double? = nil
    ) throws -> MeteorologyResult {
        let es = saturationVaporPressure(tAirC: tAirC)
        let ea = try actualVaporPressure(tAirC: tAirC, relativeHumidityPercent: relativeHumidityPercent)
        let vpd = max(es - ea, 0)
        let delta = vaporPressureSlope(tAirC: tAirC)
        let gamma = try psychrometricConstant(tAirC: tAirC, pressureKPa: pressureKPa)
        let rho = try airDensity(tAirC: tAirC, pressureKPa: pressureKPa, actualVaporPressureKPa: ea)

        var ga: Double?
        if let ustar, let windSpeedMs {
            ga = try aerodynamicConductance(windSpeedMs: windSpeedMs, ustar: ustar)
        } else if let windSpeedMs, let canopyHeightM, let measurementHeightM {
            ga = try aerodynamicConductance(
                windSpeedMs: windSpeedMs,
                canopyHeightM: canopyHeightM,
                measurementHeightM: measurementHeightM
            )
        }

        return MeteorologyResult(
            tAirC: tAirC,
            relativeHumidityPercent: relativeHumidityPercent,
            pressureKPa: pressureKPa,
            esKPa: es,
            eaKPa: ea,
            vpdKPa: vpd,
            deltaKPaPerK: delta,
            gammaKPaPerK: gamma,
            epsilon: delta / gamma,
            lambdaJPerKg: latentHeat(tAirC: tAirC),
            airDensity: rho,
            gaMs: ga
        )
    }
}
