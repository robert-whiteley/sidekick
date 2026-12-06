import SwiftUI
import WidgetKit

@main
struct SidekickWidgetBundle: WidgetBundle {
  var body: some Widget {
    ActionsWidget()
    AskWidget()
    MicWidget()
    CameraWidget()
    if #available(iOSApplicationExtension 18.0, *) {
      AskControl()
      MicControl()
      CameraControl()
    }
  }
}
