import Foundation

enum CalcError: LocalizedError, Equatable {
    case invalid(String)

    var errorDescription: String? {
        switch self {
        case .invalid(let message):
            return message
        }
    }
}

enum NumberParse {
    static func double(_ text: String) -> Double? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: ".")
        guard !trimmed.isEmpty else { return nil }
        return Double(trimmed)
    }

    static func require(_ text: String, name: String) throws -> Double {
        guard let value = double(text) else {
            throw CalcError.invalid("请填写有效的\(name)。")
        }
        return value
    }

    static func optional(_ text: String) -> Double? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return nil }
        return double(text)
    }
}

enum Format {
    static func sci(_ value: Double, digits: Int = 4) -> String {
        guard value.isFinite else { return "—" }
        let absValue = abs(value)
        if absValue != 0 && (absValue < 0.001 || absValue >= 10000) {
            return String(format: "%.\(digits)g", value)
        }
        if absValue > 0 && absValue < 0.1 {
            return String(format: "%.5f", value)
        }
        return String(format: "%.\(digits)f", value)
    }

    static func compact(_ value: Double) -> String {
        guard value.isFinite else { return "—" }
        return String(format: "%.4g", value)
    }
}
