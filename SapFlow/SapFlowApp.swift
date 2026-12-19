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
    }
}

struct RootView: View {
    var body: some View {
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
    }
}
