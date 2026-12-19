import XCTest
@testable import SapFlowMac

final class EngineTests: XCTestCase {
    func testAllenVaporPressureAt25C() {
        let es = Meteorology.saturationVaporPressure(tAirC: 25)
        XCTAssertEqual(es, 3.1678, accuracy: 0.001)
        let delta = Meteorology.vaporPressureSlope(tAirC: 25)
        XCTAssertEqual(delta, 0.1887, accuracy: 0.001)
    }

    func testVPDAtHalfHumidity() throws {
        let vpd = try Meteorology.vaporPressureDeficit(tAirC: 25, relativeHumidityPercent: 50)
        XCTAssertEqual(vpd, 1.5839, accuracy: 0.001)
    }

    func testGranierAtTypicalDeltaT() throws {
        let result = try SapFlow.granierJs(deltaT: 6, deltaTMax: 10)
        XCTAssertEqual(result.k, 2.0 / 3.0, accuracy: 1e-9)
        XCTAssertEqual(result.js, 72.240, accuracy: 0.01)
        XCTAssertEqual(SapFlow.convertJsToCmH(result.js), 26.006, accuracy: 0.01)
    }

    func testHeatRatioVelocity() throws {
        let vh = try SapFlow.heatRatioVelocity(
            downstreamRise: 0.40,
            upstreamRise: 0.25,
            spacingCm: 0.6,
            diffusivityCm2S: 0.0025
        )
        XCTAssertEqual(vh, 7.050, accuracy: 0.01)
    }

    func testSimplifiedCanopyConductanceAndOmega() throws {
        let met = try Meteorology.evaluate(tAirC: 25, relativeHumidityPercent: 50, pressureKPa: 101.3)
        var withGa = met
        withGa.gaMs = 0.03
        let canopy = try Canopy.evaluate(
            meteorology: withGa,
            latentHeatWm2: 97.679,
            netRadiationWm2: 400,
            soilHeatWm2: 0,
            storageWm2: 0,
            lai: 3
        )
        XCTAssertNotNil(canopy.gcSimplifiedMs)
        XCTAssertEqual(canopy.gcSimplifiedMs ?? 0, 0.00350, accuracy: 0.0002)
        XCTAssertNotNil(canopy.gcPenmanMonteithMs)
        XCTAssertGreaterThan(canopy.omegaJarvis ?? -1, 0)
        XCTAssertLessThan(canopy.omegaJarvis ?? 2, 1)
    }

    func testPressureFromSeaLevel() {
        XCTAssertEqual(Meteorology.pressureFromElevation(meters: 0), 101.3, accuracy: 0.01)
    }
}
