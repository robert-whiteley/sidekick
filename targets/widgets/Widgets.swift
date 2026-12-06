import SwiftUI
import WidgetKit

// Home-screen and lock-screen widgets. None shows data: each is a button into the app, so the
// timeline has one entry that never changes and the widget costs no background time.

struct ButtonEntry: TimelineEntry {
  let date: Date
}

struct ButtonProvider: TimelineProvider {
  func placeholder(in context: Context) -> ButtonEntry { ButtonEntry(date: Date()) }

  func getSnapshot(in context: Context, completion: @escaping (ButtonEntry) -> Void) {
    completion(ButtonEntry(date: Date()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<ButtonEntry>) -> Void) {
    completion(Timeline(entries: [ButtonEntry(date: Date())], policy: .never))
  }
}

extension View {
  /// iOS 17 wants the background declared; before that it is drawn behind the padded content.
  @ViewBuilder
  func widgetBackground(_ color: Color) -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      containerBackground(color, for: .widget)
    } else {
      padding().background(color)
    }
  }
}

/// One action: a small home-screen square or a lock-screen widget. The whole widget is the button.
struct ActionView: View {
  @Environment(\.widgetFamily) private var family
  let action: SidekickAction

  var body: some View {
    switch family {
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: action.symbol).font(.title2)
      }
      .widgetURL(action.url)
      .widgetBackground(.clear)
    case .accessoryRectangular:
      Label(action.longTitle, systemImage: action.symbol)
        .font(.headline)
        .widgetURL(action.url)
        .widgetBackground(.clear)
    case .accessoryInline:
      Label(action.longTitle, systemImage: action.symbol)
        .widgetURL(action.url)
        .widgetBackground(.clear)
    default:
      VStack(alignment: .leading) {
        Image(systemName: action.symbol).font(.largeTitle)
        Spacer()
        Text(action.longTitle).font(.headline)
      }
      .foregroundColor(.white)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .widgetURL(action.url)
      .widgetBackground(sidekickBlue)
    }
  }
}

/// The medium home-screen widget: Ask, Voice and Camera side by side.
struct ActionsView: View {
  var body: some View {
    HStack(spacing: 12) {
      ForEach(SidekickAction.allCases, id: \.rawValue) { action in
        Link(destination: action.url) {
          VStack(spacing: 8) {
            Image(systemName: action.symbol).font(.title)
            Text(action.title).font(.subheadline)
          }
          .foregroundColor(.white)
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .background(Color.white.opacity(0.16))
          .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .accessibilityLabel(action.longTitle)
      }
    }
    .widgetBackground(sidekickBlue)
  }
}

private let oneActionFamilies: [WidgetFamily] = [
  .systemSmall, .accessoryCircular, .accessoryRectangular, .accessoryInline,
]

struct ActionsWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SidekickActions", provider: ButtonProvider()) { _ in
      ActionsView()
    }
    .configurationDisplayName("Sidekick")
    .description("Ask, speak or open the camera.")
    .supportedFamilies([.systemMedium])
  }
}

struct AskWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SidekickAsk", provider: ButtonProvider()) { _ in
      ActionView(action: .ask)
    }
    .configurationDisplayName("Ask Sidekick")
    .description("Opens Sidekick, ready for your question.")
    .supportedFamilies(oneActionFamilies)
  }
}

struct MicWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SidekickMic", provider: ButtonProvider()) { _ in
      ActionView(action: .mic)
    }
    .configurationDisplayName("Voice question")
    .description("Opens Sidekick and starts listening.")
    .supportedFamilies(oneActionFamilies)
  }
}

struct CameraWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "SidekickCamera", provider: ButtonProvider()) { _ in
      ActionView(action: .camera)
    }
    .configurationDisplayName("What am I looking at?")
    .description("Opens Sidekick's camera.")
    .supportedFamilies(oneActionFamilies)
  }
}
