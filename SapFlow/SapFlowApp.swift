import SwiftUI

@main
struct SapFlowApp: App {
    @StateObject private var history = HistoryStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(history)
                .tint(Palette.pine)
        }
        #if os(macOS)
        .defaultSize(width: 1080, height: 760)
        .commands {
            CommandGroup(replacing: .newItem) {}
        }
        #endif
    }
}

struct RootView: View {
    var body: some View {
        #if os(macOS)
        MacRootView()
        #else
        TabView {
            IntegratedView()
                .tabItem { Label("综合", systemImage: "function") }
            SapFlowHomeView()
                .tabItem { Label("液流", systemImage: "drop") }
            MeteorologyView()
                .tabItem { Label("气象", systemImage: "thermometer.medium") }
            CanopyView()
                .tabItem { Label("冠层", systemImage: "leaf") }
            HandbookView()
                .tabItem { Label("手册", systemImage: "book") }
        }
        #endif
    }
}

#if os(macOS)
enum MacSection: String, CaseIterable, Identifiable, Hashable {
    case integrated = "综合计算"
    case sapFlow = "液流测算"
    case meteorology = "气象参数"
    case canopy = "冠层指标"
    case handbook = "手册与记录"

    var id: String { rawValue }

    var icon: String {
        switch self {
        case .integrated: return "function"
        case .sapFlow: return "drop"
        case .meteorology: return "thermometer.medium"
        case .canopy: return "leaf"
        case .handbook: return "book"
        }
    }
}

struct MacRootView: View {
    @State private var selection: MacSection? = .integrated

    var body: some View {
        NavigationSplitView {
            List(MacSection.allCases, selection: $selection) { section in
                Label(section.rawValue, systemImage: section.icon)
                    .tag(section)
            }
            .navigationSplitViewColumnWidth(min: 180, ideal: 210)
            .navigationTitle("液流指标")
        } detail: {
            switch selection ?? .integrated {
            case .integrated: IntegratedView()
            case .sapFlow: SapFlowHomeView()
            case .meteorology: MeteorologyView()
            case .canopy: CanopyView()
            case .handbook: HandbookView()
            }
        }
        .frame(minWidth: 920, minHeight: 640)
    }
}
#endif
