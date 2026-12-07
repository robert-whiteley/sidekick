import Foundation
import MediaPlayer

/// The Music app on the iPhone: play from the user's own music library (songs and playlists on this
/// iPhone, no network), control the player, and say what it is playing. `systemMusicPlayer` is
/// Apple's Music app only: Spotify, YouTube and other players can't be controlled by other apps on
/// iPhone. The permission ("Media & Apple Music") is asked on first use, never at start-up.
enum Music {
  static func status() -> String {
    switch MPMediaLibrary.authorizationStatus() {
    case .authorized: return "ok"
    case .denied: return "denied"
    case .restricted: return "restricted"
    case .notDetermined: return "undetermined"
    @unknown default: return "denied"
    }
  }

  static func request(_ done: @escaping (Bool) -> Void) {
    MPMediaLibrary.requestAuthorization { s in done(s == .authorized) }
  }

  /// The best library match for [query] (title, artist, album or playlist, in that order), played
  /// at once. Returns "Title, Artist" or nil when nothing matches or the item can't be played
  /// (a song only in iCloud with no download is skipped by the player).
  static func play(_ query: String, _ done: @escaping (String?) -> Void) {
    guard MPMediaLibrary.authorizationStatus() == .authorized else { return done(nil) }
    let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
    if q.isEmpty { return done(nil) }
    let player = MPMusicPlayerController.systemMusicPlayer
    // "Title by Artist": both must match.
    let parts = q.components(separatedBy: " by ").map { $0.trimmingCharacters(in: .whitespaces) }
    if parts.count == 2, !parts[0].isEmpty, !parts[1].isEmpty {
      let both = MPMediaQuery.songs()
      both.addFilterPredicate(
        MPMediaPropertyPredicate(
          value: parts[0], forProperty: MPMediaItemPropertyTitle, comparisonType: .contains))
      both.addFilterPredicate(
        MPMediaPropertyPredicate(
          value: parts[1], forProperty: MPMediaItemPropertyArtist, comparisonType: .contains))
      if let items = both.items, !items.isEmpty {
        let first = items[0]
        player.setQueue(with: MPMediaItemCollection(items: items))
        player.nowPlayingItem = first
        player.play()
        let artist = first.artist.map { ", \($0)" } ?? ""
        return done("\(first.title ?? q)\(artist)")
      }
    }
    for property in [MPMediaItemPropertyTitle, MPMediaItemPropertyArtist, MPMediaItemPropertyAlbumTitle] {
      let songs = MPMediaQuery.songs()
      songs.addFilterPredicate(
        MPMediaPropertyPredicate(value: q, forProperty: property, comparisonType: .contains))
      if let items = songs.items, !items.isEmpty {
        let first = items[0]
        player.setQueue(with: MPMediaItemCollection(items: items))
        player.nowPlayingItem = first
        player.play()
        let artist = first.artist.map { ", \($0)" } ?? ""
        return done("\(first.title ?? q)\(artist)")
      }
    }
    let lists = MPMediaQuery.playlists()
    lists.addFilterPredicate(
      MPMediaPropertyPredicate(
        value: q, forProperty: MPMediaPlaylistPropertyName, comparisonType: .contains))
    if let list = lists.collections?.first, !list.items.isEmpty {
      player.setQueue(with: list)
      player.play()
      return done(list.value(forProperty: MPMediaPlaylistPropertyName) as? String ?? q)
    }
    done(nil)
  }

  /// play, pause, toggle, next, previous, stop, forward, back. False when nothing is playing.
  static func command(_ cmd: String, _ seconds: Double) -> Bool {
    guard MPMediaLibrary.authorizationStatus() == .authorized else { return false }
    let p = MPMusicPlayerController.systemMusicPlayer
    guard p.nowPlayingItem != nil else { return false }
    switch cmd {
    case "play": p.play()
    case "pause": p.pause()
    case "toggle":
      if p.playbackState == .playing { p.pause() } else { p.play() }
    case "stop": p.stop()
    case "next": p.skipToNextItem()
    case "previous": p.skipToPreviousItem()
    case "forward", "back":
      let delta = (cmd == "back" ? -1.0 : 1.0) * seconds
      let length = p.nowPlayingItem?.playbackDuration ?? 0
      var t = max(0, p.currentPlaybackTime + delta)
      if length > 0 { t = min(t, length) }
      p.currentPlaybackTime = t
    default: return false
    }
    return true
  }

  /// JSON {title, artist, album, playing} of what the Music app has queued, or nil.
  static func now() -> String? {
    guard MPMediaLibrary.authorizationStatus() == .authorized else { return nil }
    let p = MPMusicPlayerController.systemMusicPlayer
    guard let item = p.nowPlayingItem else { return nil }
    let d: [String: Any] = [
      "title": item.title ?? "",
      "artist": item.artist ?? "",
      "album": item.albumTitle ?? "",
      "playing": p.playbackState == .playing,
    ]
    guard let data = try? JSONSerialization.data(withJSONObject: d) else { return nil }
    return String(data: data, encoding: .utf8)
  }
}
