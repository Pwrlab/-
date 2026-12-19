import Foundation

struct CalculationRecord: Identifiable, Codable, Equatable {
    var id: UUID
    var date: Date
    var title: String
    var summary: String
    var detail: String

    init(title: String, summary: String, detail: String) {
        self.id = UUID()
        self.date = Date()
        self.title = title
        self.summary = summary
        self.detail = detail
    }
}

@MainActor
final class HistoryStore: ObservableObject {
    @Published private(set) var records: [CalculationRecord] = []
    private let key = "sapflow.history.v1"

    init() {
        load()
    }

    func add(_ record: CalculationRecord) {
        records.insert(record, at: 0)
        if records.count > 80 {
            records = Array(records.prefix(80))
        }
        persist()
    }

    func delete(at offsets: IndexSet) {
        records.remove(atOffsets: offsets)
        persist()
    }

    func clear() {
        records.removeAll()
        persist()
    }

    private func load() {
        guard let data = UserDefaults.standard.data(forKey: key) else { return }
        records = (try? JSONDecoder().decode([CalculationRecord].self, from: data)) ?? []
    }

    private func persist() {
        if let data = try? JSONEncoder().encode(records) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }
}
