import Foundation
import HomeKit

/// Apple Home (HomeKit) for the smart_home tool (JS: src/integrations/homekit.ts). Lists the
/// home's accessories and scenes with their state, writes one characteristic, runs a scene.
/// The home manager is created on the first use, so Apple's permission sheet shows only when the
/// user has switched Smart home on and asked for something. Nothing is stored, logged or sent
/// anywhere by Sidekick; the commands go through the system to the accessories or hub.
final class HomeKit: NSObject, HMHomeManagerDelegate {
  static let shared = HomeKit()

  private var manager: HMHomeManager?
  private var ready: [(Bool) -> Void] = []
  private var loaded = false

  /// "ok", "denied", "restricted", "unavailable" (no HomeKit on this device).
  func status() -> String {
    guard let m = manager else { return "ok" }
    let s = m.authorizationStatus
    if s.contains(.restricted) { return "restricted" }
    if !s.contains(.determined) { return "ok" }
    return s.contains(.authorized) ? "ok" : "denied"
  }

  /// Waits for the homes to load (the first call shows Apple's permission sheet).
  private func whenReady(_ done: @escaping (Bool) -> Void) {
    DispatchQueue.main.async {
      if self.loaded { return done(true) }
      self.ready.append(done)
      if self.manager == nil {
        self.manager = HMHomeManager()
        self.manager?.delegate = self
        // A refusal or an empty account never calls back with homes: give up after a while.
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) {
          if !self.loaded { self.finish(false) }
        }
      }
    }
  }

  private func finish(_ ok: Bool) {
    let waiting = ready
    ready = []
    waiting.forEach { $0(ok) }
  }

  func homeManagerDidUpdateHomes(_ manager: HMHomeManager) {
    loaded = true
    finish(true)
  }

  func homeManager(_ manager: HMHomeManager, didUpdate status: HMHomeManagerAuthorizationStatus) {
    if status.contains(.determined) && !status.contains(.authorized) { finish(false) }
  }

  // MARK: Kinds of accessory

  /// HomeKit service type -> the entity kind JS reasons about (the Home Assistant domains).
  private static func domain(_ s: HMService) -> String? {
    switch s.serviceType {
    case HMServiceTypeLightbulb: return "light"
    case HMServiceTypeSwitch, HMServiceTypeOutlet: return "switch"
    case HMServiceTypeThermostat: return "climate"
    case HMServiceTypeLockMechanism: return "lock"
    case HMServiceTypeFan, HMServiceTypeVentilationFan: return "fan"
    case HMServiceTypeWindowCovering, HMServiceTypeWindow, HMServiceTypeGarageDoorOpener, HMServiceTypeDoor:
      return "cover"
    case HMServiceTypeSecuritySystem: return "alarm_control_panel"
    case HMServiceTypeTemperatureSensor, HMServiceTypeHumiditySensor, HMServiceTypeLightSensor: return "sensor"
    case HMServiceTypeMotionSensor, HMServiceTypeContactSensor, HMServiceTypeOccupancySensor: return "binary_sensor"
    default: return nil
    }
  }

  private static func deviceClass(_ s: HMService) -> String? {
    switch s.serviceType {
    case HMServiceTypeGarageDoorOpener: return "garage"
    case HMServiceTypeDoor: return "door"
    case HMServiceTypeWindow: return "window"
    case HMServiceTypeWindowCovering: return "blind"
    case HMServiceTypeTemperatureSensor: return "temperature"
    case HMServiceTypeHumiditySensor: return "humidity"
    case HMServiceTypeLightSensor: return "illuminance"
    case HMServiceTypeMotionSensor: return "motion"
    case HMServiceTypeContactSensor: return "door"
    case HMServiceTypeOccupancySensor: return "occupancy"
    default: return nil
    }
  }

  /// The simple names JS writes with -> HomeKit characteristic types.
  private static let names: [String: String] = [
    "power": HMCharacteristicTypePowerState,
    "brightness": HMCharacteristicTypeBrightness,
    "hue": HMCharacteristicTypeHue,
    "saturation": HMCharacteristicTypeSaturation,
    "target_temperature": HMCharacteristicTypeTargetTemperature,
    "heating_cooling": HMCharacteristicTypeTargetHeatingCooling,
    "lock_target": HMCharacteristicTypeTargetLockMechanismState,
    "position": HMCharacteristicTypeTargetPosition,
    "door_target": HMCharacteristicTypeTargetDoorState,
    "speed": HMCharacteristicTypeRotationSpeed,
    "alarm_target": HMCharacteristicTypeTargetSecuritySystemState,
  ]

  private static func characteristic(_ s: HMService, _ type: String) -> HMCharacteristic? {
    s.characteristics.first { $0.characteristicType == type }
  }

  private static func find(_ id: String, in manager: HMHomeManager) -> HMService? {
    for h in manager.homes {
      for a in h.accessories {
        for s in a.services where s.uniqueIdentifier.uuidString == id { return s }
      }
    }
    return nil
  }

  // MARK: Read

  /// The characteristics worth reading for a state, and the name JS gets them under.
  private static let shown: [String: String] = [
    HMCharacteristicTypePowerState: "power",
    HMCharacteristicTypeBrightness: "brightness",
    HMCharacteristicTypeCurrentTemperature: "current_temperature",
    HMCharacteristicTypeTargetTemperature: "target_temperature",
    HMCharacteristicTypeCurrentHeatingCooling: "heating_cooling",
    HMCharacteristicTypeCurrentRelativeHumidity: "humidity",
    HMCharacteristicTypeCurrentLockMechanismState: "lock",
    HMCharacteristicTypeCurrentPosition: "position",
    HMCharacteristicTypeCurrentDoorState: "door",
    HMCharacteristicTypeRotationSpeed: "speed",
    HMCharacteristicTypeCurrentSecuritySystemState: "alarm",
    HMCharacteristicTypeCurrentLightLevel: "light_level",
    HMCharacteristicTypeMotionDetected: "motion",
    HMCharacteristicTypeContactState: "contact",
    HMCharacteristicTypeOccupancyDetected: "occupancy",
  ]

  /// JSON {entities:[{id, domain, name, room, home, deviceClass?, values}]}: every reachable
  /// accessory service and every scene. {denied:true} when the user refused or there is no home.
  func list(_ done: @escaping (String) -> Void) {
    whenReady { ok in
      guard ok, let m = self.manager else { return done("{\"entities\":[],\"denied\":true}") }
      var entities: [[String: Any]] = []
      var reads: [(Int, [HMCharacteristic])] = []
      for h in m.homes {
        for a in h.accessories where a.isReachable {
          for s in a.services {
            guard let d = HomeKit.domain(s) else { continue }
            var e: [String: Any] = [
              "id": s.uniqueIdentifier.uuidString, "domain": d,
              "name": s.name.isEmpty ? a.name : s.name, "room": a.room?.name ?? "", "home": h.name,
            ]
            if let c = HomeKit.deviceClass(s) { e["deviceClass"] = c }
            entities.append(e)
            reads.append((
              entities.count - 1,
              s.characteristics.filter {
                $0.properties.contains(HMCharacteristicPropertyReadable)
                  && HomeKit.shown[$0.characteristicType] != nil
              }))
          }
        }
        for set in h.actionSets {
          entities.append([
            "id": set.uniqueIdentifier.uuidString, "domain": "scene", "name": set.name,
            "room": "", "home": h.name,
          ])
        }
      }
      let group = DispatchGroup()
      for (_, cs) in reads { for c in cs { group.enter(); c.readValue { _ in group.leave() } } }
      group.notify(queue: .main) {
        for (i, cs) in reads {
          var values: [String: Any] = [:]
          for c in cs { if let v = c.value, let k = HomeKit.shown[c.characteristicType] { values[k] = v } }
          entities[i]["values"] = values
        }
        done(HomeKit.json(["entities": entities]))
      }
    }
  }

  // MARK: Write

  /// Sets [name] (one of `names`) on the service [id] to [value]; false when it has no such
  /// characteristic or the write failed. A cover that is a garage door takes the door state.
  func write(_ id: String, _ name: String, _ value: Double, _ done: @escaping (Bool) -> Void) {
    whenReady { ok in
      guard ok, let m = self.manager, let s = HomeKit.find(id, in: m) else { return done(false) }
      var type = HomeKit.names[name]
      if name == "position", HomeKit.characteristic(s, HMCharacteristicTypeTargetPosition) == nil {
        type = HMCharacteristicTypeTargetDoorState
      }
      guard let t = type, let c = HomeKit.characteristic(s, t) else { return done(false) }
      var v: Any = value
      if t == HMCharacteristicTypePowerState { v = value != 0 }
      else if t == HMCharacteristicTypeTargetDoorState { v = value > 0 ? 0 : 1 }
      else if c.metadata?.format == HMCharacteristicMetadataFormatInt { v = Int(value.rounded()) }
      c.writeValue(v) { error in done(error == nil) }
    }
  }

  /// Runs the scene [id] in whichever home has it.
  func runScene(_ id: String, _ done: @escaping (Bool) -> Void) {
    whenReady { ok in
      guard ok, let m = self.manager else { return done(false) }
      for h in m.homes {
        if let set = h.actionSets.first(where: { $0.uniqueIdentifier.uuidString == id }) {
          return h.executeActionSet(set) { error in done(error == nil) }
        }
      }
      done(false)
    }
  }

  private static func json(_ o: [String: Any]) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: o),
      let text = String(data: data, encoding: .utf8)
    else { return "{}" }
    return text
  }
}
