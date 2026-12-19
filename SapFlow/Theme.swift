import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

enum Palette {
    static let ink = Color(red: 0.13, green: 0.17, blue: 0.15)
    static let pine = Color(red: 0.16, green: 0.38, blue: 0.29)
    static let moss = Color(red: 0.31, green: 0.52, blue: 0.39)
    static let paper = Color(red: 0.96, green: 0.95, blue: 0.91)
    static let card = Color(red: 0.99, green: 0.985, blue: 0.97)
    static let line = Color(red: 0.82, green: 0.80, blue: 0.74)
    static let ochre = Color(red: 0.70, green: 0.43, blue: 0.18)
    static let mist = Color(red: 0.90, green: 0.91, blue: 0.86)
}

struct CardBackground: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(16)
            .background(Palette.card)
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .stroke(Palette.line, lineWidth: 1)
            )
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

extension View {
    func sapCard() -> some View {
        modifier(CardBackground())
    }
}

struct FieldRow: View {
    let title: String
    let unit: String
    @Binding var text: String
    var hint: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(title)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(Palette.ink)
                Spacer()
                Text(unit)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            TextField(hint ?? title, text: $text)
                #if os(iOS)
                .keyboardType(.decimalPad)
                #endif
                .textFieldStyle(.roundedBorder)
                .font(.body.monospacedDigit())
        }
    }
}

struct ResultRow: View {
    let name: String
    let value: String
    let unit: String
    var emphasize: Bool = false

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(name)
                .foregroundStyle(emphasize ? Palette.pine : Palette.ink)
                .font(emphasize ? .headline : .subheadline)
            Spacer()
            Text(value)
                .font((emphasize ? Font.title3 : Font.body).monospacedDigit().weight(.semibold))
                .foregroundStyle(Palette.ink)
            Text(unit)
                .font(.caption)
                .foregroundStyle(.secondary)
                .frame(minWidth: 54, alignment: .leading)
        }
        .padding(.vertical, 4)
    }
}

struct NoteList: View {
    let notes: [String]

    var body: some View {
        if !notes.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                ForEach(notes, id: \.self) { note in
                    Text(note)
                        .font(.footnote)
                        .foregroundStyle(Palette.ochre)
                }
            }
        }
    }
}

struct ErrorBanner: View {
    let message: String

    var body: some View {
        Text(message)
            .font(.footnote)
            .foregroundStyle(.white)
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color(red: 0.62, green: 0.22, blue: 0.18))
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

struct SuccessBanner: View {
    let message: String

    var body: some View {
        Text(message)
            .font(.footnote.weight(.medium))
            .foregroundStyle(Palette.pine)
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.mist)
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

enum Keyboard {
    static func dismiss() {
        #if canImport(UIKit)
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        #endif
    }
}

struct KeyboardDoneToolbar: ViewModifier {
    func body(content: Content) -> some View {
        #if os(iOS)
        content
            .scrollDismissesKeyboard(.interactively)
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("完成") { Keyboard.dismiss() }
                }
            }
        #else
        content
        #endif
    }
}

extension View {
    func keyboardDoneToolbar() -> some View {
        modifier(KeyboardDoneToolbar())
    }
}

extension ToolbarItemPlacement {
    static var sapTrailing: ToolbarItemPlacement {
        #if os(iOS)
        .topBarTrailing
        #else
        .primaryAction
        #endif
    }
}
